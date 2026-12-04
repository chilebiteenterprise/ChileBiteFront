import React, { useState, useEffect } from 'react';
import { Star, SlidersHorizontal, Send, Loader2, X } from 'lucide-react';
import { toast } from '@heroui/react';
import { supabase } from '@/lib/supabaseClient';
import { submitUserFeedback } from '@/lib/analyticsClient';

function readPersistedFlag(key) {
  if (typeof window === 'undefined' || !key) return false;
  try {
    return (
      window.localStorage.getItem(key) === '1' ||
      window.sessionStorage.getItem(key) === '1'
    );
  } catch {
    return false;
  }
}

function writePersistedFlag(key) {
  if (typeof window === 'undefined' || !key) return;
  try {
    window.localStorage.setItem(key, '1');
  } catch {
    // Ignore localStorage quota/privacy errors
  }
  try {
    window.sessionStorage.setItem(key, '1');
  } catch {
    // Ignore sessionStorage errors
  }
}

const RATING_LABELS = {
  1: 'Muy insatisfecho',
  2: 'Poco satisfecho',
  3: 'Neutral',
  4: 'Satisfecho',
  5: 'Muy satisfecho',
};

const EXPERIENCE_CRITERIA = [
  { id: 'ease', label: 'Fácil de usar desde el primer momento' },
  { id: 'flow', label: 'Controles claros y fáciles de entender' },
  { id: 'trust', label: 'Información clara y confiable' },
  { id: 'reuse', label: 'Volvería a usarla con frecuencia' },
];

export default function FeedbackBanner({
  context = 'calculator',
  userId = null,
  token = null,
  recetaId = null,
  recipeName = null,
  title = '¿Qué te pareció la herramienta?',
  subtitle = 'Tu opinión es muy valiosa para seguir mejorando ChileBite.',
  className = '',
}) {
  const scopeSuffix = `${context}${recetaId ? `:${recetaId}` : ''}`;
  const storageKey = `cb_feedback_sent:${userId || 'anon'}:${scopeSuffix}`;
  const dismissKey = `cb_feedback_dismissed:${userId || 'anon'}:${scopeSuffix}`;
  const anonFallbackKey = `cb_feedback_sent:anon:${scopeSuffix}`;
  const [csatScore, setCsatScore] = useState(0);
  const [hoverScore, setHoverScore] = useState(0);
  const [showDetails, setShowDetails] = useState(false);
  const [susAnswers, setSusAnswers] = useState({ ease: 4, flow: 4, trust: 4, reuse: 4 });
  const [includeDetails, setIncludeDetails] = useState(false);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [checkingRemote, setCheckingRemote] = useState(Boolean(userId));
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    if (readPersistedFlag(storageKey) || readPersistedFlag(anonFallbackKey)) {
      setSubmitted(true);
      setCheckingRemote(false);
      return;
    }
    if (readPersistedFlag(dismissKey)) {
      setDismissed(true);
      setCheckingRemote(false);
      return;
    }

    if (!userId) {
      setCheckingRemote(false);
      return;
    }

    setCheckingRemote(true);
    (async () => {
      try {
        let query = supabase
          .from('user_feedback')
          .select('id')
          .eq('user_id', userId)
          .eq('context', context);

        if (recetaId) {
          query = query.eq('receta_id', Number(recetaId));
        }

        let { data, error } = await query.limit(1);

        // Si aún no existe la columna receta_id o hubo un voto previo sin receta_id en esta superficie
        if (error && (error.code === '42703' || error.code === 'PGRST204')) {
          const legacy = await supabase
            .from('user_feedback')
            .select('id')
            .eq('user_id', userId)
            .eq('context', context)
            .limit(1);
          data = legacy.data;
          error = legacy.error;
        }

        if (!active) return;

        if (!error && Array.isArray(data) && data.length > 0) {
          writePersistedFlag(storageKey);
          setSubmitted(true);
        }
      } catch {
        // Safe fallback to local persistence
      } finally {
        if (active) setCheckingRemote(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [storageKey, dismissKey, anonFallbackKey, userId, context, recetaId]);

  if (checkingRemote || submitted || dismissed) return null;

  const handleDismiss = () => {
    writePersistedFlag(dismissKey);
    setDismissed(true);
  };

  const computedSus = includeDetails
    ? Math.round((((susAnswers.ease + susAnswers.flow + susAnswers.trust + susAnswers.reuse - 4) / 16) * 100) * 10) / 10
    : null;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!csatScore || submitting) return;
    setSubmitting(true);
    setErrorMsg('');

    try {
      await submitUserFeedback({
        context,
        csatScore,
        susScore: computedSus,
        comment,
        recetaId,
        recipeName,
        token,
      });
      writePersistedFlag(storageKey);
      toast.success((
        <div className="flex flex-col">
          <span className="font-bold">¡Gracias por tu opinión!</span>
          <span className="text-sm">Tu valoración fue enviada correctamente.</span>
        </div>
      ));
      setSubmitted(true);
    } catch (err) {
      const msg = err?.message || 'No se pudo enviar tu opinión en este momento.';
      setErrorMsg(msg);
      toast.danger(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const displayScore = hoverScore || csatScore;

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-3xl bg-surface-card border border-border-subtle p-4 sm:p-5 shadow-sm transition-colors ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm font-black text-text-main">{title}</p>
          <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="Calificación de experiencia">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= displayScore;
              return (
                <button
                  key={star}
                  type="button"
                  onMouseEnter={() => setHoverScore(star)}
                  onMouseLeave={() => setHoverScore(0)}
                  onClick={() => {
                    setCsatScore(star);
                    setShowDetails(true);
                  }}
                  aria-label={`${star} de 5: ${RATING_LABELS[star]}`}
                  className={`p-1.5 rounded-xl transition-all cursor-pointer ${
                    active
                      ? 'text-amber-500 scale-105 bg-amber-500/10'
                      : 'text-text-muted hover:text-amber-500 hover:bg-surface-muted'
                  }`}
                >
                  <Star className={`w-5 h-5 ${active ? 'fill-current' : ''}`} />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Omitir encuesta"
            className="p-1.5 rounded-xl text-text-muted hover:text-text-main hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {displayScore > 0 && (
        <div className="mt-2 flex items-center justify-between text-xs">
          <span className="font-bold text-brand-primary">
            {RATING_LABELS[displayScore]} ({displayScore}/5)
          </span>
          <button
            type="button"
            onClick={() => setIncludeDetails((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-text-muted hover:text-text-main cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {includeDetails ? 'Ocultar preguntas rápidas' : '¿Quieres contarnos un poco más? (opcional)'}
          </button>
        </div>
      )}

      {showDetails && csatScore > 0 && (
        <div className="mt-3 pt-3 border-t border-border-subtle space-y-3">
          {includeDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {EXPERIENCE_CRITERIA.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-surface-elevated border border-border-subtle p-2.5 flex flex-col gap-1.5"
                >
                  <span className="text-[11px] font-semibold text-text-main leading-snug">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSusAnswers((prev) => ({ ...prev, [item.id]: val }))}
                        className={`flex-1 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          susAnswers[item.id] === val
                            ? 'bg-brand-primary text-white'
                            : 'bg-surface-muted text-text-muted hover:text-text-main'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={300}
              placeholder="Cuéntanos brevemente tu experiencia (opcional)..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-surface-elevated border border-border-subtle text-xs text-text-main placeholder:text-text-muted focus:outline-none focus:border-brand-primary"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-hover text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Enviar opinión</span>
            </button>
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{errorMsg}</p>
          )}
        </div>
      )}
    </form>
  );
}
