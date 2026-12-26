import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMaxRadius,
  resolveTransitionOrigin,
} from '../src/shared/utils/themeTransition.js';

test('resolveTransitionOrigin calcula el centro exacto del botón disparador (clic o teclado)', () => {
  const mockEvent = {
    clientX: 0,
    clientY: 0,
    currentTarget: {
      getBoundingClientRect: () => ({
        left: 1200,
        top: 60,
        width: 40,
        height: 40,
      }),
    },
  };

  const origin = resolveTransitionOrigin(mockEvent, { width: 1440, height: 900 });
  assert.deepEqual(origin, { x: 1220, y: 80 });
});

test('resolveTransitionOrigin usa clientX/clientY si no hay bounding rect y cae al centro del viewport por defecto', () => {
  const pointerOnly = resolveTransitionOrigin(
    { clientX: 310, clientY: 145 },
    { width: 390, height: 844 }
  );
  assert.deepEqual(pointerOnly, { x: 310, y: 145 });

  const fallback = resolveTransitionOrigin(null, { width: 1000, height: 600 });
  assert.deepEqual(fallback, { x: 500, y: 300 });
});

test('computeMaxRadius alcanza la esquina más lejana del viewport', () => {
  // Desde (1220, 80) en 1440x900, la esquina más lejana es inferior-izquierda (dx=1220, dy=820)
  const radius = computeMaxRadius(1220, 80, 1440, 900);
  assert.equal(radius, Math.hypot(1220, 820));
});
