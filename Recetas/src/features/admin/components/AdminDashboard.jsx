import React, { useEffect, useState, useCallback } from 'react';
import { toast } from '@heroui/react';
import { useAuth, AuthProvider } from '@/features/auth/context/AuthContext';
import {
  ArrowLeft,
  BarChart3,
  Calculator,
  BookOpen,
  SmilePlus,
  ShieldCheck,
  Apple,
  Plus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Heart,
  MessageCircle,
  Sparkles,
  Users,
  Star,
  Eye,
  ArrowRight,
} from 'lucide-react';
import {
  BentoTimelineChart,
  HorizontalDistributionList,
  KpiStatusBadge,
  MiniProgressRing,
} from './DashboardCharts';
import {
  RecipeAuditDetailModal,
  SystemPulseDetailModal,
  RecipesRankingModal,
} from './DashboardDetailModals';
import {
  DashboardFullSkeleton,
  DashboardBentoSkeleton,
} from './DashboardSkeleton';

const WINDOW_OPTIONS = [
  { days: 7, label: '7D' },
  { days: 30, label: '30D' },
  { days: 90, label: '90D' },
  { days: 365, label: 'Histórico' },
];

const CONTEXT_LABELS = {
  calculator: 'Calculadora',
  copilot: 'Chef IA',
  recipe: 'Recetas',
  general: 'General',
};

function formatShortDay(isoDay) {
  if (!isoDay) return '';
  const parts = String(isoDay).split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}`;
  if (parts.length === 2) {
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const m = Number(parts[1]) - 1;
    return `${months[m] || parts[1]} ${parts[0].slice(2)}`;
  }
  return isoDay;
}

function formatBatchTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function AdminDashboardContent() {
  const { session, profile, loading } = useAuth();
  const isAdmin = profile?.role === 'admin' || profile?.rol === 'admin';

  const [windowDays, setWindowDays] = useState(30);
  const [data, setData] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [activeChartTab, setActiveChartTab] = useState('auto');
  const [auditFilter, setAuditFilter] = useState('all');
  const [selectedAuditRecipe, setSelectedAuditRecipe] = useState(null);
  const [isPulseModalOpen, setIsPulseModalOpen] = useState(false);
  const [isRankingModalOpen, setIsRankingModalOpen] = useState(false);

  useEffect(() => {
    if (!loading && profile) {
      if (!isAdmin) window.location.href = '/';
    } else if (!loading && !session) {
      window.location.href = '/auth/login';
    }
  }, [profile, session, loading, isAdmin]);

  const loadAnalytics = useCallback(async (days = windowDays, force = false) => {
    if (!session?.access_token || !isAdmin) return;
    setFetching(true);
    setFetchError(null);
    try {
      const res = await fetch(`/api/admin/dashboard?days=${days}${force ? '&force=1' : ''}`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.error || 'Error al consultar las analíticas del servidor.');
      }
      setData(payload);
      if (force) {
        toast.success((
          <div className="flex flex-col">
            <span className="font-bold">Métricas actualizadas</span>
            <span className="text-sm">Los indicadores del tablero se recalcularon con los datos más recientes.</span>
          </div>
        ));
      }
    } catch (err) {
      const msg = err?.message || 'No se pudieron cargar las métricas.';
      setFetchError(msg);
      if (force) toast.danger(msg);
    } finally {
      setFetching(false);
    }
  }, [session?.access_token, isAdmin, windowDays]);

  useEffect(() => {
    if (isAdmin && session?.access_token) {
      loadAnalytics(windowDays, false);
    }
  }, [isAdmin, session?.access_token, windowDays, loadAnalytics]);

  if (loading || !profile || !isAdmin) {
    return <DashboardFullSkeleton />;
  }

  const kpis = data?.kpis;
  const overview = data?.overview;
  const telemetryDaily = data?.timelines?.telemetryDaily || [];
  const catalogMonthly = data?.timelines?.catalogMonthly || [];
  const aiDaily = data?.timelines?.aiDaily || [];

  const resolvedChartTab =
    activeChartTab === 'auto'
      ? telemetryDaily.length > 0
        ? 'telemetry'
        : 'catalog'
      : activeChartTab;

  const auditRows = data?.nutritionAudit?.rows || [];
  const filteredAuditRows =
    auditFilter === 'issues' ? auditRows.filter((r) => !r.compliant) : auditRows;

  const feedbackDist = data?.feedback?.distribution || [];
  const maxFeedbackDist = Math.max(1, ...feedbackDist.map((d) => Number(d.total) || 0));

  return (
    <div className="max-w-[1360px] mx-auto w-full px-4 md:px-8 py-6 md:py-9 space-y-6">
      {/* Header & Controles */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => { window.location.href = '/recipes'; }}
            className="flex items-center justify-center w-10 h-10 rounded-2xl bg-surface-card/90 backdrop-blur-sm border border-border-subtle text-text-main hover:text-brand-primary hover:border-border-strong active:scale-[0.97] transition-[transform,border-color,color,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] shadow-2xs cursor-pointer shrink-0"
            aria-label="Volver al recetario"
            title="Volver al recetario"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-brand-primary/12 border border-brand-primary/20 text-brand-primary flex items-center justify-center shrink-0">
                <BarChart3 className="w-[17px] h-[17px]" />
              </div>
              <h1 className="text-2xl sm:text-[28px] font-black text-text-main tracking-[-0.025em] leading-none">
                Dashboard
              </h1>
              {data?.batchStatus?.computedAt && (
                <span
                  title={`Corte diario (${data.batchStatus.snapshotDate}) · ${data.batchStatus.cached ? 'Lectura desde caché del día para evitar sobrecarga' : 'Recalculado manualmente'}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-card/90 border border-border-subtle text-[11px] font-semibold text-text-muted tabular-nums"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <span>Actualizado · {formatBatchTime(data.batchStatus.computedAt)}</span>
                </span>
              )}
            </div>
            <p className="text-text-muted text-[13px] sm:text-sm font-medium leading-snug mt-1.5">
              Rendimiento del recetario, nutrición y comunidad de ChileBite
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Selector de ventana temporal */}
          <div
            role="group"
            aria-label="Ventana temporal de análisis"
            className="inline-flex items-center h-10 p-1 rounded-2xl bg-surface-card/90 backdrop-blur-sm border border-border-subtle shadow-2xs"
          >
            {WINDOW_OPTIONS.map((opt) => {
              const isSelected = windowDays === opt.days;
              return (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => setWindowDays(opt.days)}
                  aria-pressed={isSelected}
                  className={`h-8 px-3 rounded-xl text-xs font-bold active:scale-[0.97] transition-[background-color,color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] cursor-pointer ${
                    isSelected
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-text-muted hover:text-text-main hover:bg-surface-muted/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => loadAnalytics(windowDays, true)}
            disabled={fetching}
            title="Recalcular métricas con los datos más recientes"
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-2xl bg-surface-card/90 backdrop-blur-sm border border-border-subtle hover:border-border-strong hover:text-brand-primary active:scale-[0.97] transition-[transform,border-color,color,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] text-xs font-bold text-text-main shadow-2xs cursor-pointer disabled:opacity-60 disabled:pointer-events-none"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetching ? 'animate-spin text-brand-primary' : 'text-text-muted'}`} />
            <span>{fetching && data ? 'Actualizando…' : 'Actualizar'}</span>
          </button>
        </div>
      </header>

      {/* Estado de migración SQL si aún no se aplica en Supabase */}
      {data && !data.migrationStatus?.installed && (
        <div className="rounded-3xl bg-amber-500/10 border border-amber-500/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-text-main">
                Catálogo y auditoría nutricional en vivo · Falta activar tablas de telemetría
              </p>
              <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                Los datos de recetas, ingredientes, auditoría nutricional, likes, comentarios y demanda IA ya están conectados. Falta habilitar las tablas y función de telemetría (<code className="px-1.5 py-0.5 rounded bg-surface-elevated border border-border-subtle font-mono text-[11px]">analytics_events</code>, <code className="px-1.5 py-0.5 rounded bg-surface-elevated border border-border-subtle font-mono text-[11px]">user_feedback</code> y <code className="px-1.5 py-0.5 rounded bg-surface-elevated border border-border-subtle font-mono text-[11px]">get_admin_dashboard_analytics</code>) en Supabase para activar la captura diaria de sesiones y encuestas.
              </p>
            </div>
          </div>
        </div>
      )}

      {fetchError && (
        <div className="rounded-3xl bg-red-500/10 border border-red-500/30 p-4 flex items-center justify-between gap-4">
          <p className="text-xs sm:text-sm font-semibold text-red-700 dark:text-red-300">{fetchError}</p>
          <button
            type="button"
            onClick={() => loadAnalytics(windowDays)}
            className="px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {fetching || (!data && !fetchError) ? (
        <DashboardBentoSkeleton />
      ) : data && (
        /* BENTO GRID PRINCIPAL (12 COLUMNAS) */
        <div className="grid grid-cols-1 md:grid-cols-6 xl:grid-cols-12 gap-4 md:gap-5">
          {/* =============================================================== */}
          {/* FILA 1: 4 TARJETAS BENTO HERO                                   */}
          {/* =============================================================== */}

          {/* Uso Calculadora / IA */}
          <section className="md:col-span-3 xl:col-span-3 rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25 flex items-center justify-center shrink-0">
                  <Calculator className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-text-muted block">Meta ≥ 60%</span>
                  <h2 className="text-sm font-black text-text-main leading-tight">Uso Calculadora / IA</h2>
                </div>
              </div>
              <KpiStatusBadge status={kpis.kpi1.status} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-3xl font-black text-text-main tabular-nums tracking-tight">
                  {kpis.kpi1.value !== null ? `${kpis.kpi1.value}%` : '—'}
                </p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {kpis.kpi1.engagedSessions} de {kpis.kpi1.totalSessions} sesiones ({windowDays}d)
                </p>
                <a
                  href="/calculadora"
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-brand-primary hover:underline"
                >
                  <span>Abrir Calculadora</span>
                  <ArrowRight className="w-3 h-3" />
                </a>
              </div>
              <MiniProgressRing pct={kpis.kpi1.value ?? 0} status={kpis.kpi1.status} />
            </div>

            <div className="pt-3 border-t border-border-subtle grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-surface-muted/60 px-2 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Calc. sesión</p>
                <p className="text-xs font-black text-text-main tabular-nums">{kpis.kpi1.calculatorSessions}</p>
              </div>
              <div
                className="rounded-xl bg-surface-muted/60 px-2 py-1.5"
                title="Consultas exitosas acumuladas"
              >
                <p className="text-[10px] text-text-muted font-semibold">Consultas IA</p>
                <p className="text-xs font-black text-text-main tabular-nums">{kpis.kpi1.aiRequestsWindow}</p>
              </div>
              <div className="rounded-xl bg-surface-muted/60 px-2 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Porciones</p>
                <p className="text-xs font-black text-text-main tabular-nums">{kpis.kpi1.portionsSessions}</p>
              </div>
            </div>
          </section>

          {/* Consulta Catálogo */}
          <section className="md:col-span-3 xl:col-span-3 rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-text-muted block">Meta ≥ 3,5</span>
                  <h2 className="text-sm font-black text-text-main leading-tight">Consulta Catálogo</h2>
                </div>
              </div>
              <KpiStatusBadge status={kpis.kpi2.status} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-3xl font-black text-text-main tabular-nums tracking-tight">
                  {kpis.kpi2.value !== null ? kpis.kpi2.value : '—'}
                </p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {kpis.kpi2.recipeViews} consultas · Guardados:{' '}
                  <strong className="text-text-main">
                    {kpis.kpi2.savedGrowthPct !== null
                      ? `${kpis.kpi2.savedGrowthPct >= 0 ? '+' : ''}${kpis.kpi2.savedGrowthPct}%`
                      : `${kpis.kpi2.totalSavedItems} total`}
                  </strong>
                </p>
              </div>
              <MiniProgressRing
                pct={kpis.kpi2.value !== null ? Math.min(100, (kpis.kpi2.value / 3.5) * 100) : 0}
                status={kpis.kpi2.status}
              />
            </div>

            <div className="pt-3 border-t border-border-subtle grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-surface-muted/60 px-2 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Guardadas</p>
                <p className="text-xs font-black text-text-main tabular-nums">{kpis.kpi2.totalSavedItems}</p>
              </div>
              <div className="rounded-xl bg-surface-muted/60 px-2 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Likes</p>
                <p className="text-xs font-black text-text-main tabular-nums">{kpis.kpi2.totalLikes}</p>
              </div>
              <div className="rounded-xl bg-surface-muted/60 px-2 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Comentarios</p>
                <p className="text-xs font-black text-text-main tabular-nums">{kpis.kpi2.totalComments}</p>
              </div>
            </div>
          </section>

          {/* Satisfacción CSAT */}
          <section className="md:col-span-3 xl:col-span-3 rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center shrink-0">
                  <SmilePlus className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-text-muted block">Meta ≥ 80%</span>
                  <h2 className="text-sm font-black text-text-main leading-tight">Satisfacción CSAT</h2>
                </div>
              </div>
              <KpiStatusBadge status={kpis.kpi3.status} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-3xl font-black text-text-main tabular-nums tracking-tight">
                  {kpis.kpi3.value !== null ? `${kpis.kpi3.value}%` : '—'}
                </p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {kpis.kpi3.totalResponses} encuestas reales ({kpis.kpi3.favorableCount} favorables)
                </p>
              </div>
              <MiniProgressRing pct={kpis.kpi3.value ?? 0} status={kpis.kpi3.status} />
            </div>

            <div className="pt-3 border-t border-border-subtle grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-surface-muted/60 px-2.5 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">CSAT Promedio</p>
                <p className="text-xs font-black text-text-main tabular-nums">
                  {kpis.kpi3.avgCsat !== null ? `${kpis.kpi3.avgCsat} / 5` : 'Sin datos'}
                </p>
              </div>
              <div className="rounded-xl bg-surface-muted/60 px-2.5 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Escala SUS (&gt;75)</p>
                <p className="text-xs font-black text-text-main tabular-nums">
                  {kpis.kpi3.avgSus !== null ? `${kpis.kpi3.avgSus} pts` : 'Sin datos'}
                </p>
              </div>
            </div>
          </section>

          {/* Rigor Nutricional */}
          <section className="md:col-span-3 xl:col-span-3 rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-text-muted block">Meta 100%</span>
                  <h2 className="text-sm font-black text-text-main leading-tight">Rigor Nutricional</h2>
                </div>
              </div>
              <KpiStatusBadge status={kpis.kpi4.status} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-3xl font-black text-text-main tabular-nums tracking-tight">
                  {kpis.kpi4.value !== null ? `${kpis.kpi4.value}%` : '—'}
                </p>
                <p className="text-[11px] text-text-muted mt-0.5">
                  {kpis.kpi4.compliantCount} de {kpis.kpi4.totalRecipes} recetas con desvío ≤ 1%
                </p>
              </div>
              <MiniProgressRing pct={kpis.kpi4.value ?? 0} status={kpis.kpi4.status} />
            </div>

            <div className="pt-3 border-t border-border-subtle grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-surface-muted/60 px-2.5 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Trazabilidad</p>
                <p className="text-xs font-black text-text-main tabular-nums">
                  {kpis.kpi4.traceabilityPct !== null ? `${kpis.kpi4.traceabilityPct}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-surface-muted/60 px-2.5 py-1.5">
                <p className="text-[10px] text-text-muted font-semibold">Desv. Promedio</p>
                <p className="text-xs font-black text-text-main tabular-nums">
                  {kpis.kpi4.avgCalDeviationPct}%
                </p>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* FILA 2: EVOLUCIÓN HISTÓRICA + PULSO DEL CATÁLOGO                */}
          {/* =============================================================== */}

          <section className="md:col-span-6 xl:col-span-8 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-text-main">
                  Evolución Histórica y Actividad Real
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Tendencias de uso, comunidad e inteligencia artificial ({windowDays} días)
                </p>
              </div>

              <div className="inline-flex items-center p-1 rounded-2xl bg-surface-muted border border-border-subtle self-start">
                {[
                  { id: 'telemetry', label: 'Sesiones' },
                  { id: 'catalog', label: 'Catálogo Mensual' },
                  { id: 'ai', label: 'Chef IA' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveChartTab(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      resolvedChartTab === tab.id
                        ? 'bg-surface-elevated text-text-main shadow-2xs'
                        : 'text-text-muted hover:text-text-main'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {resolvedChartTab === 'telemetry' && (
              <BentoTimelineChart
                items={telemetryDaily.map((d) => ({
                  label: d.day,
                  shortLabel: formatShortDay(d.day),
                  total_sessions: d.total_sessions,
                  tool_sessions: d.tool_sessions,
                  recipe_views: d.recipe_views,
                }))}
                series={[
                  { key: 'total_sessions', label: 'Sesiones activas', barClass: 'bg-sky-500', dotClass: 'bg-sky-500' },
                  { key: 'tool_sessions', label: 'Con Calculadora/IA', barClass: 'bg-brand-primary', dotClass: 'bg-brand-primary' },
                  { key: 'recipe_views', label: 'Consultas recetas', barClass: 'bg-emerald-500', dotClass: 'bg-emerald-500' },
                ]}
                emptyMessage="Aún no hay sesiones registradas en este período. Aparecerán aquí conforme los usuarios exploren recetas o usen la calculadora."
              />
            )}

            {resolvedChartTab === 'catalog' && (
              <BentoTimelineChart
                items={catalogMonthly.map((m) => ({
                  label: m.month,
                  shortLabel: formatShortDay(m.month),
                  recipes: m.recipes,
                  likes: m.likes,
                  comments: m.comments,
                }))}
                series={[
                  { key: 'recipes', label: 'Recetas publicadas', barClass: 'bg-brand-primary', dotClass: 'bg-brand-primary' },
                  { key: 'likes', label: 'Likes reales', barClass: 'bg-rose-500', dotClass: 'bg-rose-500' },
                  { key: 'comments', label: 'Comentarios', barClass: 'bg-indigo-500', dotClass: 'bg-indigo-500' },
                ]}
                emptyMessage="No hay registros históricos con fecha en el catálogo."
              />
            )}

            {resolvedChartTab === 'ai' && (
              <BentoTimelineChart
                items={aiDaily.map((d) => ({
                  label: d.day,
                  shortLabel: formatShortDay(d.day),
                  requests: d.requests,
                }))}
                series={[
                  { key: 'requests', label: 'Consultas exitosas Chef IA / Autocompletado', barClass: 'bg-violet-500', dotClass: 'bg-violet-500' },
                ]}
                emptyMessage="Sin consultas registradas de Chef IA en el período seleccionado."
              />
            )}
          </section>

          <section className="md:col-span-6 xl:col-span-4 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-black text-text-main">Pulso del Sistema</h2>
                  <p className="text-xs text-text-muted">Resumen general de la plataforma</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsPulseModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Detalle</span>
                  </button>
                  <a
                    href="/admin/taxonomy-manager"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors"
                  >
                    <span>Clasificaciones</span>
                    <ArrowRight className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-surface-muted/50 border border-border-subtle p-3">
                  <span className="text-[11px] font-semibold text-text-muted">Recetas</span>
                  <p className="text-xl font-black text-text-main tabular-nums">{overview.totalRecipes}</p>
                </div>
                <div className="rounded-2xl bg-surface-muted/50 border border-border-subtle p-3">
                  <span className="text-[11px] font-semibold text-text-muted">Ingredientes</span>
                  <p className="text-xl font-black text-text-main tabular-nums">{overview.totalIngredients}</p>
                </div>
                <div className="rounded-2xl bg-surface-muted/50 border border-border-subtle p-3">
                  <span className="text-[11px] font-semibold text-text-muted flex items-center gap-1">
                    <Users className="w-3 h-3" /> Perfiles
                  </span>
                  <p className="text-xl font-black text-text-main tabular-nums">{overview.totalProfiles}</p>
                </div>
                <div className="rounded-2xl bg-surface-muted/50 border border-border-subtle p-3">
                  <span className="text-[11px] font-semibold text-text-muted flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> Consultas IA
                  </span>
                  <p className="text-xl font-black text-text-main tabular-nums">{kpis.kpi1.aiRequestsAllTime}</p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border-subtle">
              <h3 className="text-xs font-black uppercase tracking-wider text-text-muted mb-3">
                Distribución por Tipo de Plato
              </h3>
              <HorizontalDistributionList
                items={data.taxonomiesBreakdown?.byDishType?.slice(0, 5)}
                total={overview.totalRecipes}
                barClass="bg-brand-primary"
              />
            </div>
          </section>

          {/* =============================================================== */}
          {/* FILA 3: AUDITORÍA NUTRICIONAL KPI 4 + TOP RECETAS / DEMANDA IA  */}
          {/* =============================================================== */}

          <section className="md:col-span-6 xl:col-span-7 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-text-main flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  Auditoría Nutricional del Catálogo
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Comparación entre calorías guardadas por receta y la suma exacta de sus ingredientes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start">
                <a
                  href="/admin/recipe-editor"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Nueva</span>
                </a>
                <div className="inline-flex items-center p-1 rounded-2xl bg-surface-muted border border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setAuditFilter('all')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      auditFilter === 'all' ? 'bg-surface-elevated text-text-main shadow-2xs' : 'text-text-muted'
                    }`}
                  >
                    Todas ({auditRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditFilter('issues')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      auditFilter === 'issues' ? 'bg-surface-elevated text-text-main shadow-2xs' : 'text-text-muted'
                    }`}
                  >
                    Con desvío ({data.nutritionAudit?.deviatingRecipes?.length || 0})
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[340px] overflow-y-auto custom-scrollbar pr-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle text-[11px] font-black uppercase tracking-wider text-text-muted">
                    <th className="py-2.5 pr-3">Receta</th>
                    <th className="py-2.5 px-2 text-right">Guardado</th>
                    <th className="py-2.5 px-2 text-right">Calculado</th>
                    <th className="py-2.5 px-2 text-right">Desvío</th>
                    <th className="py-2.5 pl-2 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {filteredAuditRows.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-muted/40 transition-colors">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          {row.compliant ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                          )}
                          <div>
                            <p className="font-bold text-text-main">{row.nombre}</p>
                            <p className="text-[11px] text-text-muted">{row.ingredientCount} ingredientes vinculados</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-text-main tabular-nums">
                        {row.storedCal} kcal
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-text-muted tabular-nums">
                        {row.calcCal} kcal
                      </td>
                      <td className="py-3 px-2 text-right">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                            row.compliant
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/15 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {row.calDeviationPct}%
                        </span>
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedAuditRecipe(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-muted hover:bg-surface-elevated border border-border-subtle text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors cursor-pointer"
                            title="Ver desglose de los 4 macronutrientes e ingredientes"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Detalle</span>
                          </button>
                          <a
                            href={`/admin/recipe-editor?id=${row.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors"
                          >
                            <span>{row.compliant ? 'Ver' : 'Corregir'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredAuditRows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-text-muted">
                        Todas las recetas cumplen con desviación ≤ 1%.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Columna derecha Fila 3: Top Recetas + Demanda IA */}
          <div className="md:col-span-6 xl:col-span-5 flex flex-col gap-5">
            <section className="rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-black text-text-main">Recetas con Mayor Interacción</h2>
                  <p className="text-xs text-text-muted">Vistas reales, likes y comentarios</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsRankingModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Ranking ({data.allRecipesRanking?.length || overview?.totalRecipes || 0})</span>
                  </button>
                  <a
                    href="/recipes"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors"
                  >
                    <span>Recetario</span>
                    <ArrowRight className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="space-y-2">
                {(data.topRecipes || []).slice(0, 4).map((r, idx) => (
                  <a
                    key={r.id}
                    href={`/recipes/${r.id}`}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-surface-muted/45 hover:bg-surface-muted border border-border-subtle transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-brand-primary/15 text-brand-primary text-xs font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-text-main truncate">{r.nombre}</p>
                        <p className="text-[11px] text-text-muted truncate">{r.tipoPlato} · {r.pais}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] font-bold text-text-muted shrink-0 tabular-nums">
                      <span title="Vistas registradas">{r.views}v</span>
                      <span className="inline-flex items-center gap-0.5 text-rose-500">
                        <Heart className="w-3 h-3 fill-current" /> {r.likes}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-indigo-500">
                        <MessageCircle className="w-3 h-3" /> {r.comments}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </section>

            <section className="rounded-3xl bg-surface-card border border-border-subtle p-5 shadow-sm flex-1">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-black text-text-main">Demanda de Ingredientes (Chef IA)</h2>
                  <p className="text-xs text-text-muted">Ingredientes solicitados aún ausentes del catálogo</p>
                </div>
                <a
                  href="/admin/ingredient-manager#demanda-ingredientes"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors shrink-0"
                >
                  <span>Gestionar</span>
                  <ArrowRight className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 py-1.5 px-2">
                  <p className="text-[10px] font-semibold text-text-muted">Pendientes</p>
                  <p className="text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {data.ingredientDemand?.pending || 0}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 py-1.5 px-2">
                  <p className="text-[10px] font-semibold text-text-muted">Agregados</p>
                  <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {data.ingredientDemand?.added || 0}
                  </p>
                </div>
                <div className="rounded-xl bg-surface-muted border border-border-subtle py-1.5 px-2">
                  <p className="text-[10px] font-semibold text-text-muted">Descartados</p>
                  <p className="text-sm font-black text-text-main tabular-nums">
                    {data.ingredientDemand?.discarded || 0}
                  </p>
                </div>
              </div>

              {(data.ingredientDemand?.topPending || []).length === 0 ? (
                <p className="text-xs text-text-muted py-3 text-center">
                  No hay solicitudes pendientes de ingredientes faltantes.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {data.ingredientDemand.topPending.slice(0, 4).map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-muted/45 border border-border-subtle text-xs"
                    >
                      <span className="font-bold text-text-main truncate">{req.nombre_ejemplo}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-black text-[11px] tabular-nums shrink-0">
                        {req.total_solicitudes}x
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* =============================================================== */}
          {/* FILA 4: SATISFACCIÓN CSAT/SUS REAL + SALUD DE INGREDIENTES      */}
          {/* =============================================================== */}

          <section className="md:col-span-3 xl:col-span-6 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-text-main flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-500 fill-current shrink-0" />
                  Desglose de Satisfacción y Usabilidad
                </h2>
                <p className="text-xs text-text-muted">
                  Respuestas reales recolectadas en Calculadora, Chef IA y Recetas
                </p>
              </div>
              <a
                href="/admin/opiniones"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors shrink-0"
              >
                <span>Ver historial</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Distribución 1..5 estrellas */}
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-text-muted">
                  Distribución CSAT (1 a 5)
                </p>
                {[...feedbackDist].reverse().map((d) => {
                  const total = Number(d.total) || 0;
                  const pct = Math.round((total / maxFeedbackDist) * 100);
                  return (
                    <div key={d.score} className="flex items-center gap-2 text-xs">
                      <span className="w-8 font-bold text-text-main tabular-nums">{d.score}★</span>
                      <div className="flex-1 h-2 rounded-full bg-surface-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500 transition-all duration-500"
                          style={{ width: `${total > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                      <span className="w-6 text-right font-bold text-text-muted tabular-nums">{total}</span>
                    </div>
                  );
                })}
              </div>

              {/* Por módulo */}
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-text-muted">
                  Por superficie
                </p>
                {(data.feedback?.byContext || []).length === 0 ? (
                  <p className="text-xs text-text-muted rounded-2xl bg-surface-muted/40 border border-dashed border-border-subtle p-4">
                    Aún no hay respuestas registradas. Las encuestas aparecen al usar la Calculadora Nutricional, Chef IA o fichas de recetas.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.feedback.byContext.map((ctx) => (
                      <div
                        key={ctx.context}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-muted/45 border border-border-subtle text-xs"
                      >
                        <span className="font-bold text-text-main">{CONTEXT_LABELS[ctx.context] || ctx.context}</span>
                        <span className="text-text-muted tabular-nums">
                          {ctx.avg_csat}/5 · {ctx.total} resp.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {(data.feedback?.recent || []).length > 0 && (
              <div className="pt-3 border-t border-border-subtle space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-text-muted">
                  Comentarios recientes
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {data.feedback.recent.slice(0, 4).map((fb) => {
                    const recipeLabel = fb.recipe_name || (fb.receta_id ? `Receta #${fb.receta_id}` : null);
                    return (
                      <div
                        key={fb.id}
                        className="rounded-2xl bg-surface-muted/45 border border-border-subtle p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-brand-primary truncate">
                            {CONTEXT_LABELS[fb.context] || fb.context}
                          </span>
                          <span className="font-black text-amber-500 shrink-0">{fb.csat_score}/5 ★</span>
                        </div>
                        {recipeLabel && (
                          <div>
                            {fb.receta_id ? (
                              <a
                                href={`/recipes/${fb.receta_id}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-elevated border border-border-subtle hover:border-brand-primary/50 text-[11px] font-bold text-text-main hover:text-brand-primary transition-colors max-w-full"
                              >
                                <BookOpen className="w-3 h-3 shrink-0 text-sky-500" />
                                <span className="truncate">{recipeLabel}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-elevated border border-border-subtle text-[11px] font-bold text-text-main max-w-full">
                                <Sparkles className="w-3 h-3 shrink-0 text-brand-primary" />
                                <span className="truncate">{recipeLabel}</span>
                              </span>
                            )}
                          </div>
                        )}
                        {fb.comment ? (
                          <p className="text-text-main line-clamp-2">{fb.comment}</p>
                        ) : (
                          <p className="text-text-muted italic text-[11px]">Calificación sin comentario adicional</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          <section className="md:col-span-3 xl:col-span-6 rounded-3xl bg-surface-card border border-border-subtle p-6 shadow-sm flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-text-main flex items-center gap-2">
                  <Apple className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Integridad del Catálogo de Ingredientes
                </h2>
                <p className="text-xs text-text-muted">
                  Cobertura nutricional FAO/INTA/USDA y pesos por unidad del catálogo
                </p>
              </div>
              <a
                href="/admin/ingredient-manager"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-surface-elevated border border-border-subtle hover:border-emerald-500/50 text-[11px] font-bold text-text-main hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors shrink-0"
              >
                <span>Gestionar</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>

            {(data.ingredientAudit?.missingUnitCount > 0 || data.ingredientAudit?.missingMacrosCount > 0) && (
              <a
                href="/admin/ingredient-manager?filter=missing_unit"
                className="rounded-2xl bg-amber-500/10 border border-amber-500/25 hover:border-amber-500/50 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <p className="text-xs font-semibold text-text-main truncate">
                    {data.ingredientAudit?.missingUnitCount > 0
                      ? `${data.ingredientAudit.missingUnitCount} ingredientes por unidad sin peso en gramos`
                      : `${data.ingredientAudit?.missingMacrosCount} ingredientes con macros incompletos`}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-700 dark:text-amber-300 shrink-0 group-hover:translate-x-0.5 transition-transform">
                  <span>Revisar</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              </a>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-surface-muted/50 border border-border-subtle p-3.5">
                <p className="text-[11px] font-semibold text-text-muted">Fichas con Macros Completos</p>
                <p className="text-2xl font-black text-text-main tabular-nums mt-0.5">
                  {data.ingredientAudit?.completenessPct ?? 0}%
                </p>
                <p className="text-[11px] text-text-muted">
                  {data.ingredientAudit?.completeMacrosCount} de {data.ingredientAudit?.totalIngredients} ingredientes
                </p>
              </div>

              <div className="rounded-2xl bg-surface-muted/50 border border-border-subtle p-3.5">
                <p className="text-[11px] font-semibold text-text-muted">Pesos por Unidad Definidos</p>
                <p className="text-2xl font-black text-text-main tabular-nums mt-0.5">
                  {data.ingredientAudit?.unitWeightReadyCount || 0} / {data.ingredientAudit?.unitMeasureTotal || 0}
                </p>
                <p className="text-[11px] text-text-muted">Ingredientes medidos por unidad</p>
              </div>
            </div>

            <div className="pt-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-text-muted mb-3">
                Categorías principales ({data.ingredientAudit?.totalIngredients || 0} registros)
              </p>
              <HorizontalDistributionList
                items={data.ingredientAudit?.topCategories?.slice(0, 5)}
                total={data.ingredientAudit?.totalIngredients || 0}
                barClass="bg-emerald-500"
              />
            </div>
          </section>
        </div>
      )}

      <RecipeAuditDetailModal
        recipe={selectedAuditRecipe}
        onClose={() => setSelectedAuditRecipe(null)}
      />
      <SystemPulseDetailModal
        isOpen={isPulseModalOpen}
        onClose={() => setIsPulseModalOpen(false)}
        overview={data?.overview}
        taxonomiesBreakdown={data?.taxonomiesBreakdown}
        subscriptions={data?.subscriptions}
      />
      <RecipesRankingModal
        isOpen={isRankingModalOpen}
        onClose={() => setIsRankingModalOpen(false)}
        recipes={data?.allRecipesRanking || data?.topRecipes || []}
      />
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <AuthProvider>
      <AdminDashboardContent />
    </AuthProvider>
  );
}
