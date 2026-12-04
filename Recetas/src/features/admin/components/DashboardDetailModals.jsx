import React, { useState } from 'react';
import { Modal } from '@heroui/react';
import {
  X,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe2,
  UtensilsCrossed,
  BookOpen,
  Heart,
  MessageCircle,
  Eye,
  Users,
  Sparkles,
} from 'lucide-react';
import { HorizontalDistributionList } from './DashboardCharts';

function DetailModalShell({ isOpen, onClose, title, subtitle, icon: Icon, iconClass = 'text-brand-primary', footer, children }) {
  return (
    <Modal>
      <Modal.Backdrop
        isOpen={isOpen}
        onOpenChange={(open) => !open && onClose()}
        className="bg-black/60 backdrop-blur-md z-[200]"
      >
        <Modal.Container placement="center" className="p-4 pt-16 md:p-6">
          <Modal.Dialog className="w-full max-w-3xl bg-surface-elevated text-text-main border border-border-subtle rounded-3xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-border-subtle flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                {Icon && (
                  <div className="w-10 h-10 rounded-2xl bg-surface-muted border border-border-subtle flex items-center justify-center shrink-0">
                    <Icon className={`w-5 h-5 ${iconClass}`} />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-text-main truncate">{title}</h3>
                  {subtitle && <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar detalle"
                className="p-2 rounded-xl bg-surface-muted hover:bg-surface-card border border-border-subtle text-text-muted hover:text-text-main transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
              {children}
            </div>

            {footer && (
              <div className="px-6 py-4 border-t border-border-subtle bg-surface-card/60 flex items-center justify-end gap-3 shrink-0">
                {footer}
              </div>
            )}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export function RecipeAuditDetailModal({ recipe, onClose }) {
  const macrosRows = recipe
    ? [
        { label: 'Calorías', unit: 'kcal', stored: recipe.storedCal, calc: recipe.calcCal, dev: recipe.calDeviationPct },
        { label: 'Proteínas', unit: 'g', stored: recipe.storedProt, calc: recipe.calcProt, dev: recipe.protDeviationPct },
        { label: 'Carbohidratos', unit: 'g', stored: recipe.storedCarb, calc: recipe.calcCarb, dev: recipe.carbDeviationPct },
        { label: 'Grasas', unit: 'g', stored: recipe.storedFat, calc: recipe.calcFat, dev: recipe.fatDeviationPct },
      ]
    : [];

  return (
    <DetailModalShell
      isOpen={Boolean(recipe)}
      onClose={onClose}
      title={recipe ? `Auditoría: ${recipe.nombre}` : 'Auditoría Nutricional'}
      subtitle={
        recipe
          ? `${recipe.ingredientCount} ingredientes vinculados · Trazabilidad ${recipe.traceable ? 'completa' : 'incompleta'}`
          : ''
      }
      icon={ShieldCheck}
      iconClass="text-indigo-600 dark:text-indigo-400"
      footer={
        recipe && (
          <>
            <a
              href={`/recipes/${recipe.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-card border border-border-subtle text-xs font-bold text-text-main hover:border-brand-primary/40 transition-colors"
            >
              <span>Ver ficha pública</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={`/admin/recipe-editor?id=${recipe.id}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-hover text-xs font-bold text-white transition-colors shadow-sm"
            >
              <span>{recipe.compliant ? 'Abrir en editor' : 'Corregir receta'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </>
        )
      }
    >
      {recipe && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-card border border-border-subtle p-4">
            <div className="flex items-center gap-2.5">
              {recipe.compliant ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
              )}
              <div>
                <p className="text-sm font-black text-text-main">
                  {recipe.compliant ? 'Cumple tolerancia metodológica (≤ 1%)' : 'Presenta desviación nutricional (> 1%)'}
                </p>
                <p className="text-xs text-text-muted">
                  Desvío calórico: {recipe.calDeviationPct}% · Desvío máximo entre macros: {recipe.maxDeviationPct}%
                </p>
              </div>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-text-muted mb-2.5">
              Comparación de Macronutrientes (Guardado vs Calculado desde Ingredientes)
            </h4>
            <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface-card">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-[11px] font-black uppercase text-text-muted bg-surface-muted/40">
                    <th className="py-2.5 px-3">Macronutriente</th>
                    <th className="py-2.5 px-3 text-right">Guardado</th>
                    <th className="py-2.5 px-3 text-right">Calculado</th>
                    <th className="py-2.5 px-3 text-right">Desviación</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {macrosRows.map((m) => (
                    <tr key={m.label}>
                      <td className="py-2.5 px-3 font-bold text-text-main">{m.label}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-text-main">
                        {m.stored} {m.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-text-muted">
                        {m.calc} {m.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                            m.dev <= 1
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/15 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {m.dev}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-text-muted mb-2.5">
              Desglose de Ingredientes Vinculados ({recipe.ingredientsBreakdown?.length || 0})
            </h4>
            <div className="overflow-x-auto rounded-2xl border border-border-subtle bg-surface-card">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border-subtle text-[11px] font-black uppercase text-text-muted bg-surface-muted/40">
                    <th className="py-2.5 px-3">Ingrediente</th>
                    <th className="py-2.5 px-3 text-right">Medida</th>
                    <th className="py-2.5 px-3 text-right">Equiv. (g)</th>
                    <th className="py-2.5 px-3 text-right">Aporte</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {(recipe.ingredientsBreakdown || []).map((ing, idx) => (
                    <tr key={`${ing.id}-${idx}`}>
                      <td className="py-2 px-3 font-semibold text-text-main">
                        {ing.nombre}
                      </td>
                      <td className="py-2 px-3 text-right text-text-muted tabular-nums">
                        {ing.cantidad} {ing.unidad}
                      </td>
                      <td className="py-2 px-3 text-right text-text-muted tabular-nums">
                        {ing.grams} g
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-text-main tabular-nums">
                        {ing.kcal} kcal
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </DetailModalShell>
  );
}

export function SystemPulseDetailModal({ isOpen, onClose, overview, taxonomiesBreakdown, subscriptions }) {
  return (
    <DetailModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Detalle del Catálogo y Taxonomías"
      subtitle="Distribución real de países, tipos de plato, cuentas y suscripciones"
      icon={Globe2}
      iconClass="text-brand-primary"
      footer={
        <a
          href="/admin/taxonomy-manager"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-hover text-xs font-bold text-white transition-colors shadow-sm"
        >
          <span>Gestionar clasificaciones</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-3">
          <span className="text-[11px] font-semibold text-text-muted flex items-center gap-1">
            <Globe2 className="w-3 h-3" /> Países
          </span>
          <p className="text-xl font-black text-text-main tabular-nums mt-0.5">{overview?.totalCountries || 0}</p>
        </div>
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-3">
          <span className="text-[11px] font-semibold text-text-muted flex items-center gap-1">
            <UtensilsCrossed className="w-3 h-3" /> Tipos de Plato
          </span>
          <p className="text-xl font-black text-text-main tabular-nums mt-0.5">{overview?.totalDishTypes || 0}</p>
        </div>
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-3">
          <span className="text-[11px] font-semibold text-text-muted flex items-center gap-1">
            <Users className="w-3 h-3" /> Admins
          </span>
          <p className="text-xl font-black text-text-main tabular-nums mt-0.5">{overview?.adminProfiles || 0}</p>
        </div>
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-3">
          <span className="text-[11px] font-semibold text-text-muted flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Planes Activos
          </span>
          <p className="text-xl font-black text-text-main tabular-nums mt-0.5">
            {(subscriptions?.activeAiPro || 0) + (subscriptions?.activeLocaleMarketplace || 0)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-surface-card border border-border-subtle p-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-text-muted mb-3">
            Recetas por País de Origen
          </h4>
          <HorizontalDistributionList
            items={taxonomiesBreakdown?.byCountry}
            total={overview?.totalRecipes || 0}
            barClass="bg-sky-500"
            emptyText="Sin países asignados"
          />
        </div>

        <div className="rounded-2xl bg-surface-card border border-border-subtle p-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-text-muted mb-3">
            Recetas por Tipo de Plato
          </h4>
          <HorizontalDistributionList
            items={taxonomiesBreakdown?.byDishType}
            total={overview?.totalRecipes || 0}
            barClass="bg-brand-primary"
            emptyText="Sin tipos asignados"
          />
        </div>
      </div>
    </DetailModalShell>
  );
}

export function RecipesRankingModal({ isOpen, onClose, recipes = [] }) {
  const [sortBy, setSortBy] = useState('score');

  const sorted = [...(recipes || [])].sort((a, b) => (b[sortBy] || 0) - (a[sortBy] || 0));

  return (
    <DetailModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={`Ranking Completo de Recetas (${sorted.length})`}
      subtitle="Interacción real acumulada en el catálogo"
      icon={BookOpen}
      iconClass="text-sky-500"
      footer={
        <a
          href="/recipes"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-hover text-xs font-bold text-white transition-colors shadow-sm"
        >
          <span>Ir al recetario</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-text-muted">Ordenar por:</span>
        {[
          { id: 'score', label: 'Relevancia' },
          { id: 'views', label: 'Vistas' },
          { id: 'likes', label: 'Likes' },
          { id: 'comments', label: 'Comentarios' },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSortBy(opt.id)}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              sortBy === opt.id
                ? 'bg-brand-primary text-white'
                : 'bg-surface-card border border-border-subtle text-text-muted hover:text-text-main'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {sorted.map((r, idx) => (
          <a
            key={r.id}
            href={`/recipes/${r.id}`}
            className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-surface-card hover:bg-surface-muted border border-border-subtle transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-brand-primary/15 text-brand-primary text-xs font-black flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-text-main truncate">{r.nombre}</p>
                <p className="text-xs text-text-muted truncate">{r.tipoPlato} · {r.pais}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold text-text-muted shrink-0 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-sky-500" /> {r.views}
              </span>
              <span className="inline-flex items-center gap-1 text-rose-500">
                <Heart className="w-3.5 h-3.5 fill-current" /> {r.likes}
              </span>
              <span className="inline-flex items-center gap-1 text-indigo-500">
                <MessageCircle className="w-3.5 h-3.5" /> {r.comments}
              </span>
            </div>
          </a>
        ))}
      </div>
    </DetailModalShell>
  );
}
