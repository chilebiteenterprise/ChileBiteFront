import React from 'react';
import { Skeleton } from '@heroui/react';

const CHART_BAR_HEIGHTS = [42, 68, 54, 84, 62, 92, 74, 48, 80, 66];

export function DashboardHeaderSkeleton() {
  return (
    <div
      className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1"
      aria-hidden="true"
    >
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <Skeleton className="w-10 h-10 rounded-2xl shrink-0" />
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Skeleton className="w-8 h-8 rounded-xl shrink-0" />
            <Skeleton className="w-36 h-7 rounded-xl" />
            <Skeleton className="w-28 h-6 rounded-full" />
          </div>
          <Skeleton className="w-64 max-w-full sm:w-80 h-3.5 rounded-lg" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Skeleton className="w-52 max-w-full h-10 rounded-2xl" />
        <Skeleton className="w-28 h-10 rounded-2xl" />
      </div>
    </div>
  );
}

export function DashboardBentoSkeleton() {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-4 md:gap-5"
      aria-busy="true"
      aria-label="Cargando métricas del tablero"
    >
      {/* Fila 1: 4 Tarjetas Hero */}
      {[3, 3, 2, 2].map((footerCols, idx) => (
        <section
          key={idx}
          className="md:col-span-3 xl:col-span-3 rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Skeleton className="w-10 h-10 rounded-2xl shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="w-16 h-2.5 rounded-full" />
                <Skeleton className="w-28 h-4 rounded-lg" />
              </div>
            </div>
            <Skeleton className="w-20 h-6 rounded-full shrink-0" />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="w-20 h-8 rounded-xl" />
              <Skeleton className="w-32 h-3 rounded-md" />
            </div>
            <Skeleton className="w-12 h-12 rounded-full shrink-0" />
          </div>

          <div
            className={`pt-3 border-t border-border-subtle grid gap-1.5 ${
              footerCols === 3 ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {Array.from({ length: footerCols }).map((_, cIdx) => (
              <div key={cIdx} className="rounded-xl bg-surface-muted/50 px-2 py-2 flex flex-col items-center gap-1.5">
                <Skeleton className="w-12 h-2.5 rounded-full" />
                <Skeleton className="w-8 h-3.5 rounded-md" />
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Fila 2: Evolución Histórica + Pulso del Sistema */}
      <section className="md:col-span-6 xl:col-span-8 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <Skeleton className="w-56 max-w-full h-5 rounded-lg" />
            <Skeleton className="w-72 max-w-full h-3 rounded-md" />
          </div>
          <Skeleton className="w-64 max-w-full h-9 rounded-2xl self-start" />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <Skeleton className="w-24 h-3 rounded-full" />
            <Skeleton className="w-28 h-3 rounded-full" />
            <Skeleton className="w-24 h-3 rounded-full" />
          </div>
          <div className="h-56 rounded-2xl bg-surface-muted/35 border border-border-subtle/70 px-4 pt-6 pb-4 flex items-end justify-between gap-3">
            {CHART_BAR_HEIGHTS.map((heightPct, bIdx) => (
              <div key={bIdx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <div className="w-full flex items-end justify-center gap-1 flex-1">
                  <Skeleton className="w-2.5 sm:w-3.5 rounded-t-md" style={{ height: `${heightPct}%` }} />
                  <Skeleton className="w-2.5 sm:w-3.5 rounded-t-md opacity-70" style={{ height: `${Math.max(20, heightPct - 18)}%` }} />
                </div>
                <Skeleton className="w-8 h-2.5 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="md:col-span-6 xl:col-span-4 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-5">
        <div>
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="space-y-1.5">
              <Skeleton className="w-36 h-5 rounded-lg" />
              <Skeleton className="w-40 h-3 rounded-md" />
            </div>
            <div className="flex items-center gap-1.5">
              <Skeleton className="w-16 h-6 rounded-xl" />
              <Skeleton className="w-24 h-6 rounded-xl" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {[0, 1, 2, 3].map((m) => (
              <div key={m} className="rounded-2xl bg-surface-muted/45 border border-border-subtle p-3 space-y-2">
                <Skeleton className="w-16 h-3 rounded-full" />
                <Skeleton className="w-12 h-6 rounded-lg" />
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-border-subtle space-y-3">
          <Skeleton className="w-44 h-3 rounded-full" />
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="space-y-1.5">
              <div className="flex justify-between">
                <Skeleton className="w-24 h-3 rounded-md" />
                <Skeleton className="w-8 h-3 rounded-md" />
              </div>
              <Skeleton className="w-full h-2 rounded-full" />
            </div>
          ))}
        </div>
      </section>

      {/* Fila 3: Auditoría Nutricional + Top Recetas / Demanda */}
      <section className="md:col-span-6 xl:col-span-7 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <Skeleton className="w-60 max-w-full h-5 rounded-lg" />
            <Skeleton className="w-72 max-w-full h-3 rounded-md" />
          </div>
          <Skeleton className="w-48 max-w-full h-8 rounded-2xl" />
        </div>

        <div className="divide-y divide-border-subtle">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <Skeleton className="w-4 h-4 rounded-full shrink-0" />
                <div className="space-y-1.5 min-w-0 flex-1">
                  <Skeleton className="w-40 max-w-full h-3.5 rounded-md" />
                  <Skeleton className="w-28 max-w-full h-2.5 rounded-full" />
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Skeleton className="w-14 h-3.5 rounded-md" />
                <Skeleton className="w-12 h-5 rounded-full" />
                <Skeleton className="w-16 h-7 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="md:col-span-6 xl:col-span-5 flex flex-col gap-5">
        <section className="rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5">
              <Skeleton className="w-48 h-4 rounded-lg" />
              <Skeleton className="w-36 h-3 rounded-md" />
            </div>
            <Skeleton className="w-24 h-6 rounded-xl" />
          </div>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-surface-muted/40 border border-border-subtle">
              <div className="flex items-center gap-2.5">
                <Skeleton className="w-6 h-6 rounded-lg shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="w-28 h-3 rounded-md" />
                  <Skeleton className="w-20 h-2.5 rounded-full" />
                </div>
              </div>
              <Skeleton className="w-20 h-3.5 rounded-full" />
            </div>
          ))}
        </section>

        <section className="rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm space-y-3 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-1.5 min-w-0">
              <Skeleton className="w-44 max-w-full h-4 rounded-lg" />
              <Skeleton className="w-52 max-w-full h-3 rounded-md" />
            </div>
            <Skeleton className="w-20 h-6 rounded-xl shrink-0" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((b) => (
              <div key={b} className="rounded-xl bg-surface-muted/40 border border-border-subtle py-2 px-2 flex flex-col items-center gap-1.5">
                <Skeleton className="w-12 h-2.5 rounded-full" />
                <Skeleton className="w-6 h-4 rounded-md" />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Fila 4: Satisfacción + Integridad de Ingredientes */}
      <section className="md:col-span-3 xl:col-span-6 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5 min-w-0">
            <Skeleton className="w-56 max-w-full h-5 rounded-lg" />
            <Skeleton className="w-64 max-w-full h-3 rounded-md" />
          </div>
          <Skeleton className="w-24 h-6 rounded-xl shrink-0" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((b) => (
              <div key={b} className="flex items-center gap-2">
                <Skeleton className="w-7 h-3 rounded-md" />
                <Skeleton className="flex-1 h-2 rounded-full" />
                <Skeleton className="w-5 h-3 rounded-md" />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Skeleton className="w-24 h-3 rounded-full" />
            <Skeleton className="w-full h-10 rounded-xl" />
            <Skeleton className="w-full h-10 rounded-xl" />
          </div>
        </div>
      </section>

      <section className="md:col-span-3 xl:col-span-6 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5 min-w-0">
            <Skeleton className="w-60 max-w-full h-5 rounded-lg" />
            <Skeleton className="w-56 max-w-full h-3 rounded-md" />
          </div>
          <Skeleton className="w-24 h-6 rounded-xl shrink-0" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((card) => (
            <div key={card} className="rounded-2xl bg-surface-muted/45 border border-border-subtle p-3.5 space-y-2">
              <Skeleton className="w-32 h-3 rounded-full" />
              <Skeleton className="w-20 h-7 rounded-lg" />
              <Skeleton className="w-28 h-2.5 rounded-full" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function DashboardFullSkeleton() {
  return (
    <div className="max-w-[1360px] mx-auto w-full px-4 md:px-8 py-6 md:py-9 space-y-6">
      <DashboardHeaderSkeleton />
      <DashboardBentoSkeleton />
    </div>
  );
}
