import React, { useState, useRef, useEffect } from 'react';
import { Store, ShieldCheck, Sparkles, CreditCard, MapPin } from 'lucide-react';
import { LocalesHero } from './LocalesHero';
import { LocalesFilter } from './LocalesFilter';
import { LocalesGrid } from './LocalesGrid';
import { LocalesMapPreview } from './LocalesMapPreview';
import { ManageUserLocaleModal } from './ManageUserLocaleModal';
import { WebpayCheckoutModal } from '@/features/payments/components/WebpayCheckoutModal';
import { AuthProvider, useAuth } from '@/features/auth/context/AuthContext';
import {
  getSavedUserLocationSession,
  saveUserLocationSession,
  REGION_CENTERS,
} from '../utils/geo';
import { getMpRegionCookie, setMpRegionCookie } from '@/lib/cookies';
import type { Locale } from '../data/locales';

const LocalesSectionContent: React.FC = () => {
  const { session } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  const [selectedRegion, setSelectedRegionState] = useState("Todas");

  const setSelectedRegion = (region: string) => {
    setSelectedRegionState(region);
    setMpRegionCookie(region);
  };

  useEffect(() => {
    const savedRegion = getMpRegionCookie();
    if (savedRegion && Object.prototype.hasOwnProperty.call(REGION_CENTERS, savedRegion)) {
      setSelectedRegionState(savedRegion);
    }
  }, []);
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('q') || "";
    }
    return "";
  });
  const [selectedLocaleId, setSelectedLocaleId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(() =>
    getSavedUserLocationSession()
  );
  const [isReady, setIsReady] = useState(false);

  // Estados de Suscripción y Locales Pro
  const [hasLocaleSub, setHasLocaleSub] = useState(false);
  const [userLocale, setUserLocale] = useState<Locale | null>(null);
  const [customLocales, setCustomLocales] = useState<Locale[]>([]);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [showManageLocaleModal, setShowManageLocaleModal] = useState(false);

  const mapSectionRef = useRef<HTMLDivElement>(null);

  // Cargar locales personalizados desde localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem('chilebite_custom_locales');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCustomLocales(parsed);
      }
    } catch {
      // ignore
    }

    const handleCustomLocalesEvent = (e: any) => {
      if (Array.isArray(e?.detail)) {
        setCustomLocales(e.detail);
      }
    };
    window.addEventListener('chilebite:locales-updated', handleCustomLocalesEvent);
    return () => window.removeEventListener('chilebite:locales-updated', handleCustomLocalesEvent);
  }, []);

  // Consultar estado de suscripción en el servidor cuando hay sesión activa
  useEffect(() => {
    if (!session?.access_token) {
      setHasLocaleSub(false);
      return;
    }

    fetch('/api/payments/status', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        const active = Boolean(data?.locale_pro?.active);
        setHasLocaleSub(active);
        if (data?.userLocale) {
          setUserLocale(data.userLocale);
          setCustomLocales((prev) => {
            const without = prev.filter((l) => l.id !== data.userLocale.id);
            return [data.userLocale, ...without];
          });
        }

        if (active && typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('manage_locale') === '1') {
            setShowManageLocaleModal(true);
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      })
      .catch(() => { });
  }, [session?.access_token]);

  // Persistir coordenadas cuando cambien y recuperar GPS si ya hay consentimiento
  const handleUpdateUserLocation = (loc: { lat: number; lng: number } | null) => {
    setUserLocation(loc);
    if (loc) {
      saveUserLocationSession(loc);
    }
  };

  useEffect(() => {
    const handleLocationEvent = (e: any) => {
      setUserLocation(e?.detail || null);
    };
    window.addEventListener('chilebite:location-changed', handleLocationEvent);

    try {
      const saved = getSavedUserLocationSession();
      if (saved) {
        setUserLocation(saved);
        setIsReady(true);
      } else {
        const params = new URLSearchParams(window.location.search);
        const wantsNear = params.get('near') === '1';
        const hasConsent = localStorage.getItem('chilebite_geo_consent') === 'accepted';
        if ((wantsNear || hasConsent) && 'geolocation' in navigator) {
          const timer = setTimeout(() => setIsReady(true), 450);
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              clearTimeout(timer);
              const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
              setUserLocation(coords);
              saveUserLocationSession(coords);
              setIsReady(true);
            },
            () => {
              clearTimeout(timer);
              setIsReady(true);
            },
            { timeout: 6000, enableHighAccuracy: true }
          );
        } else {
          setIsReady(true);
        }
      }
    } catch {
      setIsReady(true);
    }

    return () => window.removeEventListener('chilebite:location-changed', handleLocationEvent);
  }, []);

  // When a user clicks "Ubicar en mapa" from a card, set the active local and scroll to the map
  const handleSelectLocaleFromGrid = (localeId: string) => {
    setSelectedLocaleId(localeId);
    if (mapSectionRef.current) {
      mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSavedUserLocale = (saved: Locale) => {
    setUserLocale(saved);
    setCustomLocales((prev) => [saved, ...prev.filter((l) => l.id !== saved.id)]);
    setSelectedLocaleId(saved.id);
    if (mapSectionRef.current) {
      mapSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  if (!isReady) {
    return (
      <div className="w-full min-h-screen bg-bg-page animate-pulse">
        <div className="h-[55vh] w-full bg-zinc-900/90 flex flex-col items-center justify-center px-6 space-y-5">
          <div className="h-12 w-3/4 max-w-xl rounded-2xl bg-zinc-800" />
          <div className="h-5 w-2/3 max-w-md rounded-xl bg-zinc-800" />
          <div className="h-14 w-full max-w-2xl rounded-full bg-zinc-800" />
        </div>
        <div className="max-w-7xl mx-auto px-6 py-10 space-y-8">
          <div className="h-12 w-full rounded-full bg-surface-muted dark:bg-zinc-800" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="h-80 rounded-2xl bg-surface-muted dark:bg-zinc-800" />
            <div className="h-80 rounded-2xl bg-surface-muted dark:bg-zinc-800" />
            <div className="h-80 rounded-2xl bg-surface-muted dark:bg-zinc-800" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-bg-page min-h-screen w-full max-w-full overflow-x-clip transition-colors animate-in fade-in duration-300">
      {/* Barra superior para Locatarios con Suscripción Local Marketplace activa */}
      {hasLocaleSub && (
        <div className="bg-emerald-950/90 border-b border-emerald-500/30 text-white px-4 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 text-zinc-950 font-black text-[11px] uppercase">
                <ShieldCheck className="w-3.5 h-3.5" />
                Local Marketplace Activo
              </span>
              <span className="text-emerald-100 font-medium">
                {userLocale
                  ? `Tu local "${userLocale.name}" está publicado y destacado en el Marketplace.`
                  : '¡Tu suscripción está activa! Ingresa los datos de tu local para aparecer en el Mapa y la Grilla.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {userLocale && (
                <button
                  type="button"
                  onClick={() => handleSelectLocaleFromGrid(userLocale.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Ver en el Mapa</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowManageLocaleModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black transition-all shadow cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                <span>{userLocale ? 'Editar mi Local' : 'Ingresar mi Local al Mapa'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <LocalesHero
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
      />
      <LocalesFilter
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        selectedRegion={selectedRegion}
        setSelectedRegion={setSelectedRegion}
      />
      <LocalesGrid
        selectedCategory={selectedCategory}
        selectedRegion={selectedRegion}
        searchQuery={searchQuery}
        selectedLocaleId={selectedLocaleId}
        onSelectLocale={handleSelectLocaleFromGrid}
        userLocation={userLocation}
        extraLocales={customLocales}
      />

      {/* Interactive Vector Map Anchor */}
      <div ref={mapSectionRef}>
        <LocalesMapPreview
          selectedRegion={selectedRegion}
          setSelectedRegion={setSelectedRegion}
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
          selectedLocaleId={selectedLocaleId}
          setSelectedLocaleId={setSelectedLocaleId}
          userLocation={userLocation}
          setUserLocation={handleUpdateUserLocation}
          extraLocales={customLocales}
        />
      </div>

      {/* Banner de Suscripción para Feriantes y Locales de Barrio */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-zinc-950 to-zinc-900 py-20 px-6 text-white border-t border-emerald-900/40">
        <div className="absolute -top-32 -right-32 size-96 rounded-full bg-emerald-600/10 blur-[100px] pointer-events-none" />
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-12">
            <div className="max-w-2xl text-center lg:text-left">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-black uppercase tracking-wider mb-4 border border-emerald-500/30">
                Para Feriantes y Comerciantes de Barrio
              </span>
              <h2 className="font-serif text-3xl font-bold md:text-5xl mb-4 leading-tight">
                ¿Vendes en ferias o tienes una verdulería?
              </h2>
              <p className="text-zinc-300 text-base md:text-lg mb-6 leading-relaxed">
                Muestra tu puesto en el mapa de ChileBite, publica tus ofertas de la semana y recibe pedidos directos a tu WhatsApp de vecinos de tu comuna.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8 text-left">
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
                  <div className="text-emerald-400 font-bold text-base mb-1">Mapa Activo</div>
                  <div className="text-xs text-zinc-400">Ubicación fija o itinerante según el día de feria.</div>
                </div>
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
                  <div className="text-emerald-400 font-bold text-base mb-1">Ofertas del Día</div>
                  <div className="text-xs text-zinc-400">Pizarra de precios actualizada desde tu celular.</div>
                </div>
                <div className="p-4 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
                  <div className="text-emerald-400 font-bold text-base mb-1">Pedidos WhatsApp</div>
                  <div className="text-xs text-zinc-400">Tus clientes te escriben y reservan con 1 clic.</div>
                </div>
              </div>
            </div>

            <div className="w-full lg:w-auto shrink-0 bg-white/10 dark:bg-zinc-900/90 border border-emerald-500/30 p-8 rounded-3xl shadow-2xl backdrop-blur-xl text-center max-w-sm">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                {hasLocaleSub ? 'Local Marketplace · Activo' : 'Local Marketplace'}
              </span>
              <div className="mt-2 mb-4">
                <span className="text-4xl font-black text-white">$2.990</span>
                <span className="text-zinc-400 text-sm"> / mes</span>
              </div>
              <p className="text-xs text-zinc-300 mb-6">
                Sin comisiones por ventas. 100% de tus ganancias para ti y tus caseros. Pago seguro vía Webpay Plus.
              </p>
              {hasLocaleSub ? (
                <button
                  type="button"
                  onClick={() => setShowManageLocaleModal(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold py-3.5 px-6 transition-all duration-300 shadow-lg shadow-emerald-500/20 hover:scale-[1.02] cursor-pointer"
                >
                  <Store className="w-4 h-4" />
                  <span>{userLocale ? 'Editar mi Local en el Mapa' : 'Publicar mi Local Ahora'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCheckoutModal(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold py-3.5 px-6 transition-all duration-300 shadow-lg shadow-emerald-500/20 hover:scale-[1.02] cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Suscribir mi Puesto con Webpay</span>
                </button>
              )}
              <p className="text-[11px] text-zinc-400 mt-3 flex items-center justify-center gap-1">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>Pasarela oficial Transbank Webpay 3G</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Modal Checkout Webpay */}
      <WebpayCheckoutModal
        isOpen={showCheckoutModal}
        onClose={() => setShowCheckoutModal(false)}
        planId="locale_pro"
      />

      {/* Modal Gestión de Local para Usuarios Suscritos */}
      {session?.access_token && (
        <ManageUserLocaleModal
          isOpen={showManageLocaleModal}
          onClose={() => setShowManageLocaleModal(false)}
          accessToken={session.access_token}
          initialLocale={userLocale}
          userLocation={userLocation}
          onSaved={handleSavedUserLocale}
        />
      )}
    </div>
  );
};

export const LocalesSection: React.FC = () => (
  <AuthProvider>
    <LocalesSectionContent />
  </AuthProvider>
);
