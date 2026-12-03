import React, { useState, useEffect } from 'react';
import {
  Store,
  MapPin,
  Phone,
  Clock,
  Sparkles,
  CheckCircle2,
  X,
  Plus,
  Trash2,
  Loader2,
  LocateFixed,
} from 'lucide-react';
import type { Locale, LocaleCategory, FreshProduct } from '../data/locales';

interface ManageUserLocaleModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessToken: string;
  initialLocale?: Locale | null;
  userLocation?: { lat: number; lng: number } | null;
  onSaved?: (savedLocale: Locale) => void;
}

const CATEGORIES: LocaleCategory[] = [
  'Verdulería',
  'Pescadería',
  'Tostadurías y Frutos Secos',
  'Quesería y Lácteos',
];

const REGIONS = [
  'Metropolitana de Santiago',
  'Valparaíso',
  'Biobío',
  'Coquimbo',
  'Maule',
  'La Araucanía',
  'Los Lagos',
  "O'Higgins",
];

export const ManageUserLocaleModal: React.FC<ManageUserLocaleModalProps> = ({
  isOpen,
  onClose,
  accessToken,
  initialLocale,
  userLocation,
  onSaved,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<LocaleCategory>('Verdulería');
  const [region, setRegion] = useState('Metropolitana de Santiago');
  const [commune, setCommune] = useState('Providencia');
  const [address, setAddress] = useState('');
  const [stallNumber, setStallNumber] = useState('Local Verificado');
  const [whatsappNumber, setWhatsappNumber] = useState('+569');
  const [hours, setHours] = useState('Martes a Domingo: 08:30 - 16:30 hrs');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState(
    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800'
  );
  const [tagsText, setTagsText] = useState('Palta, Tomates, Frutas de Estación');
  const [lat, setLat] = useState<string>('-33.4372');
  const [lng, setLng] = useState<string>('-70.6506');
  const [products, setProducts] = useState<FreshProduct[]>([
    { name: 'Palta Hass Primera', price: 3690, unit: 'kg' },
    { name: 'Tomate Limachino', price: 1590, unit: 'kg' },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (initialLocale) {
      setName(initialLocale.name || '');
      setCategory(initialLocale.category || 'Verdulería');
      setRegion(initialLocale.region || 'Metropolitana de Santiago');
      setCommune(initialLocale.commune || '');
      setAddress(initialLocale.address || '');
      setStallNumber(initialLocale.stallNumber || 'Local Verificado');
      setWhatsappNumber(initialLocale.whatsappNumber || '+569');
      setHours(initialLocale.hours || 'Martes a Domingo: 08:30 - 16:30 hrs');
      setDescription(initialLocale.description || '');
      setImage(
        initialLocale.image ||
          'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800'
      );
      setTagsText((initialLocale.tags || []).join(', '));
      setLat(String(initialLocale.lat ?? -33.4372));
      setLng(String(initialLocale.lng ?? -70.6506));
      if (
        initialLocale.featuredProducts &&
        initialLocale.featuredProducts.length > 0
      ) {
        setProducts(initialLocale.featuredProducts);
      }
    } else if (userLocation) {
      setLat(String(userLocation.lat.toFixed(5)));
      setLng(String(userLocation.lng.toFixed(5)));
    }
  }, [initialLocale, userLocation, isOpen]);

  if (!isOpen) return null;

  const handleUseCurrentGps = () => {
    if (userLocation) {
      setLat(String(userLocation.lat.toFixed(5)));
      setLng(String(userLocation.lng.toFixed(5)));
      return;
    }
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(String(pos.coords.latitude.toFixed(5)));
        setLng(String(pos.coords.longitude.toFixed(5)));
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 6000, enableHighAccuracy: true }
    );
  };

  const handleAddProduct = () => {
    setProducts((prev) => [
      ...prev,
      { name: '', price: 1990, unit: 'kg' },
    ]);
  };

  const handleRemoveProduct = (idx: number) => {
    setProducts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleProductChange = (
    idx: number,
    field: keyof FreshProduct,
    val: string | number
  ) => {
    setProducts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      const res = await fetch('/api/payments/locale', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          name,
          category,
          region,
          commune,
          address,
          stallNumber,
          whatsappNumber,
          hours,
          description,
          image,
          tags: tagsText
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          lat: parseFloat(lat),
          lng: parseFloat(lng),
          featuredProducts: products.filter((p) => p.name.trim()),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.locale) {
        throw new Error(data.error || 'No se pudo publicar el local.');
      }

      // Guardar en localStorage para que el Mapa y la Grilla lo muestren al instante
      try {
        const rawList = localStorage.getItem('chilebite_custom_locales');
        const list: Locale[] = rawList ? JSON.parse(rawList) : [];
        const filtered = list.filter((l) => l.id !== data.locale.id);
        const updated = [data.locale, ...filtered];
        localStorage.setItem(
          'chilebite_custom_locales',
          JSON.stringify(updated)
        );
        window.dispatchEvent(
          new CustomEvent('chilebite:locales-updated', {
            detail: updated,
          })
        );
      } catch {
        // Ignore storage error
      }

      onSaved?.(data.locale);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error al guardar tu local.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl rounded-3xl bg-zinc-950 border border-zinc-800 text-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-emerald-950/30">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-400">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-emerald-400">
                <Sparkles className="w-3 h-3" />
                Suscripción Local Marketplace
              </span>
              <h3 className="text-base font-bold text-white">
                {initialLocale
                  ? 'Editar mi Local en el Marketplace'
                  : 'Publicar mi Local en el Mapa y Marketplace'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="p-6 overflow-y-auto space-y-5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Nombre de tu Local o Puesto *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Verdulería El Huaso de Providencia"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Categoría del Comercio *
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as LocaleCategory)
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Región *
              </label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              >
                {REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Comuna *
              </label>
              <input
                type="text"
                required
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                placeholder="Ej: Ñuñoa, Recoleta, Concepción..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Dirección o Feria Libre *
              </label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ej: Av. Irarrázaval 2450"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Nº de Puesto / Referencia
              </label>
              <input
                type="text"
                value={stallNumber}
                onChange={(e) => setStallNumber(e.target.value)}
                placeholder="Ej: Puesto 48 - Pasillo Central"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                WhatsApp de Pedidos Directos
              </label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+56991234567"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                Horario de Atención
              </label>
              <input
                type="text"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="Lunes a Sábado: 08:00 - 17:00 hrs"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          {/* Coordenadas del Mapa */}
          <div className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                Coordenadas para el Mapa Interactivo
              </span>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-[11px] border border-emerald-500/30 transition-colors cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>
                  {locating
                    ? 'Obteniendo GPS...'
                    : 'Usar mi ubicación GPS actual'}
                </span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Latitud
                </label>
                <input
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Longitud
                </label>
                <input
                  type="number"
                  step="any"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Descripción e Ingredientes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-bold text-zinc-300 mb-1.5">
                Descripción de tu Local
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Cuenta qué hace especial a tus productos frescos, de dónde los traes y tus especialidades..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                Ingredientes Clave (separados por coma)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Palta, Tomate, Limones, Huevos de Campo"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-zinc-300 mb-1.5">
                URL de Imagen de Portada
              </label>
              <input
                type="url"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-white focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          {/* Pizarra de Ofertas del Día */}
          <div className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white">
                Pizarra de Ofertas y Productos Frescos
              </span>
              <button
                type="button"
                onClick={handleAddProduct}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-emerald-400 font-bold text-[11px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar producto
              </button>
            </div>

            <div className="space-y-2">
              {products.map((prod, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    placeholder="Producto (ej. Palta Hass)"
                    value={prod.name}
                    onChange={(e) =>
                      handleProductChange(idx, 'name', e.target.value)
                    }
                    className="col-span-6 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white"
                  />
                  <input
                    type="number"
                    placeholder="Precio CLP"
                    value={prod.price}
                    onChange={(e) =>
                      handleProductChange(
                        idx,
                        'price',
                        Number(e.target.value)
                      )
                    }
                    className="col-span-3 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white font-mono"
                  />
                  <input
                    type="text"
                    placeholder="kg / unidad"
                    value={prod.unit}
                    onChange={(e) =>
                      handleProductChange(idx, 'unit', e.target.value)
                    }
                    className="col-span-2 px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveProduct(idx)}
                    className="col-span-1 p-2 text-zinc-500 hover:text-red-400 flex justify-center cursor-pointer"
                    title="Eliminar producto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-black transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Publicando en Mapa...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Publicar en Local Marketplace</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

