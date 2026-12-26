import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { supabase } from '@/lib/supabaseClient';
import CopilotChat from './CopilotChat';
import { Sparkles, Utensils, Users, Minus, Plus, Copy, Check } from 'lucide-react';
import { WebpayCheckoutModal } from '@/features/payments/components/WebpayCheckoutModal';
import { AuthProvider, useAuth } from '@/features/auth/context/AuthContext';
import { ALL_UNIT_OPTIONS, getAvailableUnitsForIngredient, formatScaledIngredient } from '@/shared/utils/unitRules';
import { trackAnalyticsEvent } from '@/lib/analyticsClient';
import { getEffectiveConsent, deleteCookie, COOKIE_NAMES } from '@/lib/cookies';
import FeedbackBanner from '@/shared/ui/FeedbackBanner';

const normalize = (s = "") =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ─────────────────────────────────────────────────────────────────────────────
// Helpers de conversión de unidades y pasos (10 g / 0.01 kg)
// ─────────────────────────────────────────────────────────────────────────────
const getUnitGramsFactor = (ing, unit) => {
  if (unit === 'kg' || unit === 'l') return 1000;
  if (unit === 'g' || unit === 'ml') return 1;
  if (unit === 'unidad') return Number(ing?.peso_por_unidad_gramos) || 100;
  if (unit === 'taza') {
    return Number(ing?.peso_por_taza_gramos) || (ing?.tipo_medida === 'volumen' ? 240 : 200);
  }
  if (unit === 'cda') return Number(ing?.peso_por_cucharada_gramos) || 15;
  return 1;
};

const getStepForUnit = (unit) => {
  if (unit === 'g' || unit === 'ml') return 10;
  if (unit === 'kg' || unit === 'l') return 0.01; // 0.01 kg = 10 gramos exactos
  return 0.5;
};

const getMinForUnit = (unit) => {
  if (unit === 'g' || unit === 'ml') return 10;
  if (unit === 'kg' || unit === 'l') return 0.01;
  return 0.5;
};

const formatQuantityForUnit = (val, unit) => {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return getMinForUnit(unit);
  if (unit === 'kg' || unit === 'l') return Number(num.toFixed(3));
  if (unit === 'g' || unit === 'ml') return Number(num.toFixed(1));
  return Number(num.toFixed(2));
};

const convertQuantityBetweenUnits = (ing, currentQty, fromUnit, toUnit) => {
  const num = Number(currentQty);
  if (!Number.isFinite(num) || num <= 0 || fromUnit === toUnit) {
    return formatQuantityForUnit(num, toUnit);
  }
  const grams = num * getUnitGramsFactor(ing, fromUnit);
  const targetFactor = getUnitGramsFactor(ing, toUnit);
  const rawConverted = grams / targetFactor;

  if (toUnit === 'kg' || toUnit === 'l') {
    return Math.max(0.01, Number(rawConverted.toFixed(3)));
  }
  if (toUnit === 'g' || toUnit === 'ml') {
    return Math.max(1, Math.round(rawConverted));
  }
  if (toUnit === 'cda') {
    return Math.max(0.5, Number(rawConverted.toFixed(1)));
  }
  return Math.max(0.25, Number(rawConverted.toFixed(2)));
};

function CustomUnitSelect({ value, onChange, fullWidth = false, options = ALL_UNIT_OPTIONS }) {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 155, opensUp: false });

  const toggleOpen = () => {
    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const opensUp = spaceBelow < 180;
      const dropdownWidth = fullWidth ? rect.width : 155;

      setCoords({
        top: opensUp ? rect.top - 6 : rect.bottom + 6,
        left: fullWidth ? rect.left : Math.max(10, rect.right - dropdownWidth),
        width: dropdownWidth,
        opensUp
      });
    }
    setIsOpen(!isOpen);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleScroll = () => setIsOpen(false);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [isOpen]);

  const activeOptions = options && options.length > 0 ? options : ALL_UNIT_OPTIONS;
  const selectedOption = activeOptions.find(o => o.val === value) || activeOptions[0];

  return (
    <div className={`relative ${fullWidth ? 'w-full flex-1' : 'shrink-0'}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        aria-label="Seleccionar unidad de medida"
        aria-expanded={isOpen}
        className={`flex items-center justify-between gap-2 bg-surface-input border border-border-subtle text-sm font-bold text-text-main rounded-2xl outline-none cursor-pointer hover:bg-surface-muted hover:border-border-strong focus-visible:border-brand-primary transition-colors duration-150 active:scale-[0.98] shadow-sm select-none ${
          fullWidth ? 'w-full px-4 py-3' : 'px-4 py-2.5'
        }`}
      >
        <span className="truncate pr-1">{selectedOption.label}</span>
        <div
          className={`w-5 h-5 rounded-lg bg-surface-muted flex items-center justify-center text-text-muted shrink-0 transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-180' : 'rotate-0'
          }`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {isOpen && typeof document !== 'undefined' && createPortal(
        <>
          <div
            className="fixed inset-0 z-[99998]"
            onClick={() => setIsOpen(false)}
          />
          <div
            style={{
              position: 'fixed',
              top: coords.opensUp ? 'auto' : `${coords.top}px`,
              bottom: coords.opensUp ? `${window.innerHeight - coords.top}px` : 'auto',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              zIndex: 99999
            }}
            className="bg-surface-elevated border border-border-subtle rounded-2xl shadow-[0_14px_34px_rgba(32,27,24,0.16)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.55)] py-2 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {activeOptions.map(u => (
              <button
                key={u.val}
                type="button"
                onClick={() => {
                  onChange(u.val);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-4 py-2.5 text-sm font-bold transition-colors active:scale-[0.98] cursor-pointer ${
                  value === u.val
                    ? 'bg-brand-primary/12 text-brand-primary'
                    : 'text-text-main hover:bg-surface-muted'
                }`}
              >
                {u.label}
              </button>
            ))}
          </div>
        </>,
        document.body
      )}
    </div>
  );
}

// Pill component for macros display
function MacroPill({ label, value, unit, color, pct }) {
  return (
    <div
      className={`flex flex-col items-center justify-center p-4 rounded-2xl border ${color} gap-1 min-w-[110px] flex-1 transition-colors duration-150`}
    >
      <span className="text-2xl font-black tabular-nums tracking-tight">
        {value.toFixed(1)}
        <span className="text-sm font-semibold ml-0.5">{unit}</span>
      </span>
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
          {label}
        </span>
        {typeof pct === 'number' && value > 0 && (
          <span className="text-[11px] font-bold tabular-nums opacity-80">
            · {Math.round(pct)}%
          </span>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Autocomplete for ingredients
// ─────────────────────────────────────────────────────────────────────────────
function IngredientSearch({ onAdd, allIngredients, loadingIngredients }) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [selectedIngredient, setSelectedIngredient] = useState(null);
  const [cantidad, setCantidad] = useState("100");
  const [unidad, setUnidad] = useState("g");
  const [isOpenUnidad, setIsOpenUnidad] = useState(false);
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  const suggestions = useMemo(() => {
    const q = normalize(query.trim());
    if (!q || q.length < 2 || selectedIngredient) return [];
    return allIngredients
      .filter((ing) => normalize(ing.nombre).includes(q))
      .slice(0, 8);
  }, [query, allIngredients, selectedIngredient]);

  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSelect = (ing) => {
    setSelectedIngredient(ing);
    setQuery(ing.nombre);
    setIsOpen(false);
    setActiveIdx(-1);

    const allowed = getAvailableUnitsForIngredient(ing);
    let defaultUnit = 'g';
    let defaultQty = '100';

    if (allowed.some(u => u.val === 'unidad')) {
      defaultUnit = 'unidad';
      defaultQty = '1';
    } else if (allowed.some(u => u.val === 'ml')) {
      defaultUnit = 'ml';
      defaultQty = '200';
    } else if (allowed.some(u => u.val === 'cda') && !allowed.some(u => u.val === 'kg')) {
      defaultUnit = 'cda';
      defaultQty = '1';
    } else {
      defaultUnit = allowed[0]?.val || 'g';
      defaultQty = defaultUnit === 'kg' ? '0.5' : defaultUnit === 'cda' ? '1' : '100';
    }

    setUnidad(defaultUnit);
    setCantidad(defaultQty);
  };

  const handleAdd = () => {
    if (!selectedIngredient || !cantidad || Number(cantidad) <= 0) return;
    onAdd(selectedIngredient, Number(cantidad), unidad);
    setSelectedIngredient(null);
    setQuery("");
    setCantidad("");
    setUnidad("g");
  };

  const handleKeyDown = (e) => {
    if (!isOpen || !suggestions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((p) => Math.min(p + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((p) => Math.max(p - 1, -1));
    } else if (e.key === "Enter" && activeIdx >= 0) {
      e.preventDefault();
      handleSelect(suggestions[activeIdx]);
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setActiveIdx(-1);
    }
  };

  const highlight = (text, query) => {
    const normText = normalize(text);
    const normQ = normalize(query.trim());
    const idx = normText.indexOf(normQ);
    if (idx === -1 || !normQ) return text;
    return (
      <>
        {text.slice(0, idx)}
        <span className="text-brand-primary font-bold">
          {text.slice(idx, idx + normQ.length)}
        </span>
        {text.slice(idx + normQ.length)}
      </>
    );
  };

  const handleUnitChange = (newUnit) => {
    const num = Number(cantidad);
    if (selectedIngredient && Number.isFinite(num) && num > 0) {
      const converted = convertQuantityBetweenUnits(selectedIngredient, num, unidad, newUnit);
      setCantidad(String(converted));
    }
    setUnidad(newUnit);
  };

  const handleAdjustCantidad = (direction) => {
    const step = getStepForUnit(unidad);
    const min = getMinForUnit(unidad);
    setCantidad((prev) => {
      const current = Number(prev) || 0;
      const next = Math.max(min, current + direction * step);
      return String(formatQuantityForUnit(next, unidad));
    });
  };

  const showDrop = isOpen && suggestions.length > 0 && !selectedIngredient;

  return (
    <div ref={containerRef} className="relative w-full flex flex-col gap-4">
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
          <svg
            className="w-5 h-5 text-text-subtle"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1110.5 3a7.5 7.5 0 016.15 13.65z"
            />
          </svg>
        </div>
        <input
          ref={inputRef}
          id="macro-ingredient-search"
          type="text"
          aria-label="Buscar ingrediente por nombre"
          autoComplete="off"
          placeholder={
            loadingIngredients
              ? "Cargando ingredientes..."
              : "Buscar ingrediente (ej: pollo, arroz, tomate...)"
          }
          disabled={loadingIngredients}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setSelectedIngredient(null);
            setActiveIdx(-1);
          }}
          onFocus={() => suggestions.length > 0 && setIsOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full pl-12 pr-4 py-4 bg-surface-input border-2 border-border-subtle rounded-2xl outline-none focus:border-brand-primary text-text-main placeholder:text-text-subtle transition-colors duration-150 font-medium text-base disabled:opacity-50 disabled:cursor-wait shadow-sm"
        />

        {showDrop && (
          <div className="absolute top-[calc(100%+8px)] left-0 right-0 z-50 bg-surface-elevated border border-border-subtle rounded-2xl shadow-[0_14px_34px_rgba(32,27,24,0.16)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.55)] overflow-hidden">
            <ul className="py-1 max-h-64 overflow-y-auto">
              {suggestions.map((ing, i) => {
                const name = ing.nombre;
                return (
                  <li
                    key={ing.id || name}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(ing);
                    }}
                    onMouseEnter={() => setActiveIdx(i)}
                    className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors text-sm ${i === activeIdx
                      ? "bg-brand-primary/12 text-brand-primary"
                      : "hover:bg-surface-muted"
                      }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-text-main truncate">
                        {highlight(name, query)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {selectedIngredient && (
        <div className="flex gap-2.5 animate-fade-in">
          <div className="flex items-center bg-surface-input border border-border-subtle rounded-2xl p-1 shadow-sm shrink-0">
            <button
              type="button"
              onClick={() => handleAdjustCantidad(-1)}
              className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-surface-muted text-text-main font-bold transition-transform duration-150 active:scale-95 cursor-pointer"
              aria-label="Disminuir cantidad"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M20 12H4" />
              </svg>
            </button>

            <input
              type="number"
              min={unidad === 'kg' || unidad === 'l' ? '0.01' : '0.1'}
              step={getStepForUnit(unidad)}
              placeholder="Cant."
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              aria-label="Cantidad de ingrediente"
              className="w-16 text-center text-sm font-bold tabular-nums bg-transparent border-none outline-none text-text-main placeholder:text-text-subtle [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />

            <button
              type="button"
              onClick={() => handleAdjustCantidad(1)}
              className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-surface-muted text-text-main font-bold transition-transform duration-150 active:scale-95 cursor-pointer"
              aria-label="Aumentar cantidad"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
            </button>
          </div>
          <CustomUnitSelect
            value={unidad}
            onChange={handleUnitChange}
            fullWidth={true}
            options={getAvailableUnitsForIngredient(selectedIngredient)}
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!cantidad}
            className="bg-brand-primary text-white dark:text-[#171310] px-5 rounded-2xl hover:bg-brand-hover disabled:opacity-50 transition-transform duration-150 active:scale-[0.97] shadow-md flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Agregar ingrediente al plato"
          >
            <svg className="w-6 h-6 font-bold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Single ingredient row in the list
// ─────────────────────────────────────────────────────────────────────────────
const getItemGrams = (item) => {
  const cant = Number(item.cantidad) || 0;
  if (item.unidad === 'kg') return cant * 1000;
  if (item.unidad === 'l') return cant * 1000;
  if (item.unidad === 'ml') return cant * 1;
  if (item.unidad === 'unidad') return cant * (Number(item.peso_por_unidad_gramos) || 100);
  if (item.unidad === 'taza') {
    return cant * (Number(item.peso_por_taza_gramos) || (item.tipo_medida === 'volumen' ? 240 : 200));
  }
  if (item.unidad === 'cda') {
    return cant * (Number(item.peso_por_cucharada_gramos) || 15);
  }
  return cant; // 'g'
};

function IngredientRow({ item, porciones = 1, onUpdateQuantity, onUpdateUnit, onRemove }) {
  const name = item.nombre;
  const gramsPerPortion = getItemGrams(item);
  const factorPerPortion = gramsPerPortion / 100;
  const scaledCantidad = formatQuantityForUnit((Number(item.cantidad) || 0) * porciones, item.unidad);
  const currentStep = getStepForUnit(item.unidad);
  const minVal = getMinForUnit(item.unidad);

  const handleAdjust = (direction) => {
    const nextScaled = Math.max(minVal, scaledCantidad + direction * currentStep);
    const nextBase = nextScaled / porciones;
    onUpdateQuantity(item._uid, Number(nextBase.toFixed(4)));
  };

  const handleDirectInput = (rawVal) => {
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onUpdateQuantity(item._uid, Number((parsed / porciones).toFixed(4)));
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-surface-elevated/70 dark:bg-surface-input/80 rounded-2xl border border-border-subtle hover:border-border-strong group transition-colors duration-150">
      {/* Name */}
      <div className="flex-1 min-w-0">
        <p className="font-bold text-text-main text-base truncate">
          {name}
        </p>
        <div className="flex flex-wrap gap-x-2 text-xs text-text-muted mt-1 font-medium tabular-nums">
          <span className="font-bold text-brand-primary">{(item.calorias_por_100g * factorPerPortion).toFixed(0)} kcal</span>
          <span className="opacity-40">•</span>
          <span>P: {(item.proteinas_por_100g * factorPerPortion).toFixed(1)}g</span>
          <span className="opacity-40">•</span>
          <span>C: {(item.carbohidratos_por_100g * factorPerPortion).toFixed(1)}g</span>
          <span className="opacity-40">•</span>
          <span>G: {(item.grasas_por_100g * factorPerPortion).toFixed(1)}g</span>
          <span className="opacity-40">•</span>
          <span>({Math.round(gramsPerPortion)}{item.tipo_medida === 'volumen' ? 'ml' : 'g'} / porción)</span>
        </div>
        {porciones > 1 && (
          <p className="text-[11px] font-bold text-brand-primary mt-1 tabular-nums">
            Total para {porciones} porciones: {formatScaledIngredient(scaledCantidad, item.unidad, '')}
          </p>
        )}
      </div>

      {/* Controller: Quantity and Unit Selection */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Quantity Controller Box */}
        <div className="flex items-center bg-surface-card border border-border-subtle rounded-2xl p-1 shadow-sm">
          <button
            type="button"
            onClick={() => handleAdjust(-1)}
            className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-surface-muted text-text-main font-bold transition-transform duration-150 active:scale-95 cursor-pointer"
            aria-label={`Disminuir cantidad de ${name}`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M20 12H4" />
            </svg>
          </button>

          <input
            type="number"
            min={item.unidad === 'kg' || item.unidad === 'l' ? 0.01 : 0.1}
            step={currentStep}
            value={scaledCantidad}
            onChange={(e) => handleDirectInput(e.target.value)}
            aria-label={`Cantidad de ${name}`}
            className="w-16 text-center text-sm font-bold tabular-nums bg-transparent border-none outline-none text-text-main [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />

          <button
            type="button"
            onClick={() => handleAdjust(1)}
            className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-surface-muted text-text-main font-bold transition-transform duration-150 active:scale-95 cursor-pointer"
            aria-label={`Aumentar cantidad de ${name}`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
          </button>
        </div>

        {/* Custom Styled Unit Select Portal */}
        <CustomUnitSelect
          value={item.unidad}
          onChange={(newVal) => onUpdateUnit(item._uid, newVal)}
          fullWidth={false}
          options={getAvailableUnitsForIngredient(item)}
        />

        <button
          type="button"
          onClick={() => onRemove(item._uid)}
          aria-label={`Eliminar ${name} del plato`}
          className="w-8 h-8 flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors active:scale-95 cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
    </div>
  );
}

let _uid = 0;
const nextUid = () => ++_uid;

const CALC_ING_CACHE_KEY = "chilebite_calc_ingredients_v1";
const CALC_ING_TTL_MS = 10 * 60 * 1000;

function readCachedCalcIngredients() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CALC_ING_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.items) || Date.now() - (parsed?.ts || 0) > CALC_ING_TTL_MS) {
      return null;
    }
    return parsed.items;
  } catch {
    return null;
  }
}

const CALC_PLATE_COOKIE = "chilebite_calc_plate";
const CALC_STEPS_STORAGE_KEY = "chilebite_calc_steps_v1";

function readPlateCookie() {
  if (typeof document === "undefined") return null;
  try {
    const entry = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${CALC_PLATE_COOKIE}=`));
    if (!entry) return null;
    const rawVal = entry.slice(CALC_PLATE_COOKIE.length + 1);
    const parsed = JSON.parse(decodeURIComponent(rawVal));
    if (!parsed || typeof parsed !== "object") return null;

    let steps = [];
    let completed = {};
    try {
      const rawSteps = window.sessionStorage.getItem(CALC_STEPS_STORAGE_KEY);
      if (rawSteps) {
        const parsedSteps = JSON.parse(rawSteps);
        if (Array.isArray(parsedSteps?.steps)) steps = parsedSteps.steps;
        if (parsedSteps?.completed && typeof parsedSteps.completed === "object") {
          completed = parsedSteps.completed;
        }
      }
    } catch {
      // ignorar errores de sessionStorage
    }

    return {
      porciones: Math.min(20, Math.max(1, Number(parsed.p) || 1)),
      recipeName: typeof parsed.r === "string" && parsed.r.trim() ? parsed.r : null,
      items: Array.isArray(parsed.i) ? parsed.i : [],
      steps,
      completed,
    };
  } catch {
    return null;
  }
}

function writePlateCookie({ items, porciones, recipeName, recipeSteps, completedSteps }) {
  if (typeof document === "undefined") return;
  try {
    if (!getEffectiveConsent().functional) {
      deleteCookie(COOKIE_NAMES.CALC_PLATE);
      try {
        window.sessionStorage.removeItem(CALC_STEPS_STORAGE_KEY);
      } catch {}
      return;
    }

    const hasContent =
      (Array.isArray(items) && items.length > 0) ||
      Boolean(recipeName) ||
      (Array.isArray(recipeSteps) && recipeSteps.length > 0) ||
      porciones > 1;

    if (!hasContent) {
      document.cookie = `${CALC_PLATE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
      try {
        window.sessionStorage.removeItem(CALC_STEPS_STORAGE_KEY);
      } catch {
        // ignorar
      }
      return;
    }

    const compactPayload = {
      p: Math.min(20, Math.max(1, Number(porciones) || 1)),
      r: recipeName ? String(recipeName).slice(0, 80) : null,
      i: (items || [])
        .filter((it) => it && it.id != null)
        .slice(0, 40)
        .map((it) => [it.id, Number(it.cantidad) || 1, String(it.unidad || "g")]),
    };

    const encoded = encodeURIComponent(JSON.stringify(compactPayload));
    if (encoded.length < 3600) {
      document.cookie = `${CALC_PLATE_COOKIE}=${encoded}; Path=/; Max-Age=604800; SameSite=Lax`;
    }

    try {
      if (Array.isArray(recipeSteps) && recipeSteps.length > 0) {
        window.sessionStorage.setItem(
          CALC_STEPS_STORAGE_KEY,
          JSON.stringify({ steps: recipeSteps, completed: completedSteps || {} })
        );
      } else {
        window.sessionStorage.removeItem(CALC_STEPS_STORAGE_KEY);
      }
    } catch {
      // ignorar
    }
  } catch {
    // ignorar errores en entornos restringidos
  }
}

function MacroCalculatorInner() {
  const { session } = useAuth();
  const [allIngredients, setAllIngredients] = useState([]);
  const [loadingIngredients, setLoadingIngredients] = useState(true);
  const [selectedItems, setSelectedItems] = useState([]);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [isDirectCheckoutOpen, setIsDirectCheckoutOpen] = useState(false);
  const [recipeName, setRecipeName] = useState(null);
  const [recipeSteps, setRecipeSteps] = useState([]);
  const [completedSteps, setCompletedSteps] = useState({});
  const [porciones, setPorciones] = useState(1);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const hydratedFromCookieRef = useRef(false);

  // Abrir sala de ventas si el usuario regresa desde Webpay o login con ?checkout=ai_pro
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("checkout") === "ai_pro") {
        setIsDirectCheckoutOpen(true);
        params.delete("checkout");
        const nextUrl = params.toString()
          ? `${window.location.pathname}?${params.toString()}`
          : window.location.pathname;
        window.history.replaceState({}, document.title, nextUrl);
      }
    } catch {
      // ignorar
    }
  }, []);

  // Consultar estado de suscripción de Chef IA para ocultar AdSense a suscriptores activos
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!session?.access_token) {
      window.__chilebiteAiSubActive = false;
      window.dispatchEvent(new CustomEvent("chilebite:ai-sub-status", { detail: { active: false } }));
      return;
    }

    fetch("/api/payments/status", {
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const active = Boolean(data?.ai_pro?.active);
        window.__chilebiteAiSubActive = active;
        window.dispatchEvent(new CustomEvent("chilebite:ai-sub-status", { detail: { active } }));
      })
      .catch(() => {});
  }, [session?.access_token]);

  // Rehidratar plato guardado desde la cookie funcional cuando el catálogo esté listo
  useEffect(() => {
    if (hydratedFromCookieRef.current || allIngredients.length === 0) return;
    hydratedFromCookieRef.current = true;

    const saved = readPlateCookie();
    if (!saved) return;

    const byId = new Map(allIngredients.map((ing) => [String(ing.id), ing]));
    const restoredItems = [];
    for (const tuple of saved.items) {
      if (!Array.isArray(tuple) || tuple.length < 2) continue;
      const [id, cantidad, unidad] = tuple;
      const found = byId.get(String(id));
      if (found) {
        restoredItems.push({
          cantidad: Math.max(0.1, Number(cantidad) || 1),
          unidad: unidad || "g",
          ...found,
          _uid: nextUid(),
        });
      }
    }

    if (restoredItems.length > 0) setSelectedItems(restoredItems);
    if (saved.porciones > 1) setPorciones(saved.porciones);
    if (saved.recipeName) setRecipeName(saved.recipeName);
    if (saved.steps.length > 0) setRecipeSteps(saved.steps);
    if (saved.completed && Object.keys(saved.completed).length > 0) {
      setCompletedSteps(saved.completed);
    }
  }, [allIngredients]);

  // Sincronizar cambios del plato en la cookie funcional y escuchar cambios de consentimiento
  useEffect(() => {
    if (!hydratedFromCookieRef.current) return;
    const syncPlate = () => {
      writePlateCookie({
        items: selectedItems,
        porciones,
        recipeName,
        recipeSteps,
        completedSteps,
      });
    };
    syncPlate();
    window.addEventListener("chilebite:consent-updated", syncPlate);
    return () => window.removeEventListener("chilebite:consent-updated", syncPlate);
  }, [selectedItems, porciones, recipeName, recipeSteps, completedSteps]);

  const trackCalcAction = (action) => {
    trackAnalyticsEvent({
      eventType: 'calculator_interaction',
      dedupeKey: 'calc_interaction',
      metadata: { action },
      token: session?.access_token,
    });
  };

  // Load ingredient catalogue from Supabase (usando caché breve si ya está en sesión, hidratación SSR segura)
  useEffect(() => {
    const cached = readCachedCalcIngredients();
    if (cached) {
      setAllIngredients(cached);
      setLoadingIngredients(false);
      return;
    }
    setLoadingIngredients(true);
    supabase
      .from('core_ingrediente')
      .select('id, nombre, categoria, tipo_medida, calorias_por_100g, proteinas_por_100g, carbohidratos_por_100g, grasas_por_100g, fibra_por_100g, peso_por_unidad_gramos, peso_por_taza_gramos, peso_por_cucharada_gramos')
      .order('nombre')
      .limit(1000)
      .then(({ data, error }) => {
        if (!error && data) {
          setAllIngredients(data);
          try {
            window.sessionStorage.setItem(
              CALC_ING_CACHE_KEY,
              JSON.stringify({ ts: Date.now(), items: data })
            );
          } catch {
            // ignorar límite de cuota
          }
        }
      })
      .catch(console.error)
      .finally(() => setLoadingIngredients(false));
  }, []);

  const handleAdd = (ing, cantidad = 100, unidad = 'g') => {
    setSelectedItems((prev) => [
      ...prev,
      { cantidad, unidad, ...ing, _uid: nextUid() },
    ]);
    trackCalcAction('add_ingredient');
  };

  const handleUpdateQuantity = (uid, cantidad) => {
    setSelectedItems((prev) =>
      prev.map((i) => (i._uid === uid ? { ...i, cantidad } : i))
    );
    trackCalcAction('update_quantity');
  };

  const handleUpdateUnit = (uid, newUnidad) => {
    setSelectedItems((prev) =>
      prev.map((i) => {
        if (i._uid !== uid) return i;
        const converted = convertQuantityBetweenUnits(i, Number(i.cantidad) || 0, i.unidad, newUnidad);
        return { ...i, unidad: newUnidad, cantidad: converted };
      })
    );
    trackCalcAction('update_unit');
  };

  const handleRemove = (uid) => {
    setSelectedItems((prev) => prev.filter((i) => i._uid !== uid));
  };

  const handleClear = () => {
    setSelectedItems([]);
    setRecipeName(null);
    setRecipeSteps([]);
    setCompletedSteps({});
    setPorciones(1);
    writePlateCookie({
      items: [],
      porciones: 1,
      recipeName: null,
      recipeSteps: [],
      completedSteps: {},
    });
  };

  const handlePortionChange = (delta) => {
    setPorciones((prev) => Math.min(20, Math.max(1, prev + delta)));
    trackCalcAction('change_portions');
  };

  // Totals Summation (siempre representan los macros de 1 porción individual)
  const totals = useMemo(() => {
    return selectedItems.reduce(
      (acc, item) => {
        const grams = getItemGrams(item);
        const f = grams / 100;
        return {
          calorias: acc.calorias + (Number(item.calorias_por_100g) || 0) * f,
          proteinas: acc.proteinas + (Number(item.proteinas_por_100g) || 0) * f,
          carbohidratos: acc.carbohidratos + (Number(item.carbohidratos_por_100g) || 0) * f,
          grasas: acc.grasas + (Number(item.grasas_por_100g) || 0) * f,
          fibra: acc.fibra + (Number(item.fibra_por_100g) || 0) * f,
        };
      },
      { calorias: 0, proteinas: 0, carbohidratos: 0, grasas: 0, fibra: 0 }
    );
  }, [selectedItems]);

  const handleCopySummary = () => {
    if (selectedItems.length === 0) return;
    const header = recipeName ? `Resumen Nutricional — ${recipeName}` : "Resumen Nutricional — ChileBite";
    const macroLine = `Nutrición (1 porción): ${Math.round(totals.calorias)} kcal | P: ${totals.proteinas.toFixed(1)}g | C: ${totals.carbohidratos.toFixed(1)}g | G: ${totals.grasas.toFixed(1)}g | Fibra: ${totals.fibra.toFixed(1)}g`;
    const listTitle = porciones > 1 ? `Ingredientes (para ${porciones} porciones):` : "Ingredientes (1 porción):";
    const listLines = selectedItems
      .map((item) => `- ${formatScaledIngredient((Number(item.cantidad) || 0) * porciones, item.unidad, item.nombre)}`)
      .join("\n");
    const fullText = `${header}\n${macroLine}\n\n${listTitle}\n${listLines}`;

    navigator.clipboard?.writeText(fullText).then(() => {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    }).catch(() => {});
  };

  // Macros % for donut chart (using energy contribution)
  const kcalFromP = totals.proteinas * 4;
  const kcalFromC = totals.carbohidratos * 4;
  const kcalFromF = totals.grasas * 9;
  const kcalFromFib = totals.fibra * 2; // Fiber approx 2kcal/g
  const totalKcalMacros = kcalFromP + kcalFromC + kcalFromF + kcalFromFib || 1;
  const pctP = (kcalFromP / totalKcalMacros) * 100;
  const pctC = (kcalFromC / totalKcalMacros) * 100;
  const pctF = (kcalFromF / totalKcalMacros) * 100;
  const pctFib = (kcalFromFib / totalKcalMacros) * 100;

  const CIRCUMFERENCE = 2 * Math.PI * 45;

  return (
    <section id="calculadora-section" className="relative w-full">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-2">
        {/* Header */}
      <div className="mb-10 text-center">
        <h1 className="text-4xl md:text-5xl font-black text-text-main tracking-tight mb-3 text-balance">
          Calculadora de <span className="text-brand-primary">Macronutrientes</span>
        </h1>
        <p className="text-text-muted max-w-[60ch] mx-auto leading-relaxed text-sm sm:text-base">
          Añade ingredientes y calcula en tiempo real la nutrición de tu plato.
          Datos basados en nuestro dataset normalizado.
        </p>
      </div>

      {/* ROW 1: Search (1) + Total Energy */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 sm:gap-8 items-stretch mb-6 sm:mb-8">
        {/* Search */}
        <div className="lg:col-span-3 bg-surface-card rounded-3xl shadow-[0_8px_28px_rgba(32,27,24,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] border border-border-subtle p-6 flex flex-col justify-center">
          <h2 className="text-base font-bold text-text-main mb-4 flex items-center gap-2.5">
            <span className="w-6 h-6 bg-brand-primary rounded-lg flex items-center justify-center text-white dark:text-[#171310] text-xs font-black">1</span>
            Busca y añade
          </h2>
          <IngredientSearch
            onAdd={handleAdd}
            allIngredients={allIngredients}
            loadingIngredients={loadingIngredients}
          />
        </div>

        {/* Calorías (Energía por 1 Porción) */}
        <div className="lg:col-span-2 bg-linear-to-br from-[#8c4f20] via-[#7a461b] to-[#593110] dark:from-[#3a271c] dark:via-[#2c1e16] dark:to-[#1f1510] text-[#faede1] border border-[#9e5d2b]/30 dark:border-[#f0a262]/25 rounded-3xl p-6 shadow-[0_14px_34px_rgba(122,70,27,0.22)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.45)] flex flex-col justify-center text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#f5ece8]/80 dark:text-[#d8c7b8] mb-2">
            Energía por Porción
          </p>
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-6xl md:text-7xl font-black text-white dark:text-[#f0a262] tabular-nums tracking-tighter">
              {Math.round(totals.calorias)}
            </span>
            <span className="text-xl font-bold text-[#f5ece8]/75 dark:text-[#d8c7b8]">kcal</span>
          </div>
          <p className="text-[11px] font-semibold text-[#f5ece8]/75 dark:text-[#d8c7b8] mt-2">
            Valores calculados para 1 porción
          </p>
        </div>
      </div>

      {/* Control de Porciones (Estilo Detalle de Receta) + Copiar Resumen */}
      <div className="mb-6 sm:mb-8 bg-surface-card rounded-3xl shadow-[0_8px_28px_rgba(32,27,24,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] border border-border-subtle px-5 sm:px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-subtle rounded-2xl border border-border-subtle shrink-0">
            <Users className="w-5 h-5 text-brand-primary" />
          </div>
          <div>
            <h2 className="font-bold text-base sm:text-lg text-text-main leading-tight">
              Calculadora de Porciones
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Escala las cantidades de tus ingredientes manteniendo la nutrición de 1 porción
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <div className="flex items-center gap-4 bg-surface-elevated p-1.5 rounded-full border border-border-subtle shadow-sm">
            <button
              type="button"
              onClick={() => handlePortionChange(-1)}
              disabled={porciones <= 1}
              aria-label="Restar porción"
              className="p-2.5 rounded-full bg-surface-muted hover:bg-brand-primary text-text-muted hover:text-white dark:hover:text-[#171310] disabled:opacity-40 disabled:pointer-events-none transition-all duration-200 focus:ring-4 focus:ring-brand-primary/20 focus:outline-none shadow-sm border border-border-subtle active:scale-95 cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="flex flex-col items-center justify-center min-w-[3.5rem] px-1">
              <span className="font-extrabold text-2xl text-brand-primary leading-none tabular-nums">
                {porciones}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted mt-0.5">
                {porciones === 1 ? 'porción' : 'porciones'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handlePortionChange(1)}
              disabled={porciones >= 20}
              aria-label="Sumar porción"
              className="p-2.5 rounded-full bg-surface-muted hover:bg-brand-primary text-text-muted hover:text-white dark:hover:text-[#171310] disabled:opacity-40 disabled:pointer-events-none transition-all duration-200 focus:ring-4 focus:ring-brand-primary/20 focus:outline-none shadow-sm border border-border-subtle active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {selectedItems.length > 0 && (
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-surface-elevated hover:bg-surface-muted border border-border-subtle text-xs font-bold text-text-main transition-colors active:scale-[0.97] cursor-pointer shadow-sm"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span>¡Resumen copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-brand-primary" />
                  <span>Copiar resumen</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ROW 2: Ingredients (2) + Nutritional Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 sm:gap-8 items-stretch">
        {/* List (Ingredientes en el plato) */}
        <div className="lg:col-span-3 bg-surface-card rounded-3xl shadow-[0_8px_28px_rgba(32,27,24,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] border border-border-subtle p-6 flex flex-col justify-between h-full min-h-[320px]">
          <div className="flex flex-col gap-3 h-full">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-text-main flex flex-col gap-1">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 bg-brand-primary rounded-lg flex items-center justify-center text-white dark:text-[#171310] text-xs font-black">2</span>
                  Ingredientes en el plato
                  {selectedItems.length > 0 && (
                    <span className="bg-brand-primary/15 text-brand-primary text-xs font-bold px-2.5 py-0.5 rounded-full tabular-nums">
                      {selectedItems.length}
                    </span>
                  )}
                </div>
                {recipeName && (
                  <span className="text-xs text-brand-primary font-black uppercase tracking-wider mt-1 block">
                    Receta: {recipeName}
                  </span>
                )}
              </h2>
              {selectedItems.length > 0 && (
                <button
                  onClick={handleClear}
                  className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold rounded-xl hover:bg-red-500/20 transition-colors active:scale-[0.97] cursor-pointer shrink-0"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Limpiar plato
                </button>
              )}
            </div>

            {selectedItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 px-4 text-center">
                <div className="w-12 h-12 rounded-2xl bg-surface-muted border border-border-subtle flex items-center justify-center text-brand-primary mb-3">
                  <Utensils className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-text-main">Tu plato está listo para armarse</p>
                <p className="text-xs text-text-muted mt-1 max-w-[36ch] leading-relaxed">
                  Busca un ingrediente arriba o pídele una receta al Chef IA.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 mt-4 max-h-[380px] min-h-[220px] overflow-y-auto pr-1 pb-4">
                {selectedItems.map((item) => (
                  <IngredientRow
                    key={item._uid}
                    item={item}
                    porciones={porciones}
                    onUpdateQuantity={handleUpdateQuantity}
                    onUpdateUnit={handleUpdateUnit}
                    onRemove={handleRemove}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Breakdown (Distribución Nutricional) */}
        <div className="lg:col-span-2 bg-surface-card rounded-3xl shadow-[0_8px_28px_rgba(32,27,24,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] border border-border-subtle p-6 flex flex-col justify-between h-full min-h-[320px]">
          <div className="text-center mb-4">
            <h2 className="text-base font-bold text-text-main px-1">Distribución Nutricional</h2>
            <p className="text-[11px] font-semibold text-text-muted mt-0.5">Valores por 1 porción</p>
          </div>

          <div className="flex justify-center mb-6 relative">
            <svg width="150" height="150" className="-rotate-90" aria-hidden="true">
              <circle cx="75" cy="75" r="42" fill="none" stroke="var(--border-subtle)" strokeWidth="16" />
              {selectedItems.length > 0 && (
                <>
                  {/* Carbs */}
                  <circle
                    cx="75" cy="75" r="42" fill="none"
                    stroke="#3b82f6" strokeWidth="16"
                    strokeDasharray={`${(pctC / 100) * (2 * Math.PI * 42)} ${2 * Math.PI * 42}`}
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                  {/* Protein */}
                  <circle
                    cx="75" cy="75" r="42" fill="none"
                    stroke="#10b981" strokeWidth="16"
                    strokeDasharray={`${(pctP / 100) * (2 * Math.PI * 42)} ${2 * Math.PI * 42}`}
                    strokeDashoffset={-((pctC / 100) * (2 * Math.PI * 42))}
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                  {/* Fat */}
                  <circle
                    cx="75" cy="75" r="42" fill="none"
                    stroke="#f59e0b" strokeWidth="16"
                    strokeDasharray={`${(pctF / 100) * (2 * Math.PI * 42)} ${2 * Math.PI * 42}`}
                    strokeDashoffset={-(((pctC + pctP) / 100) * (2 * Math.PI * 42))}
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                  {/* Fiber */}
                  <circle
                    cx="75" cy="75" r="42" fill="none"
                    stroke="#8b5cf6" strokeWidth="16"
                    strokeDasharray={`${(pctFib / 100) * (2 * Math.PI * 42)} ${2 * Math.PI * 42}`}
                    strokeDashoffset={-(((pctC + pctP + pctF) / 100) * (2 * Math.PI * 42))}
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                </>
              )}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
              <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider">
                Kcal
              </span>
              <span className="text-xl font-black text-text-main tabular-nums">
                {Math.round(totals.calorias)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <MacroPill label="Proteínas" value={totals.proteinas} unit="g" pct={pctP} color="border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-700 dark:text-emerald-300" />
            <MacroPill label="Carbos" value={totals.carbohidratos} unit="g" pct={pctC} color="border-blue-500/25 bg-blue-500/[0.08] text-blue-700 dark:text-blue-300" />
            <MacroPill label="Grasas" value={totals.grasas} unit="g" pct={pctF} color="border-amber-500/25 bg-amber-500/[0.08] text-amber-700 dark:text-amber-300" />
            <MacroPill label="Fibra" value={totals.fibra} unit="g" pct={pctFib} color="border-violet-500/25 bg-violet-500/[0.08] text-violet-700 dark:text-violet-300" />
          </div>

          {selectedItems.length > 0 && (
            <div className="mt-4 flex justify-center flex-wrap gap-4 border-t border-border-subtle pt-4">
              {[
                { color: "bg-blue-500", label: "Carbos" },
                { color: "bg-emerald-500", label: "Proteínas" },
                { color: "bg-amber-500", label: "Grasas" },
                { color: "bg-violet-500", label: "Fibra" },
              ].map((l) => (
                <span key={l.label} className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-text-muted">
                  <span className={`w-2 h-2 rounded-full ${l.color}`} />
                  {l.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Preparation Steps Section (Below Ingredients & Macros) */}
      {recipeSteps && recipeSteps.length > 0 && (
        <div className="mt-8 bg-surface-card rounded-3xl shadow-[0_8px_28px_rgba(32,27,24,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)] border border-border-subtle p-6 flex flex-col gap-3 animate-fade-in">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-text-main flex flex-col gap-1">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 bg-brand-primary rounded-lg flex items-center justify-center text-white dark:text-[#171310] text-xs font-black">
                  3
                </span>
                Pasos de preparación
              </div>
              {recipeName && (
                <span className="text-xs text-brand-primary font-black uppercase tracking-wider mt-1 block">
                  Receta: {recipeName}
                </span>
              )}
            </h2>
            <span className="text-xs font-semibold text-text-muted bg-surface-muted border border-border-subtle px-3 py-1.5 rounded-full tabular-nums shrink-0">
              {Object.keys(completedSteps).filter(k => completedSteps[k]).length} / {recipeSteps.length} completados
            </span>
          </div>

          {/* Scrollable list container with max height limit */}
          <div className="max-h-[350px] overflow-y-auto pr-1 flex flex-col gap-3 mt-2">
            {recipeSteps.map((paso, idx) => {
              const isDone = !!completedSteps[idx];
              const stepText = paso.replace(/^Paso\s*\d+:\s*/i, '');
              return (
                <div
                  key={idx}
                  onClick={() => setCompletedSteps(prev => ({ ...prev, [idx]: !prev[idx] }))}
                  className={`flex items-start gap-4 p-4 rounded-2xl cursor-pointer transition-colors duration-150 border ${isDone
                    ? 'bg-surface-muted/60 border-border-subtle opacity-65'
                    : 'bg-surface-input border-border-subtle hover:bg-surface-muted/50 hover:border-border-strong'
                    }`}
                >
                  <button
                    type="button"
                    className={`mt-0.5 shrink-0 w-7 h-7 rounded-xl border-2 flex items-center justify-center font-bold text-xs transition-colors ${isDone
                      ? 'bg-brand-primary border-brand-primary text-white dark:text-[#171310] shadow-sm'
                      : 'border-border-strong text-text-main bg-surface-card'
                      }`}
                  >
                    {isDone ? '✓' : idx + 1}
                  </button>
                  <p className={`text-sm leading-relaxed ${isDone
                    ? 'line-through text-text-subtle'
                    : 'text-text-main font-semibold'
                    }`}>
                    {stepText}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Encuesta de opinión post-interacción */}
      {(selectedItems.length > 0 || recipeSteps.length > 0) && (
        <FeedbackBanner
          context={recipeName ? 'copilot' : 'calculator'}
          userId={session?.user?.id || null}
          token={session?.access_token}
          recipeName={recipeName || null}
          title="¿Qué te pareció la calculadora?"
          subtitle="Tu opinión es muy valiosa para seguir mejorando esta herramienta."
          className="mt-8"
        />
      )}
      </div>

      {/* Sticky Copilot Toggle Button confined to Calculator Section */}
      <div className="sticky bottom-6 z-40 flex justify-end w-full pointer-events-none px-4 sm:px-6 mt-4">
        <div className="pointer-events-auto relative group/chefbtn flex items-center justify-center">
          <div
            role="tooltip"
            className="pointer-events-none absolute bottom-[calc(100%+14px)] right-0 z-[90] opacity-0 translate-y-2 scale-95 group-hover/chefbtn:opacity-100 group-hover/chefbtn:translate-y-0 group-hover/chefbtn:scale-100 group-focus-within/chefbtn:opacity-100 group-focus-within/chefbtn:translate-y-0 group-focus-within/chefbtn:scale-100 transition-all duration-200 ease-out"
          >
            <div className="relative rounded-2xl bg-surface-elevated text-text-main border border-border-subtle shadow-[0_12px_30px_rgba(32,27,24,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.5)] px-3.5 py-2.5 whitespace-nowrap transition-colors">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full shrink-0 bg-brand-primary" />
                <div className="flex flex-col leading-tight text-left">
                  <span className="font-bold text-xs tracking-tight text-text-main">
                    Chef IA
                  </span>
                  <span className="text-[11px] text-text-muted font-medium mt-0.5">
                    Sugiere recetas y calcula tus macros
                  </span>
                </div>
              </div>
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 right-5 w-3 h-3 rotate-45 bg-surface-elevated border-r border-b border-border-subtle"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCopilotOpen(true)}
            className="w-14 h-14 bg-brand-primary hover:bg-brand-hover rounded-full shadow-[0_10px_28px_rgba(122,70,27,0.38)] dark:shadow-[0_10px_30px_rgba(240,162,98,0.28)] flex items-center justify-center text-white dark:text-[#171310] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-105 [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-primary"
            aria-label="Abrir Chef IA: Sugiere recetas y calcula tus macros"
          >
            <Sparkles className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* Copilot Drawer Component */}
      <CopilotChat
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        onAdd={handleAdd}
        onClear={handleClear}
        onSetRecipeName={setRecipeName}
        onSetRecipeSteps={(steps) => {
          setRecipeSteps(steps);
          setCompletedSteps({});
        }}
        allIngredients={allIngredients}
        currentItemsCount={selectedItems.length}
      />

      {/* Checkout directo si se regresa con ?checkout=ai_pro */}
      <WebpayCheckoutModal
        isOpen={isDirectCheckoutOpen}
        onClose={() => setIsDirectCheckoutOpen(false)}
        planId="ai_pro"
        lockPlan={true}
      />
    </section>
  );
}

export default function MacroCalculator() {
  return (
    <AuthProvider>
      <MacroCalculatorInner />
    </AuthProvider>
  );
}