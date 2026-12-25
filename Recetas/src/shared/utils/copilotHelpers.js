/**
 * Utilidades compartidas para el asistente Chef IA (backend y frontend).
 * Centraliza mensajes controlados, normalización de ingredientes,
 * emparejamiento semántico con la base de datos y parsing seguro de JSON.
 */

export const COPILOT_MESSAGES = {
  LOAD_ERROR:
    'Disculpa, no pude cargar la información en este momento. Por favor, intenta nuevamente.',
  NETWORK_ERROR:
    'Disculpa, no pude conectarme para cargar la información. Verifica tu conexión e intenta nuevamente.',
  TIMEOUT_ERROR:
    'La respuesta tardó más de lo esperado y no pude cargar la información. Por favor, intenta de nuevo.',
  HIGH_DEMAND:
    'El asistente de IA está experimentando alta demanda temporal. Por favor, intenta de nuevo en unos segundos.',
  AUTH_MISSING:
    'Tu sesión no está activa. Inicia sesión para conversar con el Chef IA.',
  AUTH_INVALID:
    'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.',
  SAFETY_BLOCK:
    'Disculpa, no puedo responder a esa consulta. Intenta preguntarme sobre recetas, ingredientes o nutrición.',
  INVALID_INPUT:
    'Por favor, escribe un mensaje o ingrediente para poder ayudarte.',
  RECIPE_LOAD_ERROR:
    'Disculpa, no pude cargar la información de la receta en este momento. Por favor, intenta nuevamente.',
};

export function formatMissingIngredientsMessage(missingNames = [], { partialLoaded = false } = {}) {
  const uniqueNames = [...new Set(missingNames.map((n) => String(n || '').trim()).filter(Boolean))];

  if (uniqueNames.length === 0) {
    return COPILOT_MESSAGES.LOAD_ERROR;
  }

  if (uniqueNames.length === 1) {
    const base = `Lo lamento, no tenemos el ingrediente "${uniqueNames[0]}" en nuestra base de datos por ahora, pero lo agregaremos en próximas actualizaciones.`;
    return partialLoaded
      ? `${base} Los demás ingredientes de la receta sí se cargaron en tu calculadora.`
      : base;
  }

  const list = uniqueNames.join(', ');
  const base = `Lo lamento, aún no tenemos estos ingredientes en nuestra base de datos (${list}), pero los agregaremos en próximas actualizaciones.`;
  return partialLoaded
    ? `${base} Los demás ingredientes de la receta sí se cargaron en tu calculadora.`
    : base;
}

const ALLOWED_CONTROLLED_MESSAGES = new Set(Object.values(COPILOT_MESSAGES));

export function isMissingIngredientNotice(msg = '') {
  const normalized = String(msg || '').trim().replace(/\s+/g, ' ');
  return /^(?:Lo lamento|Lo siento|Disculpa),? (?:aún |por ahora |actualmente )?(?:no tenemos|no contamos con|no disponemos de)\b/i.test(
    normalized
  );
}

function isKnownControlledMessage(msg = '') {
  const clean = String(msg || '').trim();
  if (!clean) return false;
  if (ALLOWED_CONTROLLED_MESSAGES.has(clean)) return true;
  if (isMissingIngredientNotice(clean)) return true;
  if (/^Has alcanzado (tu|el) límite /i.test(clean)) return true;
  return false;
}

export function extractMissingIngredientNamesFromNotice(msg = '') {
  const text = String(msg || '').trim();
  if (!text) return [];

  const quotedMatches = [...text.matchAll(/"([^"]{2,60})"/g)].map((m) => m[1].trim());
  if (quotedMatches.length > 0) return [...new Set(quotedMatches)];

  const parenMatch = text.match(/base de datos\s*\(([^)]{2,120})\)/i);
  if (parenMatch) {
    return parenMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const lower = text.toLowerCase();
  const anchorIdx = lower.indexOf('no tenemos');
  if (anchorIdx !== -1) {
    let slice = text.slice(anchorIdx + 'no tenemos'.length).trim();
    if (/^el ingrediente\b/i.test(slice)) {
      slice = slice.slice('el ingrediente'.length).trim();
    }
    const stopMarkers = [' en nuestra base', ' por ahora', ' aún', '.', ',', '\n'];
    let endIdx = slice.length;
    const sliceLower = slice.toLowerCase();
    for (const marker of stopMarkers) {
      const idx = sliceLower.indexOf(marker);
      if (idx !== -1 && idx < endIdx) {
        endIdx = idx;
      }
    }
    const candidate = slice
      .slice(0, Math.min(endIdx, 50))
      .replace(/^["'¿]+|["'?]+$/g, '')
      .trim();
    if (candidate.length >= 2) {
      return [candidate];
    }
  }

  return [];
}

/**
 * Convierte cualquier mensaje de error técnico o desconocido en un mensaje controlado y amigable.
 * Usa lista blanca estricta para garantizar que ningún error técnico exacto llegue al usuario.
 */
export function sanitizeCopilotErrorMessage(rawMessage, status = 0) {
  const msg = typeof rawMessage === 'string' ? rawMessage.trim() : '';

  if (status === 401) {
    return COPILOT_MESSAGES.AUTH_INVALID;
  }
  if (status === 408 || status === 504) {
    return COPILOT_MESSAGES.TIMEOUT_ERROR;
  }
  if (status === 429 || status === 503) {
    if (isKnownControlledMessage(msg)) {
      return msg;
    }
    return status === 429 ? COPILOT_MESSAGES.HIGH_DEMAND : COPILOT_MESSAGES.LOAD_ERROR;
  }

  if (isKnownControlledMessage(msg)) {
    return msg;
  }

  if (/timeout|timeouterror|aborterror|aborted/i.test(msg)) {
    return COPILOT_MESSAGES.TIMEOUT_ERROR;
  }

  if (/failed\s+to\s+fetch|networkerror|load\s+failed|network\s+request\s+failed|econn|enotfound/i.test(msg)) {
    return COPILOT_MESSAGES.NETWORK_ERROR;
  }

  return COPILOT_MESSAGES.LOAD_ERROR;
}

export function normalizeText(text = '') {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const INGREDIENT_STOP_WORDS = new Set([
  'de', 'en', 'con', 'para', 'al', 'del', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o',
  'el', 'la', 'lo', 'su', 'sus', 'por', 'sin', 'sobre', 'entre', 'hacia',
  'cortada', 'cortado', 'cortadas', 'cortados', 'tiras', 'trozo', 'trozos',
  'mediana', 'mediano', 'medianas', 'medianos', 'entero', 'entera', 'enteros', 'enteras',
  'rayado', 'rallado', 'rallada', 'picado', 'picada', 'picados', 'picadas',
  'cocido', 'cocida', 'crudo', 'cruda', 'fresco', 'fresca', 'molido', 'molida',
  'grado', '1', '2', '3', '4', 'a',
]);

export const CHAT_STOP_WORDS = new Set([
  ...INGREDIENT_STOP_WORDS,
  'hola', 'buenas', 'dias', 'tardes', 'noches', 'como', 'estas', 'quiero', 'queria',
  'puedo', 'podria', 'puedes', 'cocinar', 'preparar', 'hacer', 'comer', 'almorzar',
  'cenar', 'desayunar', 'desayuno', 'almuerzo', 'cena', 'once', 'colacion', 'snack',
  'receta', 'recetas', 'plato', 'platos', 'comida', 'algo', 'rico', 'saludable',
  'facil', 'rapido', 'rapida', 'bajo', 'baja', 'alto', 'alta', 'calorias', 'macros',
  'proteina', 'proteinas', 'carbohidratos', 'grasas', 'tengo', 'refri', 'refrigerador',
  'dame', 'sugiere', 'sugiereme', 'recomienda', 'recomiendame', 'favor', 'gracias',
  'que', 'cual', 'cuales', 'cuanto', 'cuantos', 'tiene', 'tienen', 'hoy', 'dia',
  'mas', 'menos', 'muy', 'bien', 'solo', 'solamente', 'usar', 'usando', 'opcion', 'opciones',
]);

export function cleanIngredientQuery(name = '') {
  return normalizeText(String(name).replace(/\(.*?\)/g, ''))
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractIngredientWords(name = '', { forChat = false } = {}) {
  const stopSet = forChat ? CHAT_STOP_WORDS : INGREDIENT_STOP_WORDS;
  const cleaned = cleanIngredientQuery(name);
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !stopSet.has(w));
}

function getSpanishWordForms(word = '') {
  const forms = new Set([word]);
  if (word.length > 4 && word.endsWith('ces')) {
    forms.add(`${word.slice(0, -3)}z`);
  }
  if (word.length > 3 && word.endsWith('s')) {
    forms.add(word.slice(0, -1));
  }
  if (word.length > 4 && word.endsWith('es')) {
    forms.add(word.slice(0, -2));
  }
  return forms;
}

/**
 * Busca la mejor coincidencia semántica de un ingrediente dentro de una lista de candidatos de `core_ingrediente`.
 * Exige coincidencia por palabra completa o raíz singular/plural para evitar falsos positivos (ej. "sal" -> "salmón", "papa" -> "papaya").
 */
function isAlphaNumBoundaryChar(ch) {
  if (!ch) return false;
  return /[a-z0-9_áéíóúñ]/i.test(ch);
}

function containsWholePhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  let fromIndex = 0;
  while (fromIndex <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, fromIndex);
    if (idx === -1) return false;
    const before = idx > 0 ? haystack[idx - 1] : '';
    const after = idx + needle.length < haystack.length ? haystack[idx + needle.length] : '';
    if (!isAlphaNumBoundaryChar(before) && !isAlphaNumBoundaryChar(after)) {
      return true;
    }
    fromIndex = idx + 1;
  }
  return false;
}

export function findBestIngredientMatch(queryName, candidates = []) {
  if (!queryName || !Array.isArray(candidates) || candidates.length === 0) return null;

  const cleanedLower = cleanIngredientQuery(queryName);
  if (!cleanedLower) return null;

  const queryWords = extractIngredientWords(queryName);
  const effectiveWords = queryWords.length > 0 ? queryWords : cleanedLower.split(/\s+/);
  const effectiveFormSets = effectiveWords.map(getSpanishWordForms);

  const scored = [];
  for (const cand of candidates) {
    if (!cand?.nombre) continue;
    const candLower = cleanIngredientQuery(cand.nombre);
    if (!candLower) continue;

    const candWords = candLower.split(/\s+/);
    const candContentWords = extractIngredientWords(cand.nombre);
    const effectiveCandWords = candContentWords.length > 0 ? candContentWords : candWords;
    const candFormSets = effectiveCandWords.map(getSpanishWordForms);

    let matchedWordCount = 0;
    let wordScore = 0;

    for (let i = 0; i < effectiveWords.length; i++) {
      const qForms = effectiveFormSets[i];
      const matchesWord = candFormSets.some((cForms) => {
        for (const qf of qForms) {
          if (cForms.has(qf)) return true;
        }
        return false;
      });

      if (matchesWord) {
        matchedWordCount += 1;
        wordScore += i === 0 ? 120 : 80;
      }
    }

    if (matchedWordCount === 0) continue;

    // Evitar coincidencias parciales engañosas (ej. "leche de almendras" -> "leche descremada")
    const isStrongMatch =
      matchedWordCount === effectiveWords.length ||
      matchedWordCount === effectiveCandWords.length ||
      matchedWordCount >= 2;
    if (!isStrongMatch) continue;

    let score = wordScore;
    if (candLower === cleanedLower) {
      score += 1000;
    } else if (candLower.startsWith(`${cleanedLower} `) || candLower === cleanedLower) {
      score += 500;
    } else if (containsWholePhrase(candLower, cleanedLower)) {
      score += 300;
    }

    if (matchedWordCount === effectiveWords.length) {
      score += 200;
    }

    scored.push({ cand, score, len: candLower.length });
  }

  if (scored.length === 0) return null;

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.len - b.len;
  });

  return scored[0].cand;
}

/**
 * Escapa saltos de línea o tabulaciones literales dentro de strings JSON sin alterar los ya escapados.
 */
function escapeLiteralControlCharsInJsonStrings(jsonStr) {
  let result = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const ch = jsonStr[i];

    if (escaped) {
      result += ch;
      escaped = false;
      continue;
    }

    if (ch === '\\' && inString) {
      result += ch;
      escaped = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      result += ch;
      continue;
    }

    if (inString) {
      if (ch === '\n') {
        result += '\\n';
        continue;
      }
      if (ch === '\r') {
        result += '\\r';
        continue;
      }
      if (ch === '\t') {
        result += '\\t';
        continue;
      }
    }

    result += ch;
  }

  return result;
}

/**
 * Intenta parsear texto JSON devuelto por un LLM tolerando bloques markdown,
 * comas finales o caracteres de control sin escapar.
 */
export function parseGeminiJson(rawText) {
  if (typeof rawText !== 'string') return null;

  let cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return null;

  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Continuar con extracción y reparación tolerante
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  const sliced = cleaned.slice(firstBrace, lastBrace + 1);
  const candidatesToTry = [
    sliced,
    sliced.replace(/,\s*([\]}])/g, '$1'),
    escapeLiteralControlCharsInJsonStrings(sliced).replace(/,\s*([\]}])/g, '$1'),
  ];

  for (const candidate of candidatesToTry) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Probar siguiente estrategia
    }
  }

  return null;
}

/**
 * Valida y normaliza la estructura esperada del payload del Chef IA.
 * Devuelve null si el payload no es utilizable.
 */
export function normalizeCopilotPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  if (raw.tipo === 'opciones' || (Array.isArray(raw.opciones) && raw.opciones.length > 0)) {
    const rawOptions = Array.isArray(raw.opciones) ? raw.opciones : [];
    const validOptions = rawOptions
      .filter((opt) => opt && typeof opt === 'object' && typeof opt.nombre === 'string' && opt.nombre.trim())
      .map((opt) => {
        const rawIngredients = Array.isArray(opt.ingredientes) ? opt.ingredientes : [];
        const ingredientes = rawIngredients
          .filter((ing) => ing && typeof ing === 'object' && typeof ing.nombre === 'string' && ing.nombre.trim())
          .map((ing) => {
            const parsedQty = Number(ing.cantidad ?? ing.gramos);
            return {
              nombre: ing.nombre.trim(),
              cantidad: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 100,
              unidad: typeof ing.unidad === 'string' && ing.unidad.trim() ? ing.unidad.trim() : 'g',
            };
          });

        const rawSteps = Array.isArray(opt.pasos) ? opt.pasos : [];
        const pasos = rawSteps
          .map((step) => (typeof step === 'string' ? step.trim() : ''))
          .filter(Boolean);

        return {
          nombre: opt.nombre.trim(),
          descripcion: typeof opt.descripcion === 'string' ? opt.descripcion.trim() : '',
          ingredientes,
          pasos,
        };
      })
      .filter((opt) => opt.ingredientes.length > 0);

    if (validOptions.length > 0) {
      return {
        tipo: 'opciones',
        opciones: validOptions,
      };
    }

    if (typeof raw.mensaje === 'string' && raw.mensaje.trim()) {
      return {
        tipo: 'texto',
        mensaje: raw.mensaje.trim(),
        ...(raw.esError ? { esError: true } : {}),
      };
    }

    return null;
  }

  if (raw.tipo === 'texto' || typeof raw.mensaje === 'string') {
    const msg = typeof raw.mensaje === 'string' ? raw.mensaje.trim() : '';
    if (!msg) return null;
    const faltantes = Array.isArray(raw.ingredientes_faltantes)
      ? raw.ingredientes_faltantes.map((x) => String(x || '').trim()).filter(Boolean)
      : null;
    return {
      tipo: 'texto',
      mensaje: msg,
      ...(raw.esError ? { esError: true } : {}),
      ...(faltantes && faltantes.length > 0 ? { ingredientes_faltantes: faltantes } : {}),
    };
  }

  return null;
}
