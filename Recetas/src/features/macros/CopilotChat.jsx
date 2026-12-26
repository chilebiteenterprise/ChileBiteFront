import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/features/auth/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import { Sparkles, ShieldCheck, AlertCircle, RotateCcw } from 'lucide-react';
import { toast } from '@heroui/react';
import { WebpayCheckoutModal } from '@/features/payments/components/WebpayCheckoutModal';
import { getAvailableUnitsForIngredient } from '@/shared/utils/unitRules';
import { trackAnalyticsEvent } from '@/lib/analyticsClient';
import {
  COPILOT_MESSAGES,
  cleanIngredientQuery,
  extractIngredientWords,
  findBestIngredientMatch,
  formatMissingIngredientsMessage,
  normalizeCopilotPayload,
  sanitizeCopilotErrorMessage,
} from '@/shared/utils/copilotHelpers';

const INITIAL_ASSISTANT_MESSAGE = {
  role: 'assistant',
  content: {
    tipo: 'texto',
    mensaje:
      '¡Hola! Soy tu Chef IA. Dime qué tienes en el refri o qué te gustaría comer hoy y te prepararé opciones saludables.',
  },
};

function createClientTimeoutSignal(timeoutMs) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('TimeoutError')), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

/**
 * Resuelve la unidad sugerida por la IA asegurándose de que sea compatible con unitRules.js.
 */
function resolveValidUnitAndQty(rawUnitRaw, rawQty, foundIng) {
  const rawUnit = (rawUnitRaw || '').toLowerCase().trim();
  let unit = 'g';
  if (rawUnit.startsWith('gram') || rawUnit === 'gr' || rawUnit === 'g') unit = 'g';
  else if (rawUnit.startsWith('kilo') || rawUnit === 'kg') unit = 'kg';
  else if (rawUnit.startsWith('mili') || rawUnit === 'ml' || rawUnit === 'cc') unit = 'ml';
  else if (rawUnit.startsWith('litr') || rawUnit === 'l' || rawUnit === 'lt') unit = 'l';
  else if (rawUnit.startsWith('unid') || rawUnit.startsWith('ud') || rawUnit.startsWith('piez') || rawUnit === 'u') unit = 'unidad';
  else if (rawUnit.startsWith('taz') || rawUnit === 'tz') unit = 'taza';
  else if (rawUnit.startsWith('cucharadita') || rawUnit === 'cdta' || rawUnit.startsWith('cucharada') || rawUnit === 'cda') unit = 'cda';
  else if (foundIng?.tipo_medida === 'volumen') unit = 'ml';
  else if (foundIng?.tipo_medida === 'unidad') unit = 'unidad';

  const allowedUnits = getAvailableUnitsForIngredient(foundIng).map((u) => u.val);
  let unitChanged = false;

  if (allowedUnits.length > 0 && !allowedUnits.includes(unit)) {
    const originalUnit = unit;
    unitChanged = true;
    if (originalUnit === 'unidad' && allowedUnits.includes('g')) {
      unit = 'g';
    } else if ((originalUnit === 'g' || originalUnit === 'kg') && allowedUnits.includes('ml')) {
      unit = 'ml';
    } else if (allowedUnits.includes('g')) {
      unit = 'g';
    } else if (allowedUnits.includes('ml')) {
      unit = 'ml';
    } else {
      unit = allowedUnits[0];
    }

    const parsed = Number(rawQty);
    if (originalUnit === 'unidad' && unit === 'g' && Number.isFinite(parsed) && parsed > 0) {
      const unitWeight = Number(foundIng?.peso_por_unidad_gramos) || 150;
      return { unit, qty: Math.round(parsed * unitWeight) };
    }
  }

  const parsedQty = Number(rawQty);
  if (Number.isFinite(parsedQty) && parsedQty > 0 && !unitChanged) {
    return { unit, qty: parsedQty };
  }

  const defaultQty =
    unit === 'unidad' || unit === 'cda' || unit === 'taza'
      ? 1
      : unit === 'ml'
      ? 200
      : unit === 'kg' || unit === 'l'
      ? 0.5
      : 150;

  return {
    unit,
    qty: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : defaultQty,
  };
}

/**
 * Renderiza Markdown básico (negritas, cursivas, código inline, encabezados y listas)
 * de forma segura mediante nodos React sin dangerouslySetInnerHTML.
 */
function renderInlineMarkdown(line, keyPrefix) {
  const tokens = String(line || '').split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={key} className="font-bold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={key} className="italic text-[#f0d8ce]">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code key={key} className="px-1.5 py-0.5 rounded bg-white/10 text-[#f0a262] font-mono text-[13px]">
          {token.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{token}</React.Fragment>;
  });
}

function FormattedChatText({ text }) {
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  let listItems = [];
  let listType = null;

  const flushList = (keySuffix) => {
    if (listItems.length === 0) return;
    if (listType === 'ol') {
      blocks.push(
        <ol key={`ol-${keySuffix}`} className="list-decimal list-inside space-y-1 text-[14.5px] leading-relaxed pl-1">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `li-${keySuffix}-${idx}`)}</li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${keySuffix}`} className="list-disc list-inside space-y-1 text-[14.5px] leading-relaxed pl-1">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `li-${keySuffix}-${idx}`)}</li>
          ))}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listType && listType !== 'ul') flushList(idx);
      listType = 'ul';
      listItems.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (listType && listType !== 'ol') flushList(idx);
      listType = 'ol';
      listItems.push(orderedMatch[1]);
      return;
    }

    flushList(idx);

    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <h4 key={`h-${idx}`} className="font-bold text-white text-[15px] pt-1">
          {renderInlineMarkdown(headingMatch[1], `h-${idx}`)}
        </h4>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="text-[15px] leading-relaxed font-['Inter']">
        {renderInlineMarkdown(trimmed, `p-${idx}`)}
      </p>
    );
  });

  flushList('end');

  return <div className="flex flex-col gap-2">{blocks}</div>;
}

export default function CopilotChat({
  isOpen,
  onClose,
  onAdd,
  onClear,
  onSetRecipeName,
  onSetRecipeSteps,
  allIngredients = [],
  currentItemsCount = 0,
}) {
  const { session } = useAuth();
  const [message, setMessage] = useState('');
  const [expandedRecipeIndex, setExpandedRecipeIndex] = useState({});
  const [pendingRecipePrompt, setPendingRecipePrompt] = useState(null);
  const [history, setHistory] = useState([INITIAL_ASSISTANT_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [usingRecipe, setUsingRecipe] = useState(false);
  const [usage, setUsage] = useState({ current: 0, max: 10, isPro: false });
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Load history from localStorage on mount
  useEffect(() => {
    const savedHistory = localStorage.getItem('chefIA_history');
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const validItems = parsed.filter(
            (item) => item && typeof item === 'object' && item.role && item.content
          );
          if (validItems.length > 0) {
            setHistory(validItems);
          }
        }
      } catch (e) {
        console.error('Error parsing history', e);
      }
    }
  }, []);

  // Save history to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('chefIA_history', JSON.stringify(history));
    } catch (e) {
      console.warn('No se pudo guardar el historial del chat', e);
    }
  }, [history]);

  // Load initial usage
  useEffect(() => {
    if (session && isOpen) {
      fetch('/api/copilot', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then(async (res) => {
          if (!res.ok) return null;
          const raw = await res.text();
          try {
            return raw ? JSON.parse(raw) : null;
          } catch {
            return null;
          }
        })
        .then((data) => {
          if (data && typeof data.usage === 'number') {
            setUsage({
              current: data.usage,
              max: data.max || 10,
              isPro: Boolean(data.isPro),
            });
          }
        })
        .catch(console.error);
    }
  }, [session, isOpen]);

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  useEffect(() => {
    scrollToBottom();
  }, [history, loading]);

  const appendControlledError = (textMessage, { retryMessage = null, replaceErrorIndex = null } = {}) => {
    const errorMsg = {
      role: 'assistant',
      content: {
        tipo: 'texto',
        mensaje: textMessage,
        esError: true,
        ...(retryMessage ? { retryMessage } : {}),
      },
    };

    setHistory((prev) => {
      if (replaceErrorIndex !== null && prev[replaceErrorIndex]?.content?.esError) {
        const next = [...prev];
        next[replaceErrorIndex] = errorMsg;
        return next;
      }
      return [...prev, errorMsg];
    });
  };

  const handleSend = async (overrideMessage = null, retryErrorIndex = null) => {
    const isRetry = typeof overrideMessage === 'string' && overrideMessage.trim().length > 0;
    const userMsg = isRetry ? overrideMessage.trim() : message.trim();

    if (!userMsg || !session || loading || usage.current >= usage.max) return;

    if (!isRetry) {
      setMessage('');
    }

    const baseHistory =
      retryErrorIndex !== null
        ? history.filter((_, idx) => idx !== retryErrorIndex)
        : history;

    const apiHistory = baseHistory
      .filter((h) => h && !h.content?.esError)
      .map((h) => ({
        role: h.role,
        content: typeof h.content === 'string' ? h.content : JSON.stringify(h.content),
      }));

    if (isRetry && retryErrorIndex !== null) {
      setHistory(baseHistory);
    } else {
      setHistory((prev) => [...prev, { role: 'user', content: userMsg }]);
    }

    setLoading(true);
    trackAnalyticsEvent({
      eventType: 'copilot_interaction',
      dedupeKey: 'copilot_interaction',
      metadata: { action: 'send_prompt' },
      token: session?.access_token,
    });
    const { signal, cleanup } = createClientTimeoutSignal(25000);

    try {
      const response = await fetch('/api/copilot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        signal,
        body: JSON.stringify({
          history: apiHistory,
          message: userMsg,
        }),
      });

      const rawText = await response.text();
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!response.ok || data?.error) {
        const friendlyError = sanitizeCopilotErrorMessage(data?.error, response.status);
        const canRetry = response.status !== 401 && response.status !== 429;
        appendControlledError(friendlyError, {
          retryMessage: canRetry ? userMsg : null,
        });
        return;
      }

      const normalizedResponse = normalizeCopilotPayload(data?.response);
      if (!normalizedResponse) {
        appendControlledError(COPILOT_MESSAGES.LOAD_ERROR, { retryMessage: userMsg });
        return;
      }

      if (typeof data?.usage === 'number' && !normalizedResponse.esError) {
        setUsage({
          current: data.usage,
          max: data.max || 10,
          isPro: Boolean(data.isPro),
        });
      }

      setHistory((prev) => [...prev, { role: 'assistant', content: normalizedResponse }]);
    } catch (error) {
      console.error('[CopilotChat] Error al enviar mensaje:', error);
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const friendlyMsg = isOffline
        ? COPILOT_MESSAGES.NETWORK_ERROR
        : sanitizeCopilotErrorMessage(error?.message);
      appendControlledError(friendlyMsg, { retryMessage: userMsg });
    } finally {
      cleanup();
      setLoading(false);
    }
  };

  const resolveIngredientInCatalog = async (ingName) => {
    if (!ingName || typeof ingName !== 'string') return null;

    if (Array.isArray(allIngredients) && allIngredients.length > 0) {
      const localMatch = findBestIngredientMatch(ingName, allIngredients);
      if (localMatch) return localMatch;
    }

    const cleanedSearch = ingName.replace(/\(.*?\)/g, '').trim();
    if (!cleanedSearch) return null;

    const { data: directData, error: directError } = await supabase
      .from('core_ingrediente')
      .select('*')
      .ilike('nombre', `%${cleanedSearch}%`)
      .limit(15);

    if (directError) throw directError;

    let candidates = directData || [];
    const directMatch = findBestIngredientMatch(ingName, candidates);
    if (directMatch) return directMatch;

    const words = extractIngredientWords(ingName);
    for (const word of words) {
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('core_ingrediente')
        .select('*')
        .ilike('nombre', `%${word}%`)
        .limit(15);

      if (fallbackError) throw fallbackError;

      if (fallbackData && fallbackData.length > 0) {
        candidates = [...candidates, ...fallbackData];
        const wordMatch = findBestIngredientMatch(ingName, candidates);
        if (wordMatch) return wordMatch;
      }
    }

    return null;
  };

  const logMissingIngredientsBestEffort = async (missingNames, recipeName) => {
    if (!session?.user?.id || !Array.isArray(missingNames) || missingNames.length === 0) return;

    for (const rawName of missingNames) {
      const display = String(rawName || '').trim();
      const normalized = cleanIngredientQuery(display);
      if (!normalized || normalized.length < 2) continue;

      try {
        const { data: existing, error: selectErr } = await supabase
          .from('ingredient_requests')
          .select('id, total_solicitudes')
          .eq('nombre_normalizado', normalized)
          .maybeSingle();

        if (selectErr) return;

        if (existing) {
          await supabase
            .from('ingredient_requests')
            .update({
              total_solicitudes: (Number(existing.total_solicitudes) || 0) + 1,
              ultima_consulta: `Receta: ${recipeName || 'Chef IA'}`.slice(0, 240),
              last_requested_by: session.user.id,
              updated_at: new Date().toISOString(),
            })
            .eq('id', existing.id);
        } else {
          await supabase.from('ingredient_requests').insert({
            nombre_normalizado: normalized,
            nombre_ejemplo: display.slice(0, 100),
            total_solicitudes: 1,
            ultima_consulta: `Receta: ${recipeName || 'Chef IA'}`.slice(0, 240),
            last_requested_by: session.user.id,
            estado: 'pendiente',
          });
        }
      } catch {
        // Telemetría no bloqueante
      }
    }
  };

  const applyRecipeToCalculator = async (recipe, mode = 'replace') => {
    if (!recipe || !Array.isArray(recipe.ingredientes) || recipe.ingredientes.length === 0 || usingRecipe) {
      if (!usingRecipe) {
        appendControlledError(COPILOT_MESSAGES.RECIPE_LOAD_ERROR);
      }
      return;
    }

    setPendingRecipePrompt(null);
    setUsingRecipe(true);

    try {
      const resolvedItems = [];
      const missingIngredients = [];

      for (const ing of recipe.ingredientes) {
        if (!ing?.nombre) continue;

        const foundIng = await resolveIngredientInCatalog(ing.nombre);
        if (foundIng) {
          const { unit, qty } = resolveValidUnitAndQty(
            ing.unidad,
            ing.cantidad ?? ing.gramos,
            foundIng
          );
          resolvedItems.push({ foundIng, qty, unit });
        } else {
          missingIngredients.push(ing.nombre);
        }
      }

      if (missingIngredients.length > 0) {
        logMissingIngredientsBestEffort(missingIngredients, recipe.nombre);
      }

      if (resolvedItems.length === 0) {
        const missingMsg = formatMissingIngredientsMessage(missingIngredients);
        appendControlledError(missingMsg);
        toast.warning(missingMsg, { timeout: 6000 });
        return;
      }

      if (mode === 'replace') {
        if (onClear) onClear();
        if (onSetRecipeName) onSetRecipeName(recipe.nombre);
        if (onSetRecipeSteps && Array.isArray(recipe.pasos)) {
          onSetRecipeSteps(recipe.pasos);
        }
      } else if (currentItemsCount === 0) {
        if (onSetRecipeName) onSetRecipeName(recipe.nombre);
        if (onSetRecipeSteps && Array.isArray(recipe.pasos)) {
          onSetRecipeSteps(recipe.pasos);
        }
      }

      for (const item of resolvedItems) {
        if (onAdd) {
          onAdd(item.foundIng, item.qty, item.unit);
        }
      }

      trackAnalyticsEvent({
        eventType: 'copilot_interaction',
        dedupeKey: 'copilot_apply_recipe',
        metadata: { action: 'apply_recipe', mode, recipeName: recipe.nombre },
        token: session?.access_token,
      });

      if (missingIngredients.length > 0) {
        const partialMsg = formatMissingIngredientsMessage(missingIngredients, {
          partialLoaded: true,
        });
        appendControlledError(partialMsg);
        toast.warning(partialMsg, { timeout: 6000 });
      } else if (mode === 'append') {
        toast.success(`Se agregaron ${resolvedItems.length} ingredientes a tu plato.`);
      }

      onClose();
    } catch (err) {
      console.error('[CopilotChat] Error al cargar receta en calculadora:', err);
      appendControlledError(COPILOT_MESSAGES.RECIPE_LOAD_ERROR);
      toast.danger(COPILOT_MESSAGES.RECIPE_LOAD_ERROR);
    } finally {
      setUsingRecipe(false);
    }
  };

  const handleUseRecipeClick = (recipe, recipeKey) => {
    if (usingRecipe) return;
    if (currentItemsCount > 0) {
      setPendingRecipePrompt({ key: recipeKey, recipe });
      return;
    }
    applyRecipeToCalculator(recipe, 'replace');
  };

  const toggleExpandRecipe = (key) => {
    setExpandedRecipeIndex((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderAssistantContent = (content, msgIndex) => {
    if (typeof content === 'string') {
      return <FormattedChatText text={content} />;
    }

    if (!content || typeof content !== 'object') {
      return <FormattedChatText text={COPILOT_MESSAGES.LOAD_ERROR} />;
    }

    if (content.tipo === 'texto' || (!content.tipo && content.mensaje)) {
      const text = content.mensaje || COPILOT_MESSAGES.LOAD_ERROR;
      if (content.esError) {
        return (
          <div className="flex flex-col gap-2.5 text-[#f7d6bf]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#f0a262] shrink-0 mt-1" />
              <p className="text-[14px] leading-relaxed font-['Inter']">{text}</p>
            </div>
            {content.retryMessage && (
              <button
                type="button"
                disabled={loading || !session || usage.current >= usage.max}
                onClick={() => handleSend(content.retryMessage, msgIndex)}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#b08968]/20 hover:bg-[#b08968]/35 text-[#f0a262] border border-[#b08968]/35 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </button>
            )}
          </div>
        );
      }
      return <FormattedChatText text={text} />;
    }

    if (content.tipo === 'opciones') {
      const opciones = Array.isArray(content.opciones) ? content.opciones : [];
      if (opciones.length === 0) {
        return (
          <div className="flex items-start gap-2.5 text-[#f7d6bf]">
            <AlertCircle className="w-4 h-4 text-[#f0a262] shrink-0 mt-1" />
            <p className="text-[14px] leading-relaxed font-['Inter']">
              {COPILOT_MESSAGES.LOAD_ERROR}
            </p>
          </div>
        );
      }

      return opciones.map((recipe, idx) => {
        const recipeKey = `${msgIndex}-${idx}`;
        const isExpanded = expandedRecipeIndex[recipeKey] ?? false;
        const isConfirming = pendingRecipePrompt?.key === recipeKey;
        const ingredientes = Array.isArray(recipe?.ingredientes) ? recipe.ingredientes : [];
        const pasos = Array.isArray(recipe?.pasos) ? recipe.pasos : [];
        const missingNote =
          Array.isArray(recipe?.ingredientes_no_disponibles) &&
          recipe.ingredientes_no_disponibles.length > 0
            ? recipe.ingredientes_no_disponibles
            : null;

        return (
          <div
            key={idx}
            className="bg-[#1e1814] p-4 rounded-2xl border border-[#382c23] hover:border-[#b08968]/50 transition-colors group flex flex-col gap-3"
          >
            <div>
              <h4 className="font-bold text-white mb-1 text-base">{recipe.nombre}</h4>
              <p className="text-xs text-[#dac1b8]">{recipe.descripcion}</p>
            </div>

            {missingNote && (
              <div className="flex items-start gap-2 bg-[#b08968]/10 border border-[#b08968]/30 rounded-lg px-2.5 py-2 text-[11px] text-[#f0c7a4]">
                <AlertCircle className="w-3.5 h-3.5 text-[#f0a262] shrink-0 mt-0.5" />
                <span>
                  Aún no contamos con {missingNote.join(', ')} en la calculadora, pero lo
                  agregaremos en próximas actualizaciones.
                </span>
              </div>
            )}

            {/* Toggle expand btn */}
            <button
              type="button"
              onClick={() => toggleExpandRecipe(recipeKey)}
              className="flex items-center justify-between text-xs font-semibold text-[#b08968] hover:text-[#d4906a] transition-colors pt-1 border-t border-white/5"
            >
              <span>{isExpanded ? 'Ocultar receta' : 'Ver ingredientes y preparación'}</span>
              <svg
                className={`w-4 h-4 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {isExpanded && (
              <div className="flex flex-col gap-3 pt-1 border-t border-white/5 animate-fade-in text-xs">
                {ingredientes.length > 0 && (
                  <div className="bg-[#19120f]/80 p-3 rounded-lg border border-white/5">
                    <h5 className="font-bold text-[#b08968] mb-1.5 flex items-center gap-1.5">
                      Ingredientes:
                    </h5>
                    <ul className="space-y-1 text-[#dac1b8]">
                      {ingredientes.map((ing, ingIdx) => (
                        <li key={ingIdx} className="flex justify-between items-center gap-2">
                          <span className="font-medium text-white/90">{ing.nombre}</span>
                          <span className="text-white/60 text-[11px] shrink-0 font-mono">
                            {ing.cantidad} {ing.unidad}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {pasos.length > 0 && (
                  <div className="bg-[#19120f]/80 p-3 rounded-lg border border-white/5">
                    <h5 className="font-bold text-[#b08968] mb-2 flex items-center gap-1.5">
                      Pasos de preparación:
                    </h5>
                    <ol className="space-y-2 text-[#dac1b8]">
                      {pasos.map((paso, pasoIdx) => (
                        <li key={pasoIdx} className="flex items-start gap-2 leading-relaxed">
                          <span className="w-4 h-4 bg-[#A0522D] text-white text-[10px] font-black rounded-full flex items-center justify-center shrink-0 mt-0.5">
                            {pasoIdx + 1}
                          </span>
                          <span className="flex-1">
                            {String(paso ?? '').replace(/^Paso\s*\d+:\s*/i, '')}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}

            {isConfirming ? (
              <div className="bg-[#19120f]/90 border border-[#b08968]/40 rounded-xl p-3 flex flex-col gap-2.5 mt-1">
                <p className="text-[11px] text-[#f0d8ce] font-medium">
                  Ya tienes {currentItemsCount}{' '}
                  {currentItemsCount === 1 ? 'ingrediente' : 'ingredientes'} en tu plato. ¿Cómo
                  deseas cargar esta receta?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={usingRecipe}
                    onClick={() => applyRecipeToCalculator(recipe, 'replace')}
                    className="py-2 px-2.5 bg-[#A0522D] hover:bg-[#944925] text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Reemplazar plato
                  </button>
                  <button
                    type="button"
                    disabled={usingRecipe}
                    onClick={() => applyRecipeToCalculator(recipe, 'append')}
                    className="py-2 px-2.5 bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Agregar al plato
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingRecipePrompt(null)}
                  className="text-[11px] text-[#a28c84] hover:text-white transition-colors self-center cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleUseRecipeClick(recipe, recipeKey)}
                disabled={usingRecipe}
                className="w-full py-2.5 bg-[#c87d42] hover:bg-[#d98c4f] disabled:opacity-50 disabled:cursor-wait active:scale-[0.98] text-[#171310] text-xs font-extrabold rounded-xl transition-all shadow-sm disabled:shadow-none mt-1 cursor-pointer"
              >
                {usingRecipe ? 'Cargando ingredientes...' : 'Usar esta receta →'}
              </button>
            )}
          </div>
        );
      });
    }

    return (
      <div className="flex items-start gap-2.5 text-[#f7d6bf]">
        <AlertCircle className="w-4 h-4 text-[#f0a262] shrink-0 mt-1" />
        <p className="text-[14px] leading-relaxed font-['Inter']">
          {COPILOT_MESSAGES.LOAD_ERROR}
        </p>
      </div>
    );
  };

  return (
    <>
      {/* Backdrop para móviles o si queremos tapar el resto */}
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-sm z-[115] transition-opacity duration-500 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        } lg:hidden`}
        onClick={onClose}
      />

      {/* Drawer desplegable */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Chef IA"
        className={`fixed top-0 right-0 h-[100dvh] w-full sm:w-[450px] z-[120] transform transition-transform duration-350 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        } bg-[#1b1512]/96 backdrop-blur-xl border-l border-[#382c23] shadow-[0_0_40px_rgba(0,0,0,0.5)] flex flex-col text-[#faede1]`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-[#382c23]">
          <div>
            <h2 className="text-xl font-bold font-['Inter'] flex items-center gap-2 text-[#faede1]">
              <Sparkles className="w-5 h-5 text-[#f0a262]" /> Chef IA
            </h2>
            <p className="text-sm text-[#d8c7b8]">Tu asistente de cocina inteligente</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setPendingRecipePrompt(null);
                setHistory([INITIAL_ASSISTANT_MESSAGE]);
              }}
              className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 active:scale-95 flex items-center justify-center transition-colors text-[#d8c7b8] hover:text-white cursor-pointer"
              title="Limpiar chat"
              aria-label="Limpiar chat"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </button>
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 active:scale-95 flex items-center justify-center transition-colors text-[#faede1] cursor-pointer"
              title="Cerrar Chef IA"
              aria-label="Cerrar Chef IA"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Usage Badge / Limits */}
        <div className="px-6 py-3 bg-[#231d18]/75 border-b border-[#382c23] flex items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[#d8c7b8] tabular-nums">Uso mensual: {usage.current}/{usage.max}</span>
            {usage.isPro ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase">
                <ShieldCheck className="w-3 h-3" />
                Suscripción Activa
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setShowCheckoutModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f0a262]/18 hover:bg-[#f0a262]/28 active:scale-[0.97] text-[#f0a262] border border-[#f0a262]/40 text-[11px] font-bold transition-all cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Suscribirse ($1.000/mes)</span>
              </button>
            )}
          </div>
          <div className="w-20 h-1.5 bg-[#2d251f] rounded-full overflow-hidden shrink-0">
            <div
              className="h-full bg-linear-to-r from-[#c88246] to-[#f0a262] rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (usage.current / (usage.max || 10)) * 100)}%` }}
            ></div>
          </div>
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
          {history.map((msg, i) => {
            const isUser = msg.role === 'user';
            const isErrorBubble = !isUser && Boolean(msg.content?.esError);

            return (
              <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[95%] p-4 ${
                    isUser
                      ? 'bg-[#7a461b] text-[#fff8f2] border border-[#965825]/50 rounded-2xl rounded-br-md shadow-sm'
                      : isErrorBubble
                      ? 'bg-[#2d1e17] border border-[#f0a262]/40 text-[#faede1] rounded-2xl rounded-tl-md shadow-sm'
                      : 'bg-[#251e19] border border-[#3d3027] text-[#faede1] rounded-2xl rounded-tl-md shadow-sm'
                  }`}
                >
                  {isUser ? (
                    <p className="text-[15px] leading-relaxed font-['Inter']">{msg.content}</p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {renderAssistantContent(msg.content, i)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Typing Indicator */}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-[#251e19] border border-[#3d3027] rounded-2xl rounded-tl-md p-4 flex gap-1.5 items-center shadow-sm">
                <span className="w-2 h-2 bg-[#d8c7b8] rounded-full animate-bounce"></span>
                <span className="w-2 h-2 bg-[#d8c7b8] rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></span>
                <span className="w-2 h-2 bg-[#d8c7b8] rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Upgrade Prompt */}
        {usage.current >= usage.max && (
          <div className="px-6 py-2.5 text-center text-xs text-red-200 bg-red-950/50 font-bold border-y border-red-500/30 flex items-center justify-center gap-2">
            <span>Límite mensual de {usage.max} consultas alcanzado.</span>
            {!usage.isPro && (
              <button
                type="button"
                onClick={() => setShowCheckoutModal(true)}
                className="underline text-[#f0a262] hover:text-white cursor-pointer"
              >
                Activar Suscripción ($1.000/mes)
              </button>
            )}
          </div>
        )}

        {/* Input Area */}
        <div className="p-6 border-t border-[#382c23] bg-[#171310]/90 backdrop-blur-md relative">
          {/* Auth Guard Overlay */}
          {!session && (
            <div className="absolute inset-0 bg-[#171310]/92 backdrop-blur-md z-10 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-[#faede1] font-bold mb-3">Solo para usuarios registrados</p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && typeof window.abrirLoginNavbar === 'function') {
                      onClose?.();
                      window.abrirLoginNavbar();
                    } else {
                      window.location.href = '/auth/login?redirect=/calculadora';
                    }
                  }}
                  className="px-4 py-2 bg-[#f0a262] hover:bg-[#ffb87a] text-[#171310] rounded-xl text-sm font-bold transition-colors active:scale-[0.97] cursor-pointer"
                >
                  Iniciar Sesión
                </button>
              </div>
            </div>
          )}

          <div className="relative flex items-center">
            <input
              type="text"
              aria-label="Escribe tu consulta para Chef IA"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              disabled={!session || loading || usage.current >= usage.max}
              placeholder="Pregúntame qué cocinar..."
              className="w-full bg-[#231d18] border border-[#3d3027] focus:border-[#f0a262] text-[#faede1] rounded-2xl pl-5 pr-14 py-4 outline-none transition-colors placeholder-[#b39f8f] shadow-inner disabled:opacity-50"
            />
            <button
              onClick={() => handleSend()}
              disabled={!session || loading || usage.current >= usage.max || !message.trim()}
              title="Enviar mensaje"
              aria-label="Enviar mensaje al Chef IA"
              className="absolute right-2 w-10 h-10 bg-[#f0a262] hover:bg-[#ffb87a] disabled:bg-[#3d3027] disabled:text-[#8c7a6e] disabled:opacity-60 text-[#171310] rounded-xl flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <WebpayCheckoutModal
        isOpen={showCheckoutModal}
        onClose={() => setShowCheckoutModal(false)}
        planId="ai_pro"
        lockPlan={true}
      />
    </>
  );
}
