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
      'Generación de recetas personalizadas con cálculo exacto de macros',
      'Sugerencias basadas en ingredientes reales de ferias y supermercados chilenos',
      'Acceso prioritario en tu cuenta y calculadora nutricional',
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
}) {
  const { session, user } = useAuth();
  const [selectedPlan, setSelectedPlan] = useState(planId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [showTestCards, setShowTestCards] = useState(true);

  React.useEffect(() => {
    if (planId) setSelectedPlan(planId);
    setError('');
  }, [planId, isOpen]);

  if (!isOpen) return null;

  const plan = PLAN_DETAILS[selectedPlan] || PLAN_DETAILS.ai_pro;
  const Icon = plan.icon;

  const copyToClipboard = (text, label) => {
    navigator.clipboard?.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const handleStartWebpay = async () => {
    if (!session?.access_token) {
      window.location.href = '/auth/register';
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
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl rounded-3xl bg-zinc-950 border border-zinc-800 text-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/80 bg-zinc-900/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block">
                Pasarela Externa Segura · Webpay Plus REST
              </span>
              <h3 className="text-sm font-bold text-zinc-100">
                Checkout Oficial Transbank (`webpay3gint`)
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Cerrar ventana de pago"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Selector de Plan */}
          <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-zinc-900 border border-zinc-800">
            <button
              type="button"
              onClick={() => setSelectedPlan('ai_pro')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedPlan === 'ai_pro'
                  ? 'bg-[#b08968] text-zinc-950 shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Suscripción Chef IA ($1.000)</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedPlan('locale_pro')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedPlan === 'locale_pro'
                  ? 'bg-emerald-500 text-zinc-950 shadow-md'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>Local Marketplace ($2.990)</span>
            </button>
          </div>

          {/* Tarjeta del Plan Seleccionado */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900/90 to-zinc-950 border border-zinc-800">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-400 mb-1">
                  <Icon className="w-3.5 h-3.5" />
                  {plan.badge}
                </span>
                <h4 className="text-2xl font-black text-white">{plan.title}</h4>
              </div>
              <div className="text-right shrink-0">
                <div className="text-3xl font-black text-white">
                  {plan.priceFormatted}
                </div>
                <div className="text-[11px] text-zinc-400 font-medium">
                  CLP {plan.period}
                </div>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed mb-4">
              {plan.subtitle}
            </p>

            <ul className="space-y-2 border-t border-zinc-800/80 pt-3.5">
              {plan.features.map((feat, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-zinc-200"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Guía de Tarjetas de Prueba (Sandbox Transbank webpay3gint) */}
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4" />
                Modo Testeo Activo (`webpay3gint.transbank.cl`)
              </span>
              <button
                type="button"
                onClick={() => setShowTestCards((v) => !v)}
                className="text-[11px] font-semibold text-amber-300 underline cursor-pointer"
              >
                {showTestCards ? 'Ocultar datos' : 'Ver tarjetas de prueba'}
              </button>
            </div>

            {showTestCards && (
              <div className="space-y-2 text-xs text-zinc-300 mt-2 pt-2 border-t border-amber-500/20">
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Usa estos datos oficiales de Transbank en la siguiente pantalla de Webpay para simular un pago aprobado o rechazado:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center justify-between bg-zinc-950/80 px-3 py-2 rounded-xl border border-zinc-800">
                    <div>
                      <span className="text-[10px] text-zinc-400 block">
                        Tarjeta Crédito / Débito
                      </span>
                      <code className="font-mono font-bold text-amber-300 text-xs">
                        4051885600446623
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard('4051885600446623', 'card')
                      }
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
                      title="Copiar número de tarjeta"
                    >
                      {copiedField === 'card' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between bg-zinc-950/80 px-3 py-2 rounded-xl border border-zinc-800">
                    <div>
                      <span className="text-[10px] text-zinc-400 block">
                        Fecha Exp / CVV
                      </span>
                      <code className="font-mono font-bold text-white text-xs">
                        06/28 · CVV: 123
                      </code>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-zinc-950/80 px-3 py-2 rounded-xl border border-zinc-800 sm:col-span-2">
                    <div>
                      <span className="text-[10px] text-zinc-400 block">
                        Login Banco de Prueba Transbank
                      </span>
                      <code className="font-mono font-bold text-emerald-300 text-xs">
                        RUT: 11111111-1 · Clave: 123
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard('11111111-1', 'rut')}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-zinc-200 flex items-center gap-1 cursor-pointer"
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
          <div className="flex items-start gap-2.5 text-[11px] text-zinc-400 bg-zinc-900/50 p-3 rounded-xl border border-zinc-800/70">
            <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              <strong>Protección de Datos Sensibles:</strong> Serás redirigido al
              servidor oficial de <strong>Transbank Webpay</strong>. ChileBite no
              solicita ni almacena los números de tu tarjeta ni claves bancarias.
            </span>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 border-t border-zinc-800 bg-zinc-900/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-zinc-400">
            {user ? (
              <span>
                Cuenta: <strong className="text-zinc-200">{user.email}</strong>
              </span>
            ) : (
              <span className="text-amber-300">
                Inicia sesión para vincular tu suscripción
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartWebpay}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-black text-sm transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Conectando con Webpay...</span>
              </>
            ) : (
              <>
                <span>Pagar {plan.priceFormatted} en Webpay</span>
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

