import { useEffect, useRef, useState } from 'react';
import { getEffectiveConsent, getSubTierCookie } from '@/lib/cookies';

/**
 * Componente Google AdSense para ChileBite.
 *
 *  Publisher ID activo: ca-pub-8451477510853664
 */
export default function AdSenseBanner({
  slot = 'REEMPLAZA_CON_TU_SLOT',
  format = 'auto',
  className = '',
  hideForAiSubscribers = false,
}) {
  const adRef = useRef(null);
  const pushed = useRef(false);
  const [hiddenBySub, setHiddenBySub] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Sincronizar modo de personalización de anuncios según cb_consent
    const syncAdPersonalization = (prefs) => {
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.requestNonPersonalizedAds = prefs?.marketing ? 0 : 1;
      } catch {}
    };
    syncAdPersonalization(getEffectiveConsent());

    const handleConsentUpdate = (e) => {
      syncAdPersonalization(e?.detail || getEffectiveConsent());
    };
    window.addEventListener('chilebite:consent-updated', handleConsentUpdate);

    if (!hideForAiSubscribers) {
      return () => {
        window.removeEventListener('chilebite:consent-updated', handleConsentUpdate);
      };
    }

    const subTier = getSubTierCookie();
    if (window.__chilebiteAiSubActive || subTier === 'ai' || subTier === 'both') {
      setHiddenBySub(true);
    }

    const handleSubStatus = (e) => {
      setHiddenBySub(Boolean(e?.detail?.active));
    };
    window.addEventListener('chilebite:ai-sub-status', handleSubStatus);
    return () => {
      window.removeEventListener('chilebite:consent-updated', handleConsentUpdate);
      window.removeEventListener('chilebite:ai-sub-status', handleSubStatus);
    };
  }, [hideForAiSubscribers]);

  useEffect(() => {
    // Solo ejecutar una vez y solo cuando AdSense esté cargado
    if (pushed.current || hiddenBySub) return;
    try {
      if (typeof window !== 'undefined' && window.adsbygoogle) {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        pushed.current = true;
      }
    } catch (e) {
      // AdSense aún no está cargado o bloqueado por AdBlocker
    }
  }, [hiddenBySub]);

  if (hiddenBySub) return null;

  // No renderizar en modo desarrollo para no generar impresiones inválidas
  if (import.meta.env.DEV) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border-2 border-dashed border-[#7c5838]/40 bg-[#b08968]/10 text-[#7c5838] dark:text-[#e0ba98] text-xs font-semibold py-4 ${className}`}
      >
        [Anuncio AdSense — solo visible en producción]
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${className}`} ref={adRef}>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client="ca-pub-8451477510853664"
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}
