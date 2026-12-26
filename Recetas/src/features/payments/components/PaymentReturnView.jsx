import React, { useEffect, useState, useRef } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Sparkles,
  Store,
  ArrowRight,
  CreditCard,
  Receipt,
} from 'lucide-react';
import { AuthProvider, useAuth } from '@/features/auth/context/AuthContext';

const PAYMENT_TYPE_LABELS = {
  VD: 'Venta Débito (Redcompra)',
  VN: 'Venta Normal Crédito (Sin cuotas)',
  VC: 'Venta en Cuotas',
  SI: '3 Cuotas sin interés',
  S2: '2 Cuotas sin interés',
  NC: 'N Cuotas sin interés',
  VP: 'Venta Prepago',
};

function PaymentReturnContent({ tokenWs, tbkToken, planHint }) {
  const { session, loading: authLoading, refreshProfile } = useAuth();
  const [status, setStatus] = useState('verifying'); // 'verifying' | 'approved' | 'rejected' | 'aborted' | 'error'
  const [receipt, setReceipt] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const committedRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;

    if (!session?.access_token) {
      setStatus('error');
      setErrorMsg(
        'Debes tener tu sesión iniciada para confirmar y asociar el pago a tu cuenta.'
      );
      return;
    }

    if (committedRef.current) return;
    committedRef.current = true;

    const confirmPayment = async () => {
      try {
        const res = await fetch('/api/payments/commit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            token_ws: tokenWs || null,
            tbk_token: tbkToken || null,
            planId: planHint || null,
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          throw new Error(
            data.error || 'No se pudo confirmar la transacción con Webpay.'
          );
        }

        setReceipt(data);

        if (data.approved) {
          setStatus('approved');
          // Refrescar sesión de Supabase para que user_metadata tenga la suscripción recién firmada
          await refreshProfile?.();
        } else if (data.aborted) {
          setStatus('aborted');
        } else {
          setStatus('rejected');
        }
      } catch (err) {
        setStatus('error');
        setErrorMsg(err.message || 'Error al verificar el pago con Transbank.');
      }
    };

    confirmPayment();
  }, [authLoading, session, tokenWs, tbkToken, planHint, refreshProfile]);

  const formatCLP = (val) =>
    new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    }).format(Number(val) || 0);

  const isAiPlan = (receipt?.plan?.id || planHint) === 'ai_pro';

  return (
    <div className="max-w-xl mx-auto px-4 py-16">
      <div className="rounded-3xl bg-[#1a1512] border border-[#382c23] text-[#faede1] shadow-[0_24px_60px_rgba(0,0,0,0.45)] overflow-hidden">
        {/* Top Banner */}
        <div className="px-6 py-4 bg-[#231d18]/90 border-b border-[#382c23] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#f0a262]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#d8c7b8]">
              Comprobante Oficial · Transbank Webpay
            </span>
          </div>
          <span className="text-[11px] font-medium text-[#b39f8f]">
            Sandbox
          </span>
        </div>

        {/* Estado: Verificando */}
        {status === 'verifying' && (
          <div className="p-8 space-y-6 animate-pulse">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-zinc-800 mx-auto"></div>
              <div className="h-6 w-64 rounded-xl bg-zinc-800 mx-auto"></div>
              <p className="text-xs font-medium text-zinc-400">
                Confirmando tu transacción con Transbank...
              </p>
            </div>
            <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 space-y-3">
              <div className="h-4 w-full rounded bg-zinc-800"></div>
              <div className="h-4 w-5/6 rounded bg-zinc-800"></div>
              <div className="h-4 w-2/3 rounded bg-zinc-800"></div>
            </div>
          </div>
        )}

        {/* Estado: Pago Aprobado */}
        {status === 'approved' && receipt && (
          <div className="p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400 mb-3">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black uppercase tracking-wider">
                Pago Autorizado · Suscripción Activa
              </span>
              <h1 className="text-2xl md:text-3xl font-black text-white">
                ¡Suscripción {receipt.plan?.shortName || 'ChileBite'} Activada!
              </h1>
              <p className="text-xs text-zinc-400">
                Tu suscripción ha sido verificada y está activa por 30 días.
              </p>
            </div>

            {/* Detalle del Comprobante Exigido por Transbank */}
            <div className="rounded-2xl bg-[#231d18]/90 border border-[#382c23] p-5 space-y-3 text-xs">
              <div className="flex items-center gap-2 text-[#d8c7b8] font-bold pb-2 border-b border-[#382c23]">
                <Receipt className="w-4 h-4 text-[#f0a262]" />
                <span>Detalle de la Transacción Webpay Plus</span>
              </div>

              <div className="grid grid-cols-2 gap-y-2.5 text-[#d8c7b8]">
                <span className="text-[#b39f8f]">Plan contratado:</span>
                <span className="font-bold text-right text-white">
                  {receipt.plan?.name}
                </span>

                <span className="text-[#b39f8f]">Monto pagado:</span>
                <span className="font-black text-right text-emerald-400 text-sm tabular-nums">
                  {formatCLP(receipt.amount)} CLP
                </span>

                <span className="text-[#b39f8f]">Orden de Compra:</span>
                <span className="font-mono text-right text-[#faede1] tabular-nums">
                  {receipt.buyOrder}
                </span>

                <span className="text-[#b39f8f]">Código Autorización:</span>
                <span className="font-mono font-bold text-right text-[#f0a262] tabular-nums">
                  {receipt.authorizationCode}
                </span>

                <span className="text-[#b39f8f]">Tarjeta (últimos 4 dígitos):</span>
                <span className="font-mono text-right text-[#faede1] tabular-nums flex items-center justify-end gap-1">
                  <CreditCard className="w-3.5 h-3.5 text-[#b39f8f]" />
                  **** **** **** {receipt.cardNumber}
                </span>

                <span className="text-[#b39f8f]">Tipo de Pago:</span>
                <span className="text-right text-[#faede1]">
                  {PAYMENT_TYPE_LABELS[receipt.paymentTypeCode] ||
                    receipt.paymentTypeCode ||
                    'Webpay'}
                </span>

                <span className="text-[#b39f8f]">Vigente hasta:</span>
                <span className="font-semibold text-right text-emerald-300">
                  {receipt.subscription?.expiresAt
                    ? new Date(
                        receipt.subscription.expiresAt
                      ).toLocaleDateString('es-CL', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                      })
                    : '30 días'}
                </span>
              </div>
            </div>

            {/* Botones de Acción según el Plan */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {receipt.plan?.id === 'locale_pro' ? (
                <a
                  href="/marketplace?manage_locale=1"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black text-sm transition-all shadow-lg shadow-emerald-500/20"
                >
                  <Store className="w-4 h-4" />
                  <span>Ingresar / Gestionar mi Local en el Mapa</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              ) : (
                <a
                  href="/calculadora"
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#b08968] hover:bg-[#c69d7a] text-zinc-950 font-black text-sm transition-all shadow-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Ir al Chef IA (150 consultas/mes)</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              )}

              <a
                href="/profile/settings?tab=subscriptions"
                className="inline-flex items-center justify-center py-3.5 px-5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition-all"
              >
                Ver mis suscripciones
              </a>
            </div>
          </div>
        )}

        {/* Estado: Rechazado */}
        {status === 'rejected' && (
          <div className="p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
              <XCircle className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-black text-white">
                Transacción Rechazada por Webpay
              </h1>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                {receipt?.message ||
                  'El banco emisor no autorizó el cobro. No se ha realizado ningún cargo en tu tarjeta.'}
              </p>
              {receipt?.buyOrder && (
                <p className="text-xs font-mono text-zinc-500">
                  Orden de compra: {receipt.buyOrder} · Código respuesta:{' '}
                  {receipt.responseCode}
                </p>
              )}
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <a
                href={isAiPlan ? '/calculadora?checkout=ai_pro' : '/marketplace'}
                className={`px-5 py-3 rounded-xl font-bold text-xs transition-all ${
                  isAiPlan
                    ? 'bg-[#f0a262] hover:bg-[#ffb87a] text-[#171310]'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                }`}
              >
                {isAiPlan ? 'Volver a intentar en Calculadora' : 'Volver a intentar'}
              </a>
              <a
                href="/profile/settings?tab=subscriptions"
                className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition-all"
              >
                Ir a Ajustes
              </a>
            </div>
          </div>
        )}

        {/* Estado: Anulado por el Usuario */}
        {status === 'aborted' && (
          <div className="p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400">
              <AlertTriangle className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-black text-white">
                Compra Anulada en Webpay
              </h1>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                Cancelaste el proceso de pago desde el portal de Transbank antes
                de finalizar. No se realizó ningún cobro.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              {isAiPlan ? (
                <>
                  <a
                    href="/calculadora?checkout=ai_pro"
                    className="px-5 py-3 rounded-xl bg-[#f0a262] hover:bg-[#ffb87a] text-[#171310] font-bold text-xs transition-all"
                  >
                    Volver a intentar en Calculadora
                  </a>
                  <a
                    href="/calculadora"
                    className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition-all"
                  >
                    Ir a la Calculadora
                  </a>
                </>
              ) : (
                <>
                  <a
                    href="/marketplace"
                    className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-all"
                  >
                    Volver al Marketplace
                  </a>
                  <a
                    href="/calculadora"
                    className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs transition-all"
                  >
                    Ir a la Calculadora IA
                  </a>
                </>
              )}
            </div>
          </div>
        )}

        {/* Estado: Error Técnico */}
        {status === 'error' && (
          <div className="p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center mx-auto text-red-400">
              <AlertTriangle className="w-9 h-9" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-black text-white">
                No pudimos verificar el comprobante
              </h1>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                {errorMsg}
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <a
                href="/profile/settings?tab=subscriptions"
                className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-all"
              >
                Revisar mis Suscripciones
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PaymentReturnView(props) {
  return (
    <AuthProvider>
      <PaymentReturnContent {...props} />
    </AuthProvider>
  );
}

