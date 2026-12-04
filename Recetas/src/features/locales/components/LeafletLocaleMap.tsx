import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Star,
  ExternalLink,
  Navigation,
  Compass,
  MessageCircle,
  X,
  Plus,
  Minus,
  Crosshair,
} from 'lucide-react';
import type { Locale } from '../data/locales';
import { getGoogleMapsUrl, getWazeUrl } from '../utils/geo';

interface LeafletLocaleMapProps {
  locales: Locale[];
  center: [number, number]; // [lng, lat]
  zoom: number;
  userLocation?: { lat: number; lng: number } | null;
  selectedLocale?: Locale | null;
  highlightedLocaleId?: string | null;
  onSelectLocale?: (locale: Locale | null) => void;
  showCatalogActionInCurrentTab?: boolean;
}

const CATEGORY_COLORS: Record<string, { bg: string; label: string }> = {
  'Verdulería': { bg: '#059669', label: 'Verdulería' },
  'Pescadería': { bg: '#0284c7', label: 'Pescadería' },
  'Tostadurías y Frutos Secos': { bg: '#d97706', label: 'Frutos Secos' },
  'Quesería y Lácteos': { bg: '#ca8a04', label: 'Quesería' },
};

function getPinColor(category: string): string {
  return CATEGORY_COLORS[category]?.bg || '#3f3f46';
}

function getTileUrl(isDark: boolean): string {
  return isDark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
}

export const LeafletLocaleMap: React.FC<LeafletLocaleMapProps> = ({
  locales,
  center,
  zoom,
  userLocation = null,
  selectedLocale = null,
  highlightedLocaleId = null,
  onSelectLocale,
  showCatalogActionInCurrentTab = false,
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const layerGroupRef = useRef<import('leaflet').LayerGroup | null>(null);
  const tileLayerRef = useRef<import('leaflet').TileLayer | null>(null);
  const [leafletFailed, setLeafletFailed] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const onSelectRef = useRef(onSelectLocale);
  onSelectRef.current = onSelectLocale;

  useEffect(() => {
    let cancelled = false;

    async function initLeaflet() {
      try {
        const [leafletMod] = await Promise.all([
          import('leaflet'),
          import('leaflet/dist/leaflet.css'),
        ]);
        if (cancelled || !mapElRef.current) return;

        const L = leafletMod.default ?? leafletMod;
        leafletRef.current = L;

        const map = L.map(mapElRef.current, {
          center: [center[1], center[0]],
          zoom,
          zoomControl: false,
          attributionControl: true,
        });

        const isDark = document.documentElement.classList.contains('dark');
        const tiles = L.tileLayer(getTileUrl(isDark), {
          attribution: '&copy; OpenStreetMap &copy; CARTO',
          maxZoom: 19,
        }).addTo(map);

        const group = L.layerGroup().addTo(map);

        mapInstanceRef.current = map;
        tileLayerRef.current = tiles;
        layerGroupRef.current = group;
        setIsReady(true);

        // Observe theme toggles while 2D fallback map is active
        const observer = new MutationObserver(() => {
          const darkNow = document.documentElement.classList.contains('dark');
          if (tileLayerRef.current) {
            tileLayerRef.current.setUrl(getTileUrl(darkNow));
          }
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class'],
        });

        // Recalculate size once container transitions settle
        setTimeout(() => map.invalidateSize(), 150);

        return () => {
          observer.disconnect();
        };
      } catch {
        if (!cancelled) setLeafletFailed(true);
      }
      return undefined;
    }

    let cleanupObserver: (() => void) | undefined;
    initLeaflet().then((fn) => {
      cleanupObserver = fn;
    });

    return () => {
      cancelled = true;
      cleanupObserver?.();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      layerGroupRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Update center/zoom cleanly when parent region or location changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !isReady) return;
    map.flyTo([center[1], center[0]], zoom, { duration: 0.9 });
  }, [center[0], center[1], zoom, isReady]);

  // Center on selected locale when selected
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !isReady || !selectedLocale) return;
    map.flyTo([selectedLocale.lat, selectedLocale.lng], Math.max(map.getZoom(), 14), {
      duration: 0.7,
    });
  }, [selectedLocale?.id, isReady]);

  // Render category markers and optional user marker
  useEffect(() => {
    const L = leafletRef.current;
    const group = layerGroupRef.current;
    if (!L || !group || !isReady) return;

    group.clearLayers();

    if (userLocation) {
      const userIcon = L.divIcon({
        className: 'chilebite-leaflet-user',
        html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:22px;height:22px;"><span style="position:absolute;inset:-4px;border-radius:9999px;background:rgba(59,130,246,0.35);"></span><span style="position:relative;width:16px;height:16px;border-radius:9999px;background:#2563eb;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></span></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      L.marker([userLocation.lat, userLocation.lng], { icon: userIcon })
        .bindTooltip('Tu ubicación GPS', { direction: 'top', offset: [0, -10] })
        .addTo(group);
    }

    locales.forEach((loc) => {
      const isSelected =
        selectedLocale?.id === loc.id || highlightedLocaleId === loc.id;
      const color = getPinColor(loc.category);
      const size = isSelected ? 40 : 32;
      const ring = isSelected ? '0 0 0 4px rgba(16,185,129,0.55),' : '';

      const icon = L.divIcon({
        className: 'chilebite-leaflet-pin',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:${ring}0 6px 14px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform 0.15s ease;">
          <svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(size * 0.48)}" height="${Math.round(size * 0.48)}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
        </div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([loc.lat, loc.lng], { icon, zIndexOffset: isSelected ? 400 : 0 });
      marker.bindTooltip(`${loc.name}${loc.commune ? ` · ${loc.commune}` : ''}`, {
        direction: 'top',
        offset: [0, -size / 2],
      });
      marker.on('click', () => {
        onSelectRef.current?.(loc);
      });
      marker.addTo(group);
    });
  }, [locales, userLocation, selectedLocale?.id, highlightedLocaleId, isReady]);

  if (leafletFailed) {
    return (
      <div className="w-full h-full flex flex-col justify-between px-6 pt-28 pb-16 md:px-8 bg-surface-card text-text-main overflow-y-auto">
        <div className="flex items-start gap-3 pb-4 border-b border-border-subtle">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-text-main">
              Locales disponibles ({locales.length})
            </h3>
            <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
              No se pudo cargar el visor de mapa en esta conexión. Puedes abrir cualquier ruta directo en Google Maps o Waze.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 my-5">
          {locales.slice(0, 6).map((loc) => (
            <div
              key={loc.id}
              className="rounded-2xl bg-surface-muted/45 border border-border-subtle p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {loc.category} · {loc.commune || loc.region}
                </span>
                <p className="font-bold text-sm text-text-main line-clamp-1">{loc.name}</p>
                {loc.address && (
                  <p className="text-xs text-text-muted line-clamp-1">{loc.address}</p>
                )}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <a
                  href={getGoogleMapsUrl(loc.lat, loc.lng, loc.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-card border border-border-subtle hover:border-emerald-500/50 text-[11px] font-bold text-text-main transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Google Maps</span>
                </a>
                <a
                  href={getWazeUrl(loc.lat, loc.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-card border border-border-subtle hover:border-sky-500/50 text-[11px] font-bold text-text-main transition-colors"
                >
                  <Navigation className="w-3 h-3" />
                  <span>Waze</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-surface-muted">
      <div ref={mapElRef} className="w-full h-full z-0" />

      {/* 2D Map Zoom & Recenter Controls (top-right, clear of floating badge & legend) */}
      <div className="absolute top-4 right-4 z-10 flex flex-col gap-1.5">
        <div className="flex flex-col rounded-xl bg-white/95 dark:bg-zinc-950/95 border border-zinc-200/80 dark:border-zinc-800 shadow-lg overflow-hidden">
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomIn()}
            className="w-8 h-8 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Acercar mapa"
            title="Acercar"
          >
            <Plus className="size-4" />
          </button>
          <div className="h-px bg-zinc-200 dark:bg-zinc-800" />
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomOut()}
            className="w-8 h-8 flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Alejar mapa"
            title="Alejar"
          >
            <Minus className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => mapInstanceRef.current?.flyTo([center[1], center[0]], zoom, { duration: 0.7 })}
          className="w-8 h-8 rounded-xl bg-white/95 dark:bg-zinc-950/95 border border-zinc-200/80 dark:border-zinc-800 shadow-lg flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          aria-label="Centrar mapa"
          title="Centrar vista"
        >
          <Crosshair className="size-4" />
        </button>
      </div>

      {/* Selected Locale Detail Floating Card */}
      {selectedLocale && (
        <div className="absolute bottom-4 right-4 z-20 w-[285px] sm:w-[300px] max-w-[calc(100%-2rem)] bg-white/95 dark:bg-zinc-950/95 backdrop-blur-xl text-zinc-900 dark:text-zinc-100 rounded-2xl shadow-2xl border border-zinc-200/80 dark:border-zinc-800 p-3.5 animate-in fade-in zoom-in-95 duration-200">
          <button
            type="button"
            onClick={() => onSelectLocale?.(null)}
            className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Cerrar tarjeta de local"
          >
            <X className="size-3.5" />
          </button>

          <div className="relative aspect-video rounded-xl overflow-hidden mb-2.5 shadow-sm bg-zinc-100 dark:bg-zinc-800">
            <img
              src={selectedLocale.image}
              alt={selectedLocale.name}
              className="w-full h-full object-cover"
            />
            {selectedLocale.stallNumber && (
              <span className="absolute top-2 left-2 bg-black/80 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                {selectedLocale.stallNumber}
              </span>
            )}
          </div>

          <div className="flex items-start justify-between gap-1.5 mb-1">
            <h4 className="font-serif font-bold text-sm text-zinc-900 dark:text-white leading-tight">
              {selectedLocale.name}
            </h4>
            <span className="flex items-center gap-1 text-xs font-bold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded shrink-0">
              <Star className="size-3 fill-amber-500 text-amber-500" />
              <span>{selectedLocale.rating}</span>
            </span>
          </div>

          <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
            <MapPin className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="truncate">
              {selectedLocale.address ? `${selectedLocale.address}, ` : ''}
              {selectedLocale.commune || selectedLocale.region}
            </span>
          </div>

          <div className="flex flex-col gap-1.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center gap-1.5">
              <a
                href={`/marketplace/${selectedLocale.id}`}
                target={showCatalogActionInCurrentTab ? undefined : '_blank'}
                rel={showCatalogActionInCurrentTab ? undefined : 'noopener noreferrer'}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm active:scale-95"
              >
                <span>Ver Catálogo</span>
                <ExternalLink className="size-3" />
              </a>

              {selectedLocale.whatsappNumber && (
                <a
                  href={`https://wa.me/${selectedLocale.whatsappNumber.replace(/\+/g, '')}?text=${encodeURIComponent(
                    `¡Hola ${selectedLocale.name}! Los encontré en el mapa de ChileBite y quisiera consultar por sus productos.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-1.5 px-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-all shadow-sm active:scale-95 inline-flex items-center gap-1"
                >
                  <MessageCircle className="size-3" />
                  <span>WhatsApp</span>
                </a>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <a
                href={getGoogleMapsUrl(selectedLocale.lat, selectedLocale.lng, selectedLocale.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-medium transition-colors"
              >
                <Navigation className="size-3 text-emerald-600 dark:text-emerald-400" />
                <span>Google Maps</span>
              </a>
              <a
                href={getWazeUrl(selectedLocale.lat, selectedLocale.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-medium transition-colors"
              >
                <Compass className="size-3 text-sky-600 dark:text-sky-400" />
                <span>Waze</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
