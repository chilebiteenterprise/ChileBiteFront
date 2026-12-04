import React, { useState, useEffect } from 'react';
import { Skeleton } from '@heroui/react';
import {
  CreditCard,
  Sparkles,
  Store,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { Section, InfoRow } from './SettingsShared';
import { WebpayCheckoutModal } from '@/features/payments/components/WebpayCheckoutModal';

export function SubscriptionsSection({ session }) {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkoutPlan, setCheckoutPlan] = useState(null);

  useEffect(() => {
    if (!session?.access_token) {
      setLoading(false);
      return;
    }

    fetch('/api/payments/status', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        setStatusData(data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [session?.access_token]);

  if (loading) {
    return (
      <Section title="Suscripciones y Pagos (Webpay 3G)">
        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 flex-1">
              <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
              <div className="space-y-2 flex-1">
                <Skeleton className="w-48 h-5 rounded-lg" />
                <Skeleton className="w-72 h-3.5 rounded-md" />
              </div>
            </div>
            <Skeleton className="w-28 h-9 rounded-xl shrink-0" />
          </div>
          <Skeleton className="w-full h-16 rounded-2xl" />
        </div>
      </Section>
    );
  }

  const aiSub = statusData?.ai_pro;
  const localeSub = statusData?.locale_pro;

  return (
    <>
      <Section title="Suscripción Asistente de Inteligencia Artificial">
        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-amber-500/15 text-amber-500 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-text-main dark:text-zinc-100">
                    Suscripción Chef IA
                  </h3>
                  {aiSub?.active ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[11px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" />
                      Activa (150/mes)
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-zinc-500/15 text-text-muted dark:text-zinc-400 text-[11px] font-bold">
                      Plan Gratuito (10 consultas/mes)
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-muted dark:text-zinc-400 mt-1 max-w-md">
                  Amplía tu límite de 10 a 150 consultas mensuales en Chef IA con recetas personalizadas y cálculo nutricional ($1.000 CLP / mes).
                </p>
              </div>
            </div>

            {aiSub?.active ? (
              <a
                href="/calculadora"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all"
              >
                <span>Abrir Chef IA</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setCheckoutPlan('ai_pro')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-primary hover:bg-[#633612] dark:bg-[#f0a262] dark:hover:bg-[#ffb87a] text-white dark:text-zinc-950 text-xs font-bold transition-all cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Suscribirme por $1.000/mes</span>
              </button>
            )}
          </div>

          {aiSub?.active && aiSub.record && (
            <div className="mt-3 pt-3 border-t border-border-subtle dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-text-muted dark:text-zinc-500 block">
                  Orden Webpay:
                </span>
                <span className="font-mono font-bold text-text-main dark:text-zinc-200">
                  {aiSub.record.buyOrder}
                </span>
              </div>
              <div>
                <span className="text-text-muted dark:text-zinc-500 block">
                  Tarjeta / Autorización:
                </span>
                <span className="font-mono font-bold text-text-main dark:text-zinc-200">
                  **** {aiSub.record.cardNumber} (Cód. {aiSub.record.authorizationCode})
                </span>
              </div>
              <div>
                <span className="text-text-muted dark:text-zinc-500 block">
                  Vigente hasta:
                </span>
                <span className="font-bold text-emerald-500">
                  {new Date(aiSub.record.expiresAt).toLocaleDateString('es-CL')}
                </span>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section title="Suscripción Locales & Feriantes del Marketplace">
        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-emerald-500/15 text-emerald-500 shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-text-main dark:text-zinc-100">
                    Local Marketplace
                  </h3>
                  {localeSub?.active ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-500 text-[11px] font-black uppercase">
                      <CheckCircle2 className="w-3 h-3" />
                      Activo
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-zinc-500/15 text-text-muted dark:text-zinc-400 text-[11px] font-bold">
                      Inactivo
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-muted dark:text-zinc-400 mt-1 max-w-md">
                  Publica tu local, verdulería o puesto de feria libre en el Mapa Interactivo y Marketplace de ChileBite con catálogo y WhatsApp directo ($2.990 CLP / mes).
                </p>
              </div>
            </div>

            {localeSub?.active ? (
              <a
                href="/marketplace?manage_locale=1"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Gestionar mi Local en el Mapa</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setCheckoutPlan('locale_pro')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>Suscribir mi Local por $2.990/mes</span>
              </button>
            )}
          </div>

          {localeSub?.active && localeSub.record && (
            <div className="mt-3 pt-3 border-t border-border-subtle dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-text-muted dark:text-zinc-500 block">
                  Orden Webpay:
                </span>
                <span className="font-mono font-bold text-text-main dark:text-zinc-200">
                  {localeSub.record.buyOrder}
                </span>
              </div>
              <div>
                <span className="text-text-muted dark:text-zinc-500 block">
                  Tarjeta / Autorización:
                </span>
                <span className="font-mono font-bold text-text-main dark:text-zinc-200">
                  **** {localeSub.record.cardNumber} (Cód. {localeSub.record.authorizationCode})
                </span>
              </div>
              <div>
                <span className="text-text-muted dark:text-zinc-500 block">
                  Vigente hasta:
                </span>
                <span className="font-bold text-emerald-500">
                  {new Date(localeSub.record.expiresAt).toLocaleDateString('es-CL')}
                </span>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section title="Seguridad Bancaria">
        <InfoRow
          icon={ShieldCheck}
          iconColor="#10b981"
          label="Procesador Externo Certificado PCI-DSS"
          value="Transbank Webpay Plus REST (webpay3gint.transbank.cl) — ChileBite no almacena números de tarjeta ni CVV."
        />
      </Section>

      <WebpayCheckoutModal
        isOpen={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        planId={checkoutPlan || 'ai_pro'}
      />
    </>
  );
}
