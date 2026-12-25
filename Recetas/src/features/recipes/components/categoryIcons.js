import {
  Flame,
  Leaf,
  Sprout,
  WheatOff,
  MilkOff,
  Utensils,
  Soup,
  CakeSlice,
  Croissant,
  CupSoda,
  Coffee,
  Cookie,
  Salad,
  UtensilsCrossed,
  Tag,
} from 'lucide-react';

const normalizeKey = (str = '') =>
  String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/**
 * Icono por nombre de categoría (Estilo de Vida / Tipo de Plato).
 * Si llega una categoría nueva desde la BD, cae en `Tag` sin romper nada.
 */
export function getCategoryIcon(name) {
  const k = normalizeKey(name);
  if (k.includes('keto')) return Flame;
  if (k.includes('vegan')) return Sprout;
  if (k.includes('vegetar')) return Leaf;
  if (k.includes('gluten')) return WheatOff;
  if (k.includes('lactos')) return MilkOff;

  if (k.includes('sopa') || k.includes('caldo')) return Soup;
  if (k.includes('postre')) return CakeSlice;
  if (k.includes('repost')) return Cookie;
  if (k.includes('panad')) return Croissant;
  if (k.includes('bebid')) return CupSoda;
  if (k.includes('desayun')) return Coffee;
  if (k.includes('aderez') || k.includes('salsa') || k.includes('ensalad')) return Salad;
  if (k.includes('snack') || k.includes('picoteo')) return UtensilsCrossed;
  if (k.includes('principal') || k.includes('plato')) return Utensils;

  return Tag;
}
