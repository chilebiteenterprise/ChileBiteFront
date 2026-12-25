import { createClient } from '@supabase/supabase-js';
import { verifySubscriptionRecord } from '@/lib/webpayService';

export const prerender = false;

export const POST = async ({ request }) => {
  try {
    const authHeader =
      request.headers.get('Authorization') ||
      request.headers.get('X-Supabase-Auth');

    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Debes iniciar sesión.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');
    const supabaseUrl =
      import.meta.env.PUBLIC_SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
    const supabaseKey =
      import.meta.env.PUBLIC_SUPABASE_ANON_KEY ||
      process.env.PUBLIC_SUPABASE_ANON_KEY;

    const supabaseServer = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const {
      data: { user },
      error: authError,
    } = await supabaseServer.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Sesión inválida o expirada.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const localeSub = user.user_metadata?.chilebite_subscriptions?.locale_pro;
    const hasActiveLocaleSub = verifySubscriptionRecord(user.id, localeSub);

    if (!hasActiveLocaleSub) {
      return new Response(
        JSON.stringify({
          error:
          'Necesitas una suscripción activa de Local Marketplace para publicar o editar tu puesto en el Marketplace.',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = await request.json().catch(() => ({}));
    const name = String(body.name || '').trim();
    if (!name || name.length < 3) {
      return new Response(
        JSON.stringify({
          error: 'El nombre del local debe tener al menos 3 caracteres.',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const validCategories = [
      'Verdulería',
      'Pescadería',
      'Tostadurías y Frutos Secos',
      'Quesería y Lácteos',
    ];
    const category = validCategories.includes(body.category)
      ? body.category
      : 'Verdulería';

    const existingLocale = user.user_metadata?.chilebite_user_locale || null;
    const localeId =
      existingLocale?.id || `pro-${user.id.slice(0, 8)}`;

    const rawTags = Array.isArray(body.tags)
      ? body.tags
      : String(body.tags || 'Productos Frescos, Ofertas del Día')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

    const featuredProducts = Array.isArray(body.featuredProducts)
      ? body.featuredProducts
        .filter((p) => p && p.name)
        .map((p) => ({
          name: String(p.name).trim(),
          price: Math.max(0, Number(p.price) || 1000),
          unit: String(p.unit || 'kg').trim(),
        }))
      : [
        { name: 'Oferta Destacada', price: 1990, unit: 'kg' },
      ];

    const defaultLocaleImage =
      'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800';
    let safeImage = defaultLocaleImage;
    const rawImage = String(body.image || '').trim();
    if (rawImage) {
      try {
        const parsedImg = new URL(rawImage);
        if (parsedImg.protocol === 'https:' || parsedImg.protocol === 'http:') {
          safeImage = parsedImg.toString();
        }
      } catch {
        safeImage = defaultLocaleImage;
      }
    }

    const savedLocale = {
      id: localeId,
      ownerId: user.id,
      name,
      description:
        String(body.description || '').trim() ||
      'Local suscrito a Local Marketplace de ChileBite con productos frescos seleccionados.',
      image: safeImage,
      rating: existingLocale?.rating || 5.0,
      distance: '0.8 km',
      category,
      tags: rawTags.length > 0 ? rawTags.slice(0, 6) : ['Productos Frescos'],
      region: String(body.region || 'Metropolitana de Santiago').trim(),
      commune: String(body.commune || 'Santiago').trim(),
      address: String(body.address || '').trim(),
      hours:
        String(body.hours || '').trim() ||
        'Lunes a Sábado: 08:30 - 18:00 hrs',
      paymentMethods: [
        'Efectivo',
        'Redcompra / Webpay',
        'Transferencia bancaria',
      ],
      lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : -33.4489,
      lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : -70.6693,
      isFeatured: true,
      isCertified: true,
      whatsappNumber: String(body.whatsappNumber || '+56912345678').trim(),
      stallNumber: String(body.stallNumber || 'Local Verificado').trim(),
      featuredProducts,
      catalog: featuredProducts.map((fp, idx) => ({
        id: `${localeId}-prod-${idx + 1}`,
        name: fp.name,
        category: 'Destacados del Día',
        price: fp.price,
        unit: fp.unit,
        inStock: true,
        description: `Producto fresco ofrecido por ${name}.`,
      })),
      updatedAt: new Date().toISOString(),
    };

    await supabaseServer.auth.updateUser({
      data: {
        chilebite_user_locale: savedLocale,
      },
    });

    return new Response(
      JSON.stringify({
        success: true,
        locale: savedLocale,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[Save User Locale Error]:', err);
    return new Response(
      JSON.stringify({
        error: err.message || 'No se pudo guardar la información del local.',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

