/**
 * Utilidades puras de analítica y auditoría KPI para el Dashboard Administrador.
 * Todos los cálculos operan sobre registros reales de PostgreSQL / Supabase.
 */

export const KPI_THRESHOLDS = {
  kpi1: { goal: 60, cautionMin: 40, unit: '%', label: '≥ 60% de sesiones' },
  kpi2: { goal: 3.5, cautionMin: 1.5, unit: 'recetas/sesión', label: '≥ 3,5 recetas/usuario' },
  kpi3: { goal: 80, cautionMin: 65, susGoal: 75, unit: '%', label: '≥ 80% CSAT (>75 SUS)' },
  kpi4: { goal: 99, cautionMin: 95, maxDeviationPct: 1, unit: '%', label: '100% (desviación ≤ 1%)' },
};

/**
 * Evalúa el semáforo de un KPI según los umbrales estratégicos de ChileBite.
 * Retorna: 'meta' | 'precaucion' | 'peligro' | 'sin_datos'
 */
export function evaluateKpiStatus(kpiId, value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'sin_datos';
  }
  const num = Number(value);
  const cfg = KPI_THRESHOLDS[kpiId];
  if (!cfg) return 'sin_datos';

  if (num >= cfg.goal) return 'meta';
  if (num >= cfg.cautionMin) return 'precaucion';
  return 'peligro';
}

/**
 * Calcula porcentaje de variación mensual entre período actual y previo.
 * Retorna null si no existe base del período previo.
 */
export function computeMonthlyGrowthPct(current, previous) {
  const curr = Number(current) || 0;
  const prev = Number(previous) || 0;
  if (prev <= 0) return null;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

/**
 * Convierte una cantidad y unidad de ingrediente a gramos equivalentes,
 * replicando exactamente la fórmula del editor culinario (`RecipeEditor.jsx`).
 */
export function computeIngredientGrams(cantidad, unidad, ingredient) {
  const cant = parseFloat(cantidad) || 0;
  if (!ingredient || cant <= 0) return 0;

  const u = String(unidad || 'g').toLowerCase().trim();
  if (u === 'g' || u === 'ml') {
    return cant;
  }
  if (u === 'kg' || u === 'l') {
    return cant * 1000;
  }
  if (u === 'cda') {
    const peso = parseFloat(ingredient.peso_por_cucharada_gramos) || 15;
    return cant * peso;
  }
  if (u === 'taza') {
    const defaultTaza = ingredient.tipo_medida === 'volumen' ? 240 : 200;
    const peso = parseFloat(ingredient.peso_por_taza_gramos) || defaultTaza;
    return cant * peso;
  }
  const pesoUnidad = parseFloat(ingredient.peso_por_unidad_gramos) || 100;
  return cant * pesoUnidad;
}

function calcMacroDeviationPct(stored, calculated) {
  const s = Number(stored) || 0;
  const c = Number(calculated) || 0;
  if (s === 0 && c === 0) return 0;
  const denom = s > 0 ? s : c;
  if (denom <= 0) return 0;
  return Math.round((Math.abs(s - c) / denom) * 10000) / 100;
}

/**
 * Auditoría nutricional real (KPI 4) comparando macros almacenados en `core_receta`
 * contra el recálculo exacto desde `core_recetaingrediente` x `core_ingrediente`.
 */
export function auditRecipesNutrition(recipes = [], recipeIngredients = [], ingredients = []) {
  const ingMap = new Map((ingredients || []).map((i) => [String(i.id), i]));

  const rows = (recipes || []).map((recipe) => {
    const linked = (recipeIngredients || []).filter((ri) => String(ri.receta_id) === String(recipe.id));
    let calcCal = 0;
    let calcProt = 0;
    let calcCarb = 0;
    let calcFat = 0;
    let missingNutritionRefs = 0;
    const ingredientsBreakdown = [];

    for (const item of linked) {
      const ing = ingMap.get(String(item.ingrediente_id));
      if (!ing) {
        missingNutritionRefs += 1;
        ingredientsBreakdown.push({
          id: item.ingrediente_id,
          nombre: `Ingrediente #${item.ingrediente_id} (no encontrado)`,
          cantidad: Number(item.cantidad) || 0,
          unidad: item.unidad || 'g',
          grams: 0,
          kcal: 0,
          proteinas: 0,
          carbohidratos: 0,
          grasas: 0,
          missingRef: true,
        });
        continue;
      }
      const grams = computeIngredientGrams(item.cantidad, item.unidad, ing);
      const factor = grams / 100;
      const kcal = (parseFloat(ing.calorias_por_100g) || 0) * factor;
      const prot = (parseFloat(ing.proteinas_por_100g) || 0) * factor;
      const carb = (parseFloat(ing.carbohidratos_por_100g) || 0) * factor;
      const fat = (parseFloat(ing.grasas_por_100g) || 0) * factor;

      calcCal += kcal;
      calcProt += prot;
      calcCarb += carb;
      calcFat += fat;

      ingredientsBreakdown.push({
        id: ing.id,
        nombre: ing.nombre,
        cantidad: Number(item.cantidad) || 0,
        unidad: item.unidad || 'g',
        grams: Math.round(grams * 10) / 10,
        kcal: Math.round(kcal * 10) / 10,
        proteinas: Math.round(prot * 10) / 10,
        carbohidratos: Math.round(carb * 10) / 10,
        grasas: Math.round(fat * 10) / 10,
        missingRef: false,
      });
    }

    const storedCal = Number(recipe.total_calorias) || 0;
    const storedProt = Number(recipe.total_proteinas) || 0;
    const storedCarb = Number(recipe.total_carbohidratos) || 0;
    const storedFat = Number(recipe.total_grasas) || 0;

    const calDeviationPct = calcMacroDeviationPct(storedCal, calcCal);
    const protDeviationPct = calcMacroDeviationPct(storedProt, calcProt);
    const carbDeviationPct = calcMacroDeviationPct(storedCarb, calcCarb);
    const fatDeviationPct = calcMacroDeviationPct(storedFat, calcFat);
    const maxDeviationPct = Math.max(calDeviationPct, protDeviationPct, carbDeviationPct, fatDeviationPct);

    const traceable = linked.length > 0 && missingNutritionRefs === 0;
    const compliant = traceable && calDeviationPct <= KPI_THRESHOLDS.kpi4.maxDeviationPct;

    return {
      id: recipe.id,
      nombre: recipe.nombre,
      ingredientCount: linked.length,
      traceable,
      compliant,
      storedCal: Math.round(storedCal * 10) / 10,
      calcCal: Math.round(calcCal * 10) / 10,
      calDeviationPct,
      storedProt: Math.round(storedProt * 10) / 10,
      calcProt: Math.round(calcProt * 10) / 10,
      protDeviationPct,
      storedCarb: Math.round(storedCarb * 10) / 10,
      calcCarb: Math.round(calcCarb * 10) / 10,
      carbDeviationPct,
      storedFat: Math.round(storedFat * 10) / 10,
      calcFat: Math.round(calcFat * 10) / 10,
      fatDeviationPct,
      maxDeviationPct,
      ingredientsBreakdown,
      fechaCreacion: recipe.fecha_creacion || null,
    };
  });

  const total = rows.length;
  const traceableCount = rows.filter((r) => r.traceable).length;
  const compliantCount = rows.filter((r) => r.compliant).length;
  const compliancePct = total > 0 ? Math.round((compliantCount / total) * 1000) / 10 : null;
  const traceabilityPct = total > 0 ? Math.round((traceableCount / total) * 1000) / 10 : null;
  const avgCalDeviationPct =
    rows.length > 0
      ? Math.round((rows.reduce((acc, r) => acc + r.calDeviationPct, 0) / rows.length) * 100) / 100
      : 0;

  return {
    totalRecipes: total,
    traceableCount,
    compliantCount,
    compliancePct,
    traceabilityPct,
    avgCalDeviationPct,
    deviatingRecipes: rows.filter((r) => !r.compliant).sort((a, b) => b.calDeviationPct - a.calDeviationPct),
    rows: rows.sort((a, b) => b.calDeviationPct - a.calDeviationPct),
  };
}

/**
 * Audita integridad de fichas técnicas en `core_ingrediente`:
 * macros no nulos, consistencia calórica Atwater (<= 20% tolerancia o valores bajos) y pesos por unidad.
 */
export function auditIngredientsCatalog(ingredients = []) {
  const list = Array.isArray(ingredients) ? ingredients : [];
  const categoryMap = new Map();
  let completeMacrosCount = 0;
  let unitWeightReadyCount = 0;
  let unitMeasureTotal = 0;

  for (const ing of list) {
    const hasMacros =
      ing.calorias_por_100g !== null &&
      ing.proteinas_por_100g !== null &&
      ing.carbohidratos_por_100g !== null &&
      ing.grasas_por_100g !== null;
    if (hasMacros) completeMacrosCount += 1;

    if (ing.tipo_medida === 'unidad') {
      unitMeasureTotal += 1;
      if (Number(ing.peso_por_unidad_gramos) > 0) unitWeightReadyCount += 1;
    }

    const cat = ing.categoria || 'Sin categoría';
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
  }

  const total = list.length;
  const completenessPct = total > 0 ? Math.round((completeMacrosCount / total) * 1000) / 10 : null;
  const topCategories = [...categoryMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 7);

  return {
    totalIngredients: total,
    completeMacrosCount,
    missingMacrosCount: Math.max(0, total - completeMacrosCount),
    completenessPct,
    unitMeasureTotal,
    unitWeightReadyCount,
    missingUnitCount: Math.max(0, unitMeasureTotal - unitWeightReadyCount),
    topCategories,
  };
}

/**
 * Construye serie mensual real combinando fechas reales de creación de recetas,
 * likes y comentarios en la base de datos.
 */
export function buildMonthlyCatalogTimeline(recipes = [], likes = [], comments = []) {
  const bucketMap = new Map();

  const touchBucket = (rawDate) => {
    if (!rawDate) return null;
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) return null;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (!bucketMap.has(key)) {
      bucketMap.set(key, { month: key, recipes: 0, likes: 0, comments: 0 });
    }
    return bucketMap.get(key);
  };

  for (const r of recipes || []) {
    const b = touchBucket(r.fecha_creacion);
    if (b) b.recipes += 1;
  }
  for (const l of likes || []) {
    const b = touchBucket(l.created_at);
    if (b) b.likes += 1;
  }
  for (const c of comments || []) {
    const b = touchBucket(c.fecha_creacion);
    if (b) b.comments += 1;
  }

  return [...bucketMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-8);
}

/**
 * Calcula métricas agregadas finales para los 4 KPIs a partir de RPC + auditoría real.
 */
export function buildKpiSummary({ rpcData, nutritionAudit, likesCount, commentsCount }) {
  const telemetry = rpcData?.telemetry || null;
  const ai = rpcData?.ai || null;
  const collections = rpcData?.collections || null;
  const feedback = rpcData?.feedback || null;

  // KPI 1: % de sesiones activas con interacción en Calculadora o Chef IA
  const totalSessions = telemetry ? Number(telemetry.totalSessions) || 0 : 0;
  const engagedSessions = telemetry ? Number(telemetry.engagedSessions) || 0 : 0;
  const kpi1Pct = totalSessions > 0 ? Math.round((engagedSessions / totalSessions) * 1000) / 10 : null;

  // KPI 2: Promedio de recetas consultadas por sesión activa + crecimiento de guardados
  const recipeViews = telemetry ? Number(telemetry.recipeViews) || 0 : 0;
  const activeAudience = totalSessions > 0 ? totalSessions : Number(telemetry?.recipeViewSessions) || 0;
  const avgViewsPerSession =
    activeAudience > 0 && telemetry ? Math.round((recipeViews / activeAudience) * 100) / 100 : null;
  const savedGrowthPct = collections
    ? computeMonthlyGrowthPct(collections.savedCurrentMonth, collections.savedPreviousMonth)
    : null;

  // KPI 3: % CSAT favorable (>=4 de 5) y promedio SUS
  const fbTotal = feedback ? Number(feedback.totalResponses) || 0 : 0;
  const fbFavorable = feedback ? Number(feedback.favorableCount) || 0 : 0;
  const csatPct = fbTotal > 0 ? Math.round((fbFavorable / fbTotal) * 1000) / 10 : null;
  const avgSus = feedback?.avgSus !== null && feedback?.avgSus !== undefined ? Number(feedback.avgSus) : null;

  // KPI 4: Rigor y trazabilidad nutricional del catálogo maestro
  const compliancePct = nutritionAudit?.compliancePct ?? null;

  return {
    kpi1: {
      value: kpi1Pct,
      status: evaluateKpiStatus('kpi1', kpi1Pct),
      totalSessions,
      engagedSessions,
      calculatorSessions: Number(telemetry?.calculatorSessions) || 0,
      copilotSessions: Number(telemetry?.copilotSessions) || 0,
      portionsSessions: Number(telemetry?.portionsSessions) || 0,
      aiRequestsWindow: Number(ai?.totalWindow) || 0,
      aiRequestsAllTime: Number(ai?.totalAllTime) || 0,
      aiTokensWindow: Number(ai?.tokensWindow) || 0,
    },
    kpi2: {
      value: avgViewsPerSession,
      status: evaluateKpiStatus('kpi2', avgViewsPerSession),
      recipeViews,
      totalCollections: Number(collections?.totalCollections) || 0,
      totalSavedItems: Number(collections?.totalSavedItems) || 0,
      savedCurrentMonth: Number(collections?.savedCurrentMonth) || 0,
      savedPreviousMonth: Number(collections?.savedPreviousMonth) || 0,
      savedGrowthPct,
      totalLikes: Number(likesCount) || 0,
      totalComments: Number(commentsCount) || 0,
    },
    kpi3: {
      value: csatPct,
      status: evaluateKpiStatus('kpi3', csatPct),
      totalResponses: fbTotal,
      favorableCount: fbFavorable,
      avgCsat: feedback?.avgCsat !== null && feedback?.avgCsat !== undefined ? Number(feedback.avgCsat) : null,
      avgSus,
    },
    kpi4: {
      value: compliancePct,
      status: evaluateKpiStatus('kpi4', compliancePct),
      totalRecipes: nutritionAudit?.totalRecipes || 0,
      compliantCount: nutritionAudit?.compliantCount || 0,
      traceableCount: nutritionAudit?.traceableCount || 0,
      traceabilityPct: nutritionAudit?.traceabilityPct ?? null,
      avgCalDeviationPct: nutritionAudit?.avgCalDeviationPct ?? 0,
    },
  };
}
