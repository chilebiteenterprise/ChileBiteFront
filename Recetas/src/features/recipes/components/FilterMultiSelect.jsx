import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";

/**
 * Selector desplegable multi-selección para el panel de filtros.
 * Mismo tamaño/tipografía que el antiguo selector de País (h-11, text-sm),
 * con popover flotante (portal) para no recortarse dentro del sidebar con scroll.
 */
export default function FilterMultiSelect({
  label,
  placeholder,
  ariaLabel,
  items,
  selected,
  onToggle,
  onClear,
  counts = {},
  getIcon,
  searchThreshold = 6,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const popRef = useRef(null);

  const selectedInSection = items.filter((i) => selected.includes(i));
  const filtered = items.filter((i) => i.toLowerCase().includes(query.trim().toLowerCase()));

  const reposition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom - 12;
    const spaceAbove = r.top - 12;
    const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(380, openUp ? spaceAbove : spaceBelow));
    setPos({
      left: r.left,
      width: r.width,
      maxHeight,
      ...(openUp ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
  }, []);

  useLayoutEffect(() => {
    if (open) reposition();
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target) || popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = (e) => {
      if (popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open, reposition]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const hasSelection = selectedInSection.length > 0;

  return (
    <div className="flex flex-col gap-2">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel || label}
        className="w-full h-11 bg-surface-input border border-border-subtle hover:border-border-strong text-text-main rounded-xl px-3 flex items-center justify-between gap-2 transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-primary cursor-pointer"
      >
        <span className="text-sm text-text-main font-medium truncate text-left">
          {!hasSelection
            ? <span className="text-text-main">{placeholder}</span>
            : `${selectedInSection.length} ${selectedInSection.length === 1 ? "seleccionado" : "seleccionados"}`}
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          <ChevronDown className={`w-4 h-4 text-text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && pos && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popRef}
            role="listbox"
            aria-multiselectable="true"
            aria-label={ariaLabel || label}
            style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
            className="z-[140] bg-surface-elevated text-text-main border border-border-subtle shadow-xl rounded-xl p-1 flex flex-col overflow-hidden"
          >
            {items.length >= searchThreshold && (
              <div className="relative p-1 pb-1.5 shrink-0">
                <Search className="w-4 h-4 text-text-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar..."
                  aria-label={`Buscar en ${label}`}
                  className="w-full h-9 pl-8 pr-2.5 text-sm rounded-lg bg-surface-input border border-border-subtle text-text-main placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary"
                />
              </div>
            )}

            <div className="overflow-y-auto min-h-0 flex-1">
              {filtered.map((name) => {
                const isSel = selected.includes(name);
                const Icon = getIcon ? getIcon(name) : null;
                const count = counts[name];
                return (
                  <button
                    key={name}
                    type="button"
                    role="option"
                    aria-selected={isSel}
                    onClick={() => onToggle(name)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-left cursor-pointer transition-colors ${
                      isSel ? "bg-surface-muted text-brand-primary font-semibold" : "hover:bg-surface-muted text-text-main"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {Icon && <Icon className="w-4 h-4 shrink-0 opacity-80" />}
                      <span className="truncate">{name}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {typeof count === "number" && (
                        <span className="text-xs tabular-nums text-text-subtle">{count}</span>
                      )}
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          isSel ? "bg-brand-primary border-brand-primary text-white dark:text-[#1c130d]" : "border-border-strong"
                        }`}
                      >
                        {isSel && <Check className="w-3 h-3" strokeWidth={3} />}
                      </span>
                    </span>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <p className="text-sm text-text-subtle text-center py-3">Sin coincidencias</p>
              )}
            </div>

            {hasSelection && (
              <button
                type="button"
                onClick={onClear}
                className="shrink-0 mt-1 border-t border-border-subtle/60 px-2.5 py-2 text-sm font-semibold text-text-subtle hover:text-text-main text-left rounded-b-lg hover:bg-surface-muted cursor-pointer"
              >
                Limpiar selección
              </button>
            )}
          </div>,
          document.body
        )}

      {hasSelection && (
        <div className="flex flex-wrap gap-1.5">
          {selectedInSection.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => onToggle(name)}
              aria-label={`Quitar ${name}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-primary text-white dark:text-[#1c130d] hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              <span>{name}</span>
              <X className="w-3 h-3" strokeWidth={2.5} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
