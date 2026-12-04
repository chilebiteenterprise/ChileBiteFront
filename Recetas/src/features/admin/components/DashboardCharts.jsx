import React, { useState } from 'react';

const STATUS_META = {
  meta: {
    label: 'En Meta',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dotClass: 'bg-emerald-500',
  },
  precaucion: {
    label: 'Precaución',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    dotClass: 'bg-amber-500',
  },
  peligro: {
    label: 'Peligro',
    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
    dotClass: 'bg-red-500',
  },
  sin_datos: {
    label: 'Sin datos',
    badgeClass: 'bg-surface-muted text-text-muted border-border-subtle',
    dotClass: 'bg-text-muted',
  },
};

export function KpiStatusBadge({ status = 'sin_datos', customLabel = null }) {
  const cfg = STATUS_META[status] || STATUS_META.sin_datos;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${cfg.badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
      <span>{customLabel || cfg.label}</span>
    </span>
  );
}

/**
 * Anillo SVG compacto para mostrar avance porcentual frente a la meta KPI.
 */
export function MiniProgressRing({ pct = 0, status = 'sin_datos', size = 48 }) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    status === 'meta'
      ? 'stroke-emerald-500'
      : status === 'precaucion'
      ? 'stroke-amber-500'
      : status === 'peligro'
      ? 'stroke-red-500'
      : 'stroke-brand-primary/40';

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-surface-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className={`${strokeColor} transition-all duration-700`}
        />
      </svg>
      <span className="absolute text-[10px] font-black text-text-main tabular-nums">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}

/**
 * Gráfico de barras comparativo responsive (sin librerías pesadas) con tooltip interactivo.
 */
export function BentoTimelineChart({ items = [], series = [], emptyMessage = 'Aún no hay registros temporales.' }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!Array.isArray(items) || items.length === 0) {
    return (
      <div className="h-56 rounded-2xl bg-surface-muted/40 border border-dashed border-border-subtle flex flex-col items-center justify-center text-center px-6">
        <p className="text-sm font-bold text-text-main">Sin historial en este rango</p>
        <p className="text-xs text-text-muted mt-1 max-w-md">{emptyMessage}</p>
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...items.flatMap((item) => series.map((s) => Number(item[s.key]) || 0))
  );

  return (
    <div className="space-y-4">
      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        {series.map((s) => (
          <div key={s.key} className="inline-flex items-center gap-2 font-semibold text-text-muted">
            <span className={`w-2.5 h-2.5 rounded-sm ${s.dotClass}`} />
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Área de barras */}
      <div className="relative h-52 flex items-end gap-2 sm:gap-3 pt-6 pb-2 border-b border-border-subtle">
        {[0.25, 0.5, 0.75, 1].map((line) => (
          <div
            key={line}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-border-subtle/70"
            style={{ bottom: `${line * 100}%` }}
          />
        ))}

        {items.map((item, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={item.label || idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex-1 h-full flex flex-col justify-end items-center group"
            >
              {isHovered && (
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 rounded-xl bg-surface-elevated border border-border-subtle shadow-lg px-3 py-2 whitespace-nowrap pointer-events-none">
                  <p className="text-[11px] font-black text-text-main mb-1">{item.label}</p>
                  <div className="space-y-0.5">
                    {series.map((s) => (
                      <div key={s.key} className="flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-text-muted">{s.label}:</span>
                        <span className="font-bold text-text-main tabular-nums">
                          {Number(item[s.key] || 0).toLocaleString('es-CL')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="w-full max-w-[44px] h-full flex items-end justify-center gap-1">
                {series.map((s) => {
                  const val = Number(item[s.key]) || 0;
                  const pct = val > 0 ? Math.max(6, Math.round((val / maxVal) * 100)) : 0;
                  return (
                    <div
                      key={s.key}
                      className={`flex-1 rounded-t-md transition-all duration-300 ${s.barClass} ${
                        isHovered ? 'opacity-100 brightness-110' : 'opacity-85'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Etiquetas del eje X */}
      <div className="flex items-center gap-2 sm:gap-3">
        {items.map((item, idx) => (
          <div key={item.label || idx} className="flex-1 text-center truncate">
            <span className="text-[10px] font-bold text-text-muted">{item.shortLabel || item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HorizontalDistributionList({ items = [], total = 0, barClass = 'bg-brand-primary', emptyText = 'Sin datos' }) {
  if (!Array.isArray(items) || items.length === 0) {
    return <p className="text-xs text-text-muted py-4">{emptyText}</p>;
  }

  const max = Math.max(1, total || Math.max(...items.map((i) => Number(i.count) || 0)));

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const count = Number(item.count) || 0;
        const pct = Math.min(100, Math.round((count / max) * 100));
        return (
          <div key={item.name} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-semibold text-text-main truncate">{item.name}</span>
              <span className="font-bold text-text-muted tabular-nums shrink-0">{count}</span>
            </div>
            <div className="h-2 rounded-full bg-surface-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${barClass}`}
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
