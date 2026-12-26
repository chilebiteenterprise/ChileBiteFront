import React, { useState } from 'react';
import {
  ShieldCheck,
  CreditCard,
  Sparkles,
  Store,
  CheckCircle2,
  X,
  Lock,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/AuthContext';

const PLAN_DETAILS = {
  ai_pro: {
    id: 'ai_pro',
    badge: 'SUSCRIPCIÓN CHEF IA',
    title: 'Suscripción Chef IA',
    priceFormatted: '$1.000',
    period: '/ mes (30 días)',
    accent: 'amber',
    icon: Sparkles,
    subtitle:
      'Amplía tu capacidad mensual de consultas con nuestro asistente culinario y nutricional.',
    features: [
      'Hasta 150 consultas mensuales en Chef IA (en lugar de las 10 consultas mensuales gratuitas)',
      'Experiencia limpia sin anuncios publicitarios en la Calculadora',
      'Generación de recetas personalizadas con cálculo exacto de macros',
      'Sugerencias basadas en ingredientes reales de ferias y supermercados chilenos',
    ],
  },
  locale_pro: {
    id: 'locale_pro',
    badge: 'SUSCRIPCIÓN COMERCIOS',
    title: 'Local Marketplace',
    priceFormatted: '$2.990',
    period: '/ mes (30 días)',
    accent: 'emerald',
    icon: Store,
    subtitle:
      'Ingresa tu local, verdulería o puesto de feria libre al Mapa y Marketplace de ChileBite.',
    features: [
      'Publicación verificada de tu local en el Mapa Interactivo y Grilla del Marketplace',
      'Posicionamiento destacado en tu comuna y región dentro del mapa',
      'Pizarra digital de Ofertas del Día y catálogo de productos frescos con precios',
      'Botón directo a tu WhatsApp para recibir encargos sin comisiones por venta',
    ],
  },
};

export function WebpayCheckoutModal({
  isOpen,
  onClose,
  planId = 'ai_pro',
  lockPlan = false,
}) {
  const { session, user } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState(planId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [showTestCards, setShowTestCards] = useState(false);

  React.useEffect(() => {
    if (planId) setSelectedPlan(planId);
    setError('');
  }, [planId, isOpen]);

  if (!isOpen) return null;

  const plan = PLAN_DETAILS[selectedPlan] || PLAN_DETAILS.ai_pro;
  const Icon = plan.icon;
  const isAiPlan = selectedPlan === 'ai_pro';

  const copyToClipboard = (text, label) => {
    navigator.clipboard?.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const handleStartWebpay = async () => {
    if (!session?.access_token) {
      const returnPath = `${window.location.pathname}?checkout=${encodeURIComponent(selectedPlan)}`;
      window.location.href = `/auth/login?redirect=${encodeURIComponent(returnPath)}`;
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/payments/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          planId: selectedPlan,
          returnOrigin: window.location.origin,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.token || !data.url) {
        throw new Error(
          data.error || 'No se pudo conectar con Webpay 3G de Transbank.'
        );
      }

      // Redirección estándar oficial a Webpay 3G enviando token_ws por POST
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = data.url;

      const tokenInput = document.createElement('input');
      tokenInput.type = 'hidden';
      tokenInput.name = 'token_ws';
      tokenInput.value = data.token;

      form.appendChild(tokenInput);
      document.body.appendChild(form);
      form.submit();
    } catch (err) {
      setError(err.message || 'Error al iniciar el pago con Webpay.');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className={`relative w-full max-w-xl rounded-3xl text-[#faede1] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden max-h-[92dvh] flex flex-col border transition-colors duration-200 ${
          isAiPlan
            ? 'bg-[#1a1512] border-[#382c23]'
            : 'bg-zinc-950 border-zinc-800'
        }`}
      >
        {/* Top Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isAiPlan
              ? 'border-[#382c23] bg-[#231d18]/80'
              : 'border-zinc-800/80 bg-zinc-900/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl border ${
                isAiPlan
                  ? 'bg-[#f0a262]/15 border-[#f0a262]/30 text-[#f0a262]'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span
                className={`text-xs font-bold uppercase tracking-wider block ${
                  isAiPlan ? 'text-[#f0a262]' : 'text-emerald-400'
                }`}
              >
                Pasarela Externa Segura · Webpay Plus
              </span>
              <h3 className="text-sm font-bold text-[#faede1]">
                Checkout Seguro Transbank Webpay
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#b39f8f] hover:text-white hover:bg-white/10 active:scale-95 transition-colors cursor-pointer"
            aria-label="Cerrar ventana de pago"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Selector de Plan (oculto cuando el checkout está enfocado en Chef IA) */}
          {lockPlan && isAiPlan ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-[#14100d] border border-[#382c23] flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#b39f8f]">
                  Plan Gratuito
                </span>
                <span className="text-xs font-bold text-[#d8c7b8] tabular-nums">
                  10 consultas / mes
                </span>
                <span className="text-[11px] text-[#b39f8f]">
                  Incluye anuncios en calculadora
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-[#f0a262]/12 border border-[#f0a262]/45 flex flex-col gap-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#f0a262]">
                  Suscripción Chef IA
                </span>
                <span className="text-xs font-black text-white tabular-nums">
                  150 consultas / mes
                </span>
                <span className="text-[11px] text-[#faede1]">
                  Sin anuncios · $1.000 CLP/mes
                </span>
              </div>
            </div>
          ) : (
            <div
              className={`grid grid-cols-2 gap-2 p-1.5 rounded-2xl border ${
                isAiPlan
                  ? 'bg-[#14100d] border-[#382c23]'
                  : 'bg-zinc-900 border-zinc-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedPlan('ai_pro')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer ${
                  isAiPlan
                    ? 'bg-[#f0a262] text-[#171310] shadow-md'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span className="tabular-nums">Chef IA ($1.000)</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPlan('locale_pro')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all active:scale-[0.98] cursor-pointer ${
                  !isAiPlan
                    ? 'bg-emerald-500 text-zinc-950 shadow-md'
                    : 'text-[#b39f8f] hover:text-[#faede1]'
                }`}
              >
                <Store className="w-4 h-4" />
                <span className="tabular-nums">Local Marketplace ($2.990)</span>
              </button>
            </div>
          )}

          {/* Tarjeta del Plan Seleccionado */}
          <div
            className={`p-5 rounded-2xl border ${
              isAiPlan
                ? 'bg-linear-to-br from-[#261f1a] via-[#211b17] to-[#1a1512] border-[#4d3b2e]'
                : 'bg-gradient-to-br from-zinc-900 via-zinc-900/90 to-zinc-950 border-zinc-800'
            }`}
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider mb-1 ${
                    isAiPlan ? 'text-[#f0a262]' : 'text-emerald-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {plan.badge}
                </span>
                <h4 className="text-2xl font-black text-white tracking-tight">
                  {plan.title}
                </h4>
              </div>
              <div className="text-right shrink-0">
                <div className="text-3xl font-black text-white tabular-nums tracking-tight">
                  {plan.priceFormatted}
                </div>
                <div className="text-[11px] text-[#d8c7b8] font-medium">
                  CLP {plan.period}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#d8c7b8] leading-relaxed mb-4">
              {plan.subtitle}
            </p>

            <ul
              className={`space-y-2.5 border-t pt-3.5 ${
                isAiPlan ? 'border-[#382c23]' : 'border-zinc-800/80'
              }`}
            >
              {plan.features.map((feat, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-[#faede1]/95"
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isAiPlan ? 'text-[#f0a262]' : 'text-emerald-400'
                    }`}
                  />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Guía de Tarjetas de Prueba (Sandbox Transbank) */}
          <div
            className={`rounded-2xl border p-4 ${
              isAiPlan
                ? 'bg-[#231d18]/70 border-[#382c23]'
                : 'bg-zinc-900/70 border-zinc-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#d8c7b8] flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#f0a262]" />
                Modo Pruebas Sandbox (Transbank)
              </span>
              <button
                type="button"
                onClick={() => setShowTestCards((v) => !v)}
                className="text-[11px] font-bold text-[#f0a262] hover:text-[#ffb87a] underline cursor-pointer"
              >
                {showTestCards ? 'Ocultar datos' : 'Ver tarjeta de prueba'}
              </button>
            </div>

            {showTestCards && (
              <div className="space-y-2 text-xs text-[#d8c7b8] mt-3 pt-3 border-t border-white/10">
                <p className="text-[11px] text-[#b39f8f] leading-relaxed">
                  Usa estos datos oficiales de Transbank en la siguiente pantalla de Webpay para simular un pago aprobado o rechazado:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center justify-between bg-black/35 px-3 py-2 rounded-xl border border-white/10">
                    <div>
                      <span className="text-[10px] text-[#b39f8f] block">
                        Tarjeta Crédito / Débito
                      </span>
                      <code className="font-mono font-bold text-[#f0a262] text-xs tabular-nums">
                        4051885600446623
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard('4051885600446623', 'card')
                      }
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#faede1] cursor-pointer"
                      title="Copiar número de tarjeta"
                    >
                      {copiedField === 'card' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between bg-black/35 px-3 py-2 rounded-xl border border-white/10">
                    <div>
                      <span className="text-[10px] text-[#b39f8f] block">
                        Fecha Exp / CVV
                      </span>
                      <code className="font-mono font-bold text-white text-xs tabular-nums">
                        06/28 · CVV: 123
                      </code>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-black/35 px-3 py-2 rounded-xl border border-white/10 sm:col-span-2">
                    <div>
                      <span className="text-[10px] text-[#b39f8f] block">
                        Login Banco de Prueba Transbank
                      </span>
                      <code className="font-mono font-bold text-emerald-300 text-xs tabular-nums">
                        RUT: 11111111-1 · Clave: 123
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard('11111111-1', 'rut')}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-[#faede1] flex items-center gap-1 cursor-pointer"
                    >
                      {copiedField === 'rut' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copiar RUT
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Garantía de Privacidad Financiera */}
          <div className="flex items-start gap-2.5 text-[11px] text-[#b39f8f] bg-black/20 p-3 rounded-xl border border-white/8">
            <Lock
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isAiPlan ? 'text-[#f0a262]' : 'text-emerald-400'
              }`}
            />
            <span>
              <strong>Protección de Datos Sensibles:</strong> Serás redirigido al
              servidor oficial de <strong>Transbank Webpay</strong>. ChileBite no
              solicita ni almacena los números de tu tarjeta ni claves bancarias.
            </span>
          </div>
        </div>

        {/* Footer CTA */}
        <div
          className={`px-6 py-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3 ${
            isAiPlan
              ? 'border-[#382c23] bg-[#231d18]/90'
              : 'border-zinc-800 bg-zinc-900/80'
          }`}
        >
          <div className="text-xs text-[#b39f8f]">
            {user ? (
              <span>
                Cuenta: <strong className="text-[#faede1]">{user.email}</strong>
              </span>
            ) : (
              <span className="text-[#f0a262]">
                Inicia sesión para vincular tu suscripción
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartWebpay}
            disabled={loading}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl disabled:opacity-50 font-black text-sm transition-all active:scale-[0.98] shadow-lg cursor-pointer ${
              isAiPlan
                ? 'bg-[#f0a262] hover:bg-[#ffb87a] text-[#171310] shadow-[#f0a262]/20'
                : 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-emerald-500/20'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Conectando con Webpay...</span>
              </>
            ) : (
              <>
                <span className="tabular-nums">Pagar {plan.priceFormatted} en Webpay</span>
                <ExternalLink className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default WebpayCheckoutModal;

