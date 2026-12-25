import crypto from 'node:crypto';

/**
 * Servicio oficial de integración con Transbank Webpay Plus REST v1.2
 * - Entorno de Integración (por defecto, sin RUT de empresa): https://webpay3gint.transbank.cl
 * - Entorno de Producción: https://webpay3g.transbank.cl
 *
 * Cumplimiento PCI-DSS SAQ-A: ChileBite jamás recibe ni procesa datos de tarjetas.
 */

export const WEBPAY_INTEGRATION_HOST = 'https://webpay3gint.transbank.cl';
export const WEBPAY_PRODUCTION_HOST = 'https://webpay3g.transbank.cl';

// Credenciales públicas oficiales de Transbank para Webpay Plus REST en Integración
export const TBK_INTEGRATION_COMMERCE_CODE = '597055555532';
export const TBK_INTEGRATION_API_KEY =
  '579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C';

/**
 * Cálculo de costos unitarios para precios accesibles:
 * - 150 consultas mensuales en Gemini Flash (~1.300 tokens/consulta = ~195k tokens/mes)
 *   tienen un costo de API de ~$40 CLP + ~$15 CLP comisión Webpay = ~$55 CLP de costo real.
 * - Un precio de $1.000 CLP/mes para Chef IA es sumamente accesible y rentable (>90% margen).
 * - Un precio de $2.990 CLP/mes para Local Marketplace permite que cualquier feriante o local se sume.
 */
export const CHILEBITE_PLANS = {
  ai_pro: {
    id: 'ai_pro',
    name: 'Suscripción Chef IA — Mensual',
    shortName: 'Suscripción Chef IA',
    amount: 1000,
    currency: 'CLP',
    durationDays: 30,
    monthlyAiLimit: 150,
    description:
      'Amplía tu límite de 10 a 150 consultas mensuales en Chef IA con cálculo nutricional y recetas a medida.',
  },
  locale_pro: {
    id: 'locale_pro',
    name: 'Local Marketplace — Mensual',
    shortName: 'Local Marketplace',
    amount: 2990,
    currency: 'CLP',
    durationDays: 30,
    description:
      'Publica tu local o puesto de feria en el Mapa de ChileBite, muestra tu catálogo de ofertas en el Marketplace y recibe pedidos por WhatsApp.',
  },
};

function getWebpayConfig() {
  const envMode =
    import.meta.env?.WEBPAY_ENV || process.env.WEBPAY_ENV || 'integration';
  const isProd = envMode === 'production';

  const commerceCode = isProd
    ? import.meta.env?.WEBPAY_COMMERCE_CODE || process.env.WEBPAY_COMMERCE_CODE
    : TBK_INTEGRATION_COMMERCE_CODE;

  const apiKey = isProd
    ? import.meta.env?.WEBPAY_API_KEY || process.env.WEBPAY_API_KEY
    : TBK_INTEGRATION_API_KEY;

  const baseUrl = isProd ? WEBPAY_PRODUCTION_HOST : WEBPAY_INTEGRATION_HOST;

  return {
    isProd,
    envMode,
    commerceCode,
    apiKey,
    baseUrl,
  };
}

let devEphemeralSigningSecret = null;

function getServerSigningSecret() {
  const configured =
    import.meta.env?.PAYMENT_SIGNING_SECRET ||
    process.env.PAYMENT_SIGNING_SECRET ||
    import.meta.env?.GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY;

  if (configured) {
    return configured;
  }

  const isProd = import.meta.env?.PROD || process.env.NODE_ENV === 'production';
  if (isProd) {
    throw new Error('PAYMENT_SIGNING_SECRET no está configurado en el servidor.');
  }

  if (!devEphemeralSigningSecret) {
    devEphemeralSigningSecret = crypto.randomBytes(32).toString('hex');
  }
  return devEphemeralSigningSecret;
}

/**
 * Genera una firma HMAC-SHA256 en el servidor para garantizar que una suscripción
 * almacenada en user_metadata fue validada contra Webpay y no modificada desde el cliente.
 */
export function signSubscriptionRecord({
  userId,
  planId,
  buyOrder,
  authorizationCode,
  expiresAt,
}) {
  const payload = `${userId}|${planId}|${buyOrder}|${authorizationCode}|${expiresAt}`;
  return crypto
    .createHmac('sha256', getServerSigningSecret())
    .update(payload)
    .digest('hex');
}

/**
 * Verifica que un registro de suscripción sea auténtico y esté vigente.
 */
export function verifySubscriptionRecord(userId, subRecord) {
  if (!userId || !subRecord || subRecord.status !== 'active') return false;
  const { planId, buyOrder, authorizationCode, expiresAt, signature } = subRecord;
  if (!planId || !buyOrder || !authorizationCode || !expiresAt || !signature) {
    return false;
  }

  const now = new Date();
  const expDate = new Date(expiresAt);
  if (Number.isNaN(expDate.getTime()) || expDate <= now) {
    return false;
  }

  const expectedSig = signSubscriptionRecord({
    userId,
    planId,
    buyOrder,
    authorizationCode,
    expiresAt,
  });

  try {
    return crypto.timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(expectedSig, 'hex')
    );
  } catch {
    return false;
  }
}

/**
 * Crea una transacción en Webpay Plus REST v1.2 (webpay3gint.transbank.cl o producción)
 */
export async function createWebpayTransaction({
  buyOrder,
  sessionId,
  amount,
  returnUrl,
}) {
  const { baseUrl, commerceCode, apiKey, envMode } = getWebpayConfig();
  const endpoint = `${baseUrl}/rswebpaytransaction/api/webpay/v1.2/transactions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Tbk-Api-Key-Id': commerceCode,
      'Tbk-Api-Key-Secret': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      buy_order: buyOrder,
      session_id: sessionId,
      amount: Math.round(Number(amount)),
      return_url: returnUrl,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token || !data.url) {
    throw new Error(
      data.error_message ||
        `Error al crear transacción en Webpay (${response.status})`
    );
  }

  return {
    token: data.token,
    url: data.url,
    environment: envMode,
  };
}

/**
 * Confirma (commit) una transacción en Webpay Plus REST v1.2 tras el retorno del usuario.
 * Si la transacción ya fue confirmada previamente, consulta su estado (idempotencia).
 */
export async function commitWebpayTransaction(tokenWs) {
  const { baseUrl, commerceCode, apiKey, envMode } = getWebpayConfig();
  const endpoint = `${baseUrl}/rswebpaytransaction/api/webpay/v1.2/transactions/${encodeURIComponent(
    tokenWs
  )}`;

  const headers = {
    'Tbk-Api-Key-Id': commerceCode,
    'Tbk-Api-Key-Secret': apiKey,
    'Content-Type': 'application/json',
  };

  let response = await fetch(endpoint, {
    method: 'PUT',
    headers,
  });

  if (response.status === 422) {
    response = await fetch(endpoint, {
      method: 'GET',
      headers,
    });
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.error_message ||
        `Error al confirmar transacción en Webpay (${response.status})`
    );
  }

  return {
    ...data,
    environment: envMode,
  };
}
