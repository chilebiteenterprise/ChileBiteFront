/**
 * Utilidad centralizada para alternar entre modo claro y oscuro usando
 * View Transitions API + clip-path circular desde el botón disparador.
 *
 * - Siempre expande el nuevo tema en círculo desde el centro del botón clicado.
 * - Suprime transiciones CSS individuales durante el cambio para eliminar parpadeos
 *   y desincronización de colores entre componentes.
 * - Respeta `prefers-reduced-motion: reduce` y navegadores sin `startViewTransition`.
 */

import { setThemeCookie } from "../../lib/cookies.js";

const THEME_STORAGE_KEY = "theme";
const TRANSITION_ATTR = "data-theme-transitioning";
const REVEAL_DURATION_MS = 500;
const REVEAL_EASING = "ease-in-out";

let activeTransitionId = 0;

/**
 * Calcula las coordenadas (x, y) de origen de la animación a partir de un evento o elemento.
 * Prioriza el centro geométrico del elemento disparador (soporta clic y teclado Enter/Space).
 */
export function resolveTransitionOrigin(eventOrElement, viewport = { width: 1440, height: 900 }) {
  const fallbackX = viewport.width / 2;
  const fallbackY = viewport.height / 2;

  if (!eventOrElement) {
    return { x: fallbackX, y: fallbackY };
  }

  const element =
    typeof eventOrElement.getBoundingClientRect === "function"
      ? eventOrElement
      : eventOrElement.currentTarget &&
          typeof eventOrElement.currentTarget.getBoundingClientRect === "function"
        ? eventOrElement.currentTarget
        : null;

  if (element) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }

  if (
    typeof eventOrElement.clientX === "number" &&
    typeof eventOrElement.clientY === "number" &&
    (eventOrElement.clientX !== 0 || eventOrElement.clientY !== 0)
  ) {
    return {
      x: eventOrElement.clientX,
      y: eventOrElement.clientY,
    };
  }

  return { x: fallbackX, y: fallbackY };
}

/**
 * Calcula el radio máximo hasta la esquina más lejana del viewport
 * para garantizar cobertura completa de pantalla desde (x, y).
 */
export function computeMaxRadius(x, y, viewportWidth, viewportHeight) {
  const maxX = Math.max(x, viewportWidth - x);
  const maxY = Math.max(y, viewportHeight - y);
  return Math.hypot(maxX, maxY);
}

/**
 * Indica si el documento tiene activo el modo oscuro (`html.dark`).
 */
export function getIsDarkTheme() {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

/**
 * Suscribe un callback a cualquier cambio de la clase `dark` en `<html>`.
 */
export function subscribeToThemeChange(onChange) {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }

  onChange(getIsDarkTheme());

  const observer = new MutationObserver(() => {
    onChange(getIsDarkTheme());
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  return () => observer.disconnect();
}

function applyThemeToDom(nextIsDark) {
  const root = document.documentElement;
  if (nextIsDark) {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }

  const nextTheme = nextIsDark ? "dark" : "light";
  setThemeCookie(nextTheme);

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignorar errores de almacenamiento (modo privado restringido)
  }
}

/**
 * Alterna (o fija) el tema aplicando una transición circular con View Transitions API.
 *
 * @param {MouseEvent | KeyboardEvent | HTMLElement | null} [eventOrElement]
 * @param {Object} [options]
 * @param {boolean} [options.nextIsDark] - Fuerza el estado destino si se especifica.
 * @param {(isDark: boolean) => void} [options.onThemeChange] - Callback sincronizado con el cambio de DOM.
 * @param {(fn: () => void) => void} [options.flush] - `flushSync` de `react-dom` para sincronizar React en el snapshot.
 */
export function toggleThemeWithTransition(eventOrElement = null, options = {}) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return false;
  }

  const root = document.documentElement;
  const targetIsDark =
    typeof options.nextIsDark === "boolean" ? options.nextIsDark : !getIsDarkTheme();

  const commitChange = () => {
    const applyAll = () => {
      applyThemeToDom(targetIsDark);
      if (typeof options.onThemeChange === "function") {
        options.onThemeChange(targetIsDark);
      }
    };

    if (typeof options.flush === "function") {
      options.flush(applyAll);
    } else {
      applyAll();
    }
  };

  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const canUseViewTransition =
    !prefersReducedMotion &&
    typeof document.startViewTransition === "function" &&
    typeof root.animate === "function";

  const transitionId = ++activeTransitionId;
  root.setAttribute(TRANSITION_ATTR, "true");

  // Fallback limpio sin animación espacial pero también sin parpadeo ni transiciones desfasadas
  if (!canUseViewTransition) {
    commitChange();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (activeTransitionId === transitionId) {
          root.removeAttribute(TRANSITION_ATTR);
        }
      });
    });
    return targetIsDark;
  }

  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const { x, y } = resolveTransitionOrigin(eventOrElement, viewport);
  const endRadius = computeMaxRadius(x, y, viewport.width, viewport.height);

  let transition;
  try {
    transition = document.startViewTransition(() => {
      commitChange();
    });
  } catch {
    commitChange();
    if (activeTransitionId === transitionId) {
      root.removeAttribute(TRANSITION_ATTR);
    }
    return targetIsDark;
  }

  transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: REVEAL_DURATION_MS,
          easing: REVEAL_EASING,
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    .catch(() => {
      // Si el usuario hace clic repetidamente y la transición anterior se aborta, ignorar de forma segura
    });

  transition.finished
    .catch(() => {})
    .finally(() => {
      if (activeTransitionId === transitionId) {
        root.removeAttribute(TRANSITION_ATTR);
      }
    });

  return targetIsDark;
}
