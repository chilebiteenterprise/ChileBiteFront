/**
 * Cliente compartido para llamadas estructuradas a Gemini Flash con:
 * - Timeout explícito por intento (AbortSignal)
 * - Fallback automático entre modelos rápidos (gemini-3.5-flash -> gemini-flash-lite-latest -> gemini-3.5-flash-lite)
 * - Reintentos ante fallos transitorios (429/502/503/504/404/red/timeout/JSON inválido)
 */

export const GEMINI_FAST_MODELS = [
  { id: 'gemini-3.5-flash', thinkingBudget: 0 },
  { id: 'gemini-flash-lite-latest', thinkingBudget: null },
  { id: 'gemini-3.5-flash-lite', thinkingBudget: null },
];

export function getServerEnv(name) {
  return import.meta.env?.[name] || process.env?.[name];
}

function createTimeoutSignal(timeoutMs) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('TimeoutError')), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

function isTimeoutError(err) {
  if (!err) return false;
  return (
    err.name === 'TimeoutError' ||
    err.name === 'AbortError' ||
    /timeout|aborted/i.test(String(err.message || ''))
  );
}

/**
 * Ejecuta una consulta estructurada a Gemini con reintentos, fallback de modelos y validación de payload.
 */
export async function callGeminiStructured({
  apiKey,
  systemPrompt,
  contents,
  responseSchema,
  parsePayload,
  temperature = 0.5,
  maxOutputTokens = 4096,
  timeoutMs = 15000,
  models = GEMINI_FAST_MODELS,
  logTag = '[Gemini API]',
}) {
  let res = null;
  let geminiData = null;
  let parsedPayload = null;
  let safetyBlocked = false;
  let lastError = null;
  let timedOut = false;

  const maxAttempts = Math.max(1, models.length);
  let delay = 800;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const modelCfg = models[Math.min(attempt - 1, models.length - 1)];
    lastError = null;
    geminiData = null;
    parsedPayload = null;
    res = null;
    timedOut = false;

    const generationConfig = {
      response_mime_type: 'application/json',
      temperature: attempt > 1 ? Math.min(0.3, temperature) : temperature,
      maxOutputTokens,
    };

    if (responseSchema) {
      generationConfig.response_schema = responseSchema;
    }
    if (modelCfg.thinkingBudget !== null && modelCfg.thinkingBudget !== undefined) {
      generationConfig.thinkingConfig = { thinkingBudget: modelCfg.thinkingBudget };
    }

    const { signal, cleanup } = createTimeoutSignal(timeoutMs);
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelCfg.id}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig,
          }),
        }
      );

      const rawResponseText = await res.text();
      try {
        geminiData = rawResponseText ? JSON.parse(rawResponseText) : null;
      } catch (parseErr) {
        console.error(`${logTag} Respuesta HTTP no es JSON válido:`, parseErr.message);
        geminiData = null;
      }
    } catch (fetchErr) {
      lastError = fetchErr;
      if (isTimeoutError(fetchErr)) {
        timedOut = true;
        console.warn(`${logTag} Timeout (${timeoutMs}ms) consultando ${modelCfg.id} (intento ${attempt}).`);
      } else {
        console.error(`${logTag} Error de red en ${modelCfg.id}:`, fetchErr);
      }
    } finally {
      cleanup();
    }

    const apiErrMsg = geminiData?.error?.message || '';
    const isModelNotFound =
      res?.status === 404 || /no longer available|not found/i.test(apiErrMsg);
    const isRateLimitOrOverload =
      Boolean(lastError) ||
      !geminiData ||
      res?.status === 429 ||
      res?.status === 503 ||
      res?.status === 502 ||
      res?.status === 504 ||
      /quota|limit|demand|overloaded|unavailable/i.test(apiErrMsg);

    if (res?.ok && geminiData && !geminiData.error) {
      const blockReason = geminiData?.promptFeedback?.blockReason;
      const candidate = geminiData?.candidates?.[0];
      const finishReason = candidate?.finishReason;

      if (
        blockReason ||
        finishReason === 'SAFETY' ||
        finishReason === 'PROHIBITED_CONTENT' ||
        finishReason === 'BLOCKLIST'
      ) {
        safetyBlocked = true;
        break;
      }

      const textResponse = candidate?.content?.parts?.[0]?.text;
      parsedPayload = parsePayload ? parsePayload(textResponse) : textResponse;

      if (parsedPayload) {
        timedOut = false;
        break;
      }

      console.warn(
        `${logTag} JSON inválido o incompleto en intento ${attempt} con ${modelCfg.id} (finishReason: ${finishReason || 'N/A'}).`
      );
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      continue;
    }

    if (!isRateLimitOrOverload && !isModelNotFound) {
      break;
    }

    if (attempt < maxAttempts) {
      console.warn(
        `${logTag} Fallo en ${modelCfg.id} (HTTP ${res?.status || 'ERR'}). Reintentando en ${delay}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2;
    }
  }

  return {
    res,
    geminiData,
    parsedPayload,
    safetyBlocked,
    lastError,
    timedOut,
  };
}
