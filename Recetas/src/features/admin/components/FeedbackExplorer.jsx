import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Skeleton } from '@heroui/react';
import { useAuth, AuthProvider } from '@/features/auth/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Search,
  SearchX,
  SmilePlus,
  Star,
} from 'lucide-react';

const CONTEXT_OPTIONS = [
  { id: 'all', label: 'Todas las superficies' },
  { id: 'recipe', label: 'Recetas' },
  { id: 'calculator', label: 'Calculadora' },
  { id: 'copilot', label: 'Chef IA' },
  { id: 'general', label: 'General' },
];

const CONTEXT_LABELS = {
  recipe: 'Recetas',
  calculator: 'Calculadora',
  copilot: 'Chef IA',
  general: 'General',
};

const CONTEXT_BADGE_CLASSES = {
  recipe: 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20',
  calculator: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20',
  copilot: 'bg-brand-primary/10 text-brand-primary border-brand-primary/20',
  general: 'bg-surface-muted text-text-muted border-border-subtle',
};

const PAGE_SIZE = 20;

function formatFeedbackDate(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitialContextFilter() {
  if (typeof window === 'undefined') return 'all';
  const param = new URLSearchParams(window.location.search).get('context');
  return ['recipe', 'calculator', 'copilot', 'general'].includes(param) ? param : 'all';
}

function FeedbackRowsSkeleton() {
  return (
    <div className="rounded-3xl bg-surface-card border border-border-subtle shadow-sm divide-y divide-border-subtle">
      {[1, 2, 3, 4, 5, 6].map((idx) => (
        <div key={idx} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2">
              <Skeleton className="w-20 h-5 rounded-full" />
              <Skeleton className="w-32 h-5 rounded-full" />
              <Skeleton className="w-24 h-3 rounded-md" />
            </div>
            <Skeleton className="w-4/5 h-4 rounded-md" />
          </div>
          <Skeleton className="w-16 h-7 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
  );
}

function FeedbackExplorerSkeleton() {
  return (
    <div className="max-w-[1280px] mx-auto w-full px-4 md:px-8 py-4 md:py-6 space-y-6" aria-busy="true" aria-label="Cargando historial de opiniones">
      <div className="flex items-center gap-3.5">
        <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
        <div className="space-y-2">
          <Skeleton className="w-60 h-7 rounded-xl" />
          <Skeleton className="w-72 h-3.5 rounded-lg" />
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4">
        {[1, 2, 3, 4].map((c) => (
          <Skeleton key={c} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-28 rounded-3xl" />
      <FeedbackRowsSkeleton />
    </div>
  );
}

function FeedbackExplorerContent() {
  const { session, profile, loading } = useAuth();
  const isAdmin = profile?.role === 'admin' || profile?.rol === 'admin';

  const [rows, setRows] = useState([]);
  const [fetching, setFetching] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const [contextFilter, setContextFilter] = useState(getInitialContextFilter);
  const [scoreFilter, setScoreFilter] = useState('all');
  const [onlyWithComment, setOnlyWithComment] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!loading && profile) {
      if (!isAdmin) window.location.href = '/';
    } else if (!loading && !session) {
      window.location.href = '/auth/login';
    }
  }, [profile, session, loading, isAdmin]);

  const loadFeedback = useCallback(async () => {
    if (!session || !isAdmin) return;
    setFetching(true);
    setErrorMsg(null);
    try {
      let res = await supabase
        .from('user_feedback')
        .select('id, context, csat_score, sus_score, comment, receta_id, recipe_name, created_at, core_receta(id, nombre)')
        .order('created_at', { ascending: false })
        .limit(500);

      if (res.error) {
        const msg = String(res.error?.message || '');
        if (
          res.error?.code === '42703' ||
          res.error?.code === 'PGRST204' ||
          res.error?.code === 'PGRST200' ||
          msg.includes('receta_id') ||
          msg.includes('core_receta')
        ) {
          res = await supabase
            .from('user_feedback')
            .select('id, context, csat_score, sus_score, comment, created_at')
            .order('created_at', { ascending: false })
            .limit(500);
        }
      }

      if (res.error) {
        const msg = String(res.error?.message || '');
        if (res.error?.code === '42P01' || res.error?.code === 'PGRST205' || msg.includes('user_feedback')) {
          setErrorMsg('La tabla de opiniones aún no está instalada en Supabase.');
          setRows([]);
          return;
        }
        throw new Error(res.error.message || 'No se pudo cargar el historial de opiniones.');
      }

      setRows(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err.message || 'Error inesperado cargando opiniones.');
    } finally {
      setFetching(false);
    }
  }, [session, isAdmin]);

  useEffect(() => {
    if (!loading && isAdmin && session) {
      loadFeedback();
    }
  }, [loading, isAdmin, session, loadFeedback]);

  const filteredRows = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return rows.filter((row) => {
      if (contextFilter !== 'all' && row.context !== contextFilter) return false;
      if (scoreFilter !== 'all' && Number(row.csat_score) !== Number(scoreFilter)) return false;
      if (onlyWithComment && !(row.comment && row.comment.trim().length > 0)) return false;
      if (query) {
        const commentText = (row.comment || '').toLowerCase();
        const recipeLabel = (row.core_receta?.nombre || row.recipe_name || '').toLowerCase();
        const surfaceLabel = (CONTEXT_LABELS[row.context] || row.context || '').toLowerCase();
        if (!commentText.includes(query) && !recipeLabel.includes(query) && !surfaceLabel.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [rows, contextFilter, scoreFilter, onlyWithComment, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [contextFilter, scoreFilter, onlyWithComment, searchTerm]);

  const metrics = useMemo(() => {
    const base = filteredRows;
    const total = base.length;
    const favorable = base.filter((r) => Number(r.csat_score) >= 4).length;
    const csatPct = total > 0 ? Math.round((favorable / total) * 1000) / 10 : null;
    const csatAvg =
      total > 0
        ? Math.round((base.reduce((acc, r) => acc + (Number(r.csat_score) || 0), 0) / total) * 100) / 100
        : null;
    const susRows = base.filter((r) => r.sus_score !== null && r.sus_score !== undefined);
    const susAvg =
      susRows.length > 0
        ? Math.round((susRows.reduce((acc, r) => acc + Number(r.sus_score), 0) / susRows.length) * 10) / 10
        : null;
    const withCommentCount = base.filter((r) => r.comment && r.comment.trim().length > 0).length;

    const distribution = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: base.filter((r) => Number(r.csat_score) === star).length,
    }));

    return { total, favorable, csatPct, csatAvg, susAvg, susCount: susRows.length, withCommentCount, distribution };
  }, [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const paginatedRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  if (loading) {
    return <FeedbackExplorerSkeleton />;
  }

  return (
    <div className="max-w-[1280px] mx-auto w-full px-4 md:px-8 py-4 md:py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <a
            href="/admin/dashboard"
            className="flex items-center justify-center w-11 h-11 rounded-2xl bg-surface-card border border-border-subtle text-text-main hover:text-brand-primary hover:border-brand-primary/40 transition-all shadow-sm"
            aria-label="Volver al Dashboard"
          >
            <ArrowLeft className="w-5 h-5" />
          </a>
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-text-main tracking-tight flex items-center gap-2.5">
              <SmilePlus className="w-7 h-7 text-brand-primary shrink-0" />
              Opiniones y Usabilidad
            </h1>
            <p className="text-text-muted text-xs md:text-sm mt-0.5">
              Historial completo de satisfacción y usabilidad · Hasta 500 registros más recientes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadFeedback}
          disabled={fetching}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-surface-card border border-border-subtle text-xs font-extrabold text-text-main hover:border-brand-primary/40 hover:text-brand-primary transition-all shadow-sm disabled:opacity-60 cursor-pointer self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${fetching ? 'animate-spin' : ''}`} />
          <span>{fetching ? 'Actualizando...' : 'Actualizar'}</span>
        </button>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4">
        <div className="p-4 rounded-2xl bg-surface-card border border-border-subtle shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Respuestas (filtro)</p>
          <p className="text-2xl font-black text-text-main tabular-nums mt-1">
            {metrics.total}
            <span className="text-xs font-semibold text-text-muted ml-1.5">de {rows.length}</span>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-surface-card border border-border-subtle shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Satisfacción CSAT (4-5★)</p>
          <p className="text-2xl font-black text-text-main tabular-nums mt-1">
            {metrics.csatPct !== null ? `${metrics.csatPct}%` : '—'}
            {metrics.csatAvg !== null && (
              <span className="text-xs font-semibold text-text-muted ml-1.5">({metrics.csatAvg}/5)</span>
            )}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-surface-card border border-border-subtle shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Escala SUS Promedio</p>
          <p className="text-2xl font-black text-text-main tabular-nums mt-1">
            {metrics.susAvg !== null ? `${metrics.susAvg}` : 'Sin datos'}
            {metrics.susCount > 0 && (
              <span className="text-xs font-semibold text-text-muted ml-1.5">({metrics.susCount} enc.)</span>
            )}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-surface-card border border-border-subtle shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Con Comentario</p>
          <p className="text-2xl font-black text-text-main tabular-nums mt-1">{metrics.withCommentCount}</p>
        </div>
      </div>

      {/* Filters & Distribution */}
      <div className="rounded-3xl bg-surface-card border border-border-subtle shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CONTEXT_OPTIONS.map((opt) => {
              const active = contextFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setContextFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-brand-primary text-white shadow-sm'
                      : 'bg-surface-muted/60 text-text-muted hover:text-text-main'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar comentario o receta..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-input border border-border-subtle focus:border-brand-primary outline-none text-xs text-text-main placeholder:text-text-subtle"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyWithComment((prev) => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                onlyWithComment
                  ? 'bg-brand-primary/15 border-brand-primary/40 text-brand-primary'
                  : 'bg-surface-muted/50 border-border-subtle text-text-muted hover:text-text-main'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Solo comentarios</span>
            </button>
          </div>
        </div>

        {/* Clickable Star Distribution */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={() => setScoreFilter('all')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              scoreFilter === 'all'
                ? 'bg-text-main text-surface-card'
                : 'bg-surface-muted/50 text-text-muted hover:text-text-main'
            }`}
          >
            Todas las estrellas ({filteredRows.length})
          </button>
          {metrics.distribution.map((d) => {
            const active = Number(scoreFilter) === d.star;
            return (
              <button
                key={d.star}
                type="button"
                onClick={() => setScoreFilter(active ? 'all' : String(d.star))}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-surface-muted/40 border-border-subtle text-text-main hover:border-amber-500/40'
                }`}
              >
                <span>{d.star}★</span>
                <span className="opacity-75 tabular-nums">({d.count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Results */}
      {errorMsg ? (
        <div className="p-8 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-center text-sm font-semibold text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      ) : fetching && rows.length === 0 ? (
        <FeedbackRowsSkeleton />
      ) : paginatedRows.length === 0 ? (
        <div className="p-16 rounded-3xl bg-surface-card border border-border-subtle text-center text-text-muted flex flex-col items-center gap-3">
          <SearchX className="w-10 h-10 text-text-subtle" />
          <p className="text-sm font-bold text-text-main">No hay valoraciones con estos filtros</p>
          <p className="text-xs text-text-muted">Ajusta la superficie, puntaje o texto buscado para ver más registros.</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-surface-card border border-border-subtle shadow-sm divide-y divide-border-subtle">
          {paginatedRows.map((item) => {
            const recipeTitle = item.core_receta?.nombre || item.recipe_name;
            const contextLabel = CONTEXT_LABELS[item.context] || item.context || 'General';
            const badgeClass = CONTEXT_BADGE_CLASSES[item.context] || CONTEXT_BADGE_CLASSES.general;
            return (
              <div key={item.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-muted/20 transition-colors">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeClass}`}>
                      {contextLabel}
                    </span>

                    {item.receta_id ? (
                      <a
                        href={`/recipes/${item.receta_id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-surface-muted text-text-main hover:text-brand-primary border border-border-subtle transition-colors"
                      >
                        <span className="truncate max-w-[240px]">
                          {recipeTitle || `Receta #${item.receta_id}`}
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : recipeTitle ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-muted text-text-muted border border-border-subtle">
                        {recipeTitle}
                      </span>
                    ) : null}

                    <span className="text-[11px] text-text-subtle">{formatFeedbackDate(item.created_at)}</span>
                  </div>

                  <p className={`text-sm leading-relaxed ${item.comment ? 'text-text-main' : 'text-text-muted italic'}`}>
                    {item.comment?.trim() || 'Valoración numérica sin comentario adicional.'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {item.sus_score !== null && item.sus_score !== undefined && (
                    <span className="px-2.5 py-1 rounded-xl bg-surface-muted border border-border-subtle text-xs font-bold text-text-main tabular-nums">
                      SUS {Number(item.sus_score)}
                    </span>
                  )}
                  <div className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-black text-xs tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>{item.csat_score}/5</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs font-semibold text-text-muted">
            Página <strong className="text-text-main">{currentPage}</strong> de <strong className="text-text-main">{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-2 rounded-xl bg-surface-card border border-border-subtle text-text-main disabled:opacity-40 hover:border-brand-primary/40 transition-colors cursor-pointer"
              aria-label="Página anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-2 rounded-xl bg-surface-card border border-border-subtle text-text-main disabled:opacity-40 hover:border-brand-primary/40 transition-colors cursor-pointer"
              aria-label="Página siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FeedbackExplorer() {
  return (
    <AuthProvider>
      <FeedbackExplorerContent />
    </AuthProvider>
  );
}
