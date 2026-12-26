import React, { useState, useEffect, useCallback } from "react";
import {
  Modal,
  Switch,
  Accordion,
  Button,
} from "@heroui/react";
import {
  Cookie,
  ShieldCheck,
  Sliders,
  MapPin,
  BarChart3,
  Megaphone,
  Lock,
  Sparkles,
  X,
  ChevronDown,
  Check,
} from "lucide-react";
import {
  COOKIE_CATEGORIES,
  getStoredConsent,
  getEffectiveConsent,
  saveConsentPreferences,
} from "@/lib/cookies";

const CATEGORY_META = {
  essential: {
    icon: Lock,
    iconBg: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  },
  functional: {
    icon: Sparkles,
    iconBg: "bg-brand-subtle text-brand-primary dark:text-[#f0a262]",
  },
  geolocation: {
    icon: MapPin,
    iconBg: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
  },
  analytics: {
    icon: BarChart3,
    iconBg: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  },
  marketing: {
    icon: Megaphone,
    iconBg: "bg-rose-500/12 text-rose-700 dark:text-rose-400",
  },
};

const SWITCH_THEME_CLASS =
  "relative shrink-0 [--switch-control-bg:var(--border-strong)] dark:[--switch-control-bg:#3f3630] [--switch-control-bg-checked:var(--brand-primary)] [--switch-control-bg-checked-hover:var(--brand-hover)] dark:[--switch-control-bg-checked:#f0a262] dark:[--switch-control-bg-checked-hover:#f5b47c]";

function buildInitialDraft(consent) {
  if (consent && consent.decided) {
    return {
      essential: true,
      functional: Boolean(consent.functional),
      geolocation: Boolean(consent.geolocation),
      analytics: Boolean(consent.analytics),
      marketing: Boolean(consent.marketing),
    };
  }
  return {
    essential: true,
    functional: true,
    geolocation: false,
    analytics: true,
    marketing: true,
  };
}

export default function CookieConsent() {
  const [isBannerVisible, setIsBannerVisible] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [draft, setDraft] = useState(() => buildInitialDraft(null));

  const openDetailsModal = useCallback(() => {
    const current = getStoredConsent() || getEffectiveConsent();
    setDraft(buildInitialDraft(current));
    setIsModalOpen(true);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const stored = getStoredConsent();
    let timer = null;
    if (!stored) {
      timer = window.setTimeout(() => setIsBannerVisible(true), 900);
    } else {
      setDraft(buildInitialDraft(stored));
    }

    window.abrirPreferenciasCookies = openDetailsModal;

    const handleOpenEvent = () => openDetailsModal();
    const handleConsentUpdated = (event) => {
      const updated = event?.detail || getStoredConsent();
      if (updated) {
        setDraft(buildInitialDraft(updated));
        setIsBannerVisible(false);
      }
    };

    window.addEventListener("chilebite:open-cookie-settings", handleOpenEvent);
    window.addEventListener("chilebite:consent-updated", handleConsentUpdated);

    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("chilebite:open-cookie-settings", handleOpenEvent);
      window.removeEventListener("chilebite:consent-updated", handleConsentUpdated);
      if (window.abrirPreferenciasCookies === openDetailsModal) {
        delete window.abrirPreferenciasCookies;
      }
    };
  }, [openDetailsModal]);

  const handleEssentialOnly = () => {
    saveConsentPreferences({
      essential: true,
      functional: false,
      geolocation: false,
      analytics: false,
      marketing: false,
    });
    setIsBannerVisible(false);
    setIsModalOpen(false);
  };

  const handleAcceptAll = () => {
    saveConsentPreferences({
      essential: true,
      functional: true,
      geolocation: true,
      analytics: true,
      marketing: true,
    });
    setIsBannerVisible(false);
    setIsModalOpen(false);
  };

  const handleSaveSelection = () => {
    saveConsentPreferences(draft);
    setIsBannerVisible(false);
    setIsModalOpen(false);
  };

  const handleToggleCategory = (categoryId, nextValue) => {
    if (categoryId === "essential") return;
    setDraft((prev) => ({ ...prev, [categoryId]: Boolean(nextValue) }));
  };

  return (
    <>
      {/* ─── Banner flotante de primer contacto ─── */}
      {isBannerVisible && !isModalOpen && (
        <div
          role="region"
          aria-label="Aviso de cookies y consentimiento"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-[460px] z-50 animate-in fade-in slide-in-from-bottom-5 duration-300"
        >
          <div className="relative p-5 rounded-3xl bg-surface-elevated/95 backdrop-blur-xl border border-border-strong shadow-[0_18px_48px_rgba(28,18,8,0.18)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.65)] text-text-main flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-brand-subtle text-brand-primary dark:text-[#f0a262] flex items-center justify-center shrink-0">
                  <Cookie className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-black tracking-tight text-text-main">
                    Tu privacidad en ChileBite
                  </h4>
                  <p className="text-[11px] font-medium text-text-subtle">
                    Elige qué cookies deseas permitir
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleEssentialOnly}
                className="text-text-subtle hover:text-text-main hover:bg-surface-muted rounded-xl p-1.5 transition-colors cursor-pointer"
                aria-label="Usar solo cookies esenciales y cerrar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-text-muted leading-relaxed">
              Usamos cookies para que el sitio funcione bien, recordar tu plato en la calculadora, mostrarte locales cercanos si lo autorizas y financiar la plataforma con anuncios de{" "}
              <strong className="text-text-main">Google AdSense</strong>. Puedes revisar nuestra{" "}
              <a
                href="/privacidad#cookies"
                className="text-brand-primary dark:text-[#f0a262] font-semibold underline underline-offset-2 hover:opacity-80 transition-opacity"
              >
                Política de Privacidad
              </a>{" "}
              y{" "}
              <a
                href="/terminos"
                className="text-brand-primary dark:text-[#f0a262] font-semibold underline underline-offset-2 hover:opacity-80 transition-opacity"
              >
                Términos de Uso
              </a>
              .
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                onPress={openDetailsModal}
                className="rounded-xl border-border-strong text-text-main hover:bg-surface-muted text-xs font-bold px-3 h-9"
              >
                <Sliders className="w-3.5 h-3.5" />
                Ver detalles
              </Button>

              <div className="flex items-center gap-2 ml-auto">
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={handleEssentialOnly}
                  className="rounded-xl bg-surface-muted text-text-main hover:bg-border-subtle/70 text-xs font-bold px-3.5 h-9"
                >
                  Solo esenciales
                </Button>

                <Button
                  size="sm"
                  variant="primary"
                  onPress={handleAcceptAll}
                  className="rounded-xl bg-brand-primary hover:bg-brand-hover dark:bg-[#f0a262] dark:hover:bg-[#f5b47c] text-white dark:text-[#1a130e] text-xs font-bold px-4 h-9 shadow-sm"
                >
                  Aceptar todas
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal HeroUI v3 de Preferencias de Cookies ─── */}
      <Modal.Backdrop
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
        variant="blur"
        isDismissable
        className="z-[120] bg-black/50 dark:bg-black/70"
      >
        <Modal.Container placement="center" scroll="inside" size="lg">
          <Modal.Dialog
            aria-label="Preferencias de Cookies y Privacidad"
            className="sm:max-w-[640px] w-full max-h-[min(86dvh,680px)] flex flex-col bg-surface-elevated border border-border-subtle text-text-main rounded-3xl shadow-2xl p-0 overflow-clip"
          >
            <Modal.CloseTrigger className="top-4 right-4 text-text-muted hover:text-text-main hover:bg-surface-muted rounded-full" />

            <Modal.Header className="shrink-0 px-6 pt-6 pb-4 border-b border-border-subtle flex-col items-start gap-2">
              <div className="flex items-center gap-3 pr-8">
                <Modal.Icon className="w-10 h-10 rounded-2xl bg-brand-subtle text-brand-primary dark:text-[#f0a262] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </Modal.Icon>
                <div>
                  <Modal.Heading className="text-lg sm:text-xl font-black tracking-tight text-text-main">
                    Preferencias de Cookies
                  </Modal.Heading>
                  <p className="text-xs text-text-muted mt-0.5">
                    Elige qué opciones quieres activar. Puedes cambiar esto cuando quieras.
                  </p>
                </div>
              </div>
              <p className="text-xs text-text-muted leading-relaxed">
                Si desactivas alguna opción, dejaremos de usarla de inmediato. Más información en nuestra{" "}
                <a
                  href="/privacidad#cookies"
                  className="text-brand-primary dark:text-[#f0a262] font-semibold underline underline-offset-2"
                >
                  Política de Privacidad
                </a>{" "}
                y{" "}
                <a
                  href="/terminos"
                  className="text-brand-primary dark:text-[#f0a262] font-semibold underline underline-offset-2"
                >
                  Términos de Uso
                </a>
                .
              </p>
            </Modal.Header>

            <Modal.Body className="!mt-0 !m-0 flex-1 min-h-0 px-6 py-4 space-y-3 overflow-y-auto overscroll-contain">
              {COOKIE_CATEGORIES.map((category) => {
                const meta = CATEGORY_META[category.id] || CATEGORY_META.functional;
                const IconComponent = meta.icon;
                const isEnabled = category.locked ? true : Boolean(draft[category.id]);
                const items = category.items || [];

                return (
                  <div
                    key={category.id}
                    className="rounded-2xl border border-border-subtle bg-surface-card p-4 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBg}`}
                        >
                          <IconComponent className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-text-main">
                            {category.title}
                          </h3>
                          <p className="text-xs text-text-muted leading-relaxed mt-1">
                            {category.description}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {category.locked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 select-none whitespace-nowrap">
                            <Check className="w-3 h-3" />
                            Siempre activas
                          </span>
                        ) : (
                          <Switch
                            isSelected={isEnabled}
                            onChange={(val) => handleToggleCategory(category.id, val)}
                            aria-label={`Activar o desactivar ${category.title}`}
                            size="md"
                            className={SWITCH_THEME_CLASS}
                          >
                            <Switch.Content>
                              <Switch.Control>
                                <Switch.Thumb className="bg-white dark:bg-[#1a130e]" />
                              </Switch.Control>
                            </Switch.Content>
                          </Switch>
                        )}
                      </div>
                    </div>

                    {/* Desplegable claro para el usuario: qué es y por qué se usa */}
                    {items.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-border-subtle/70">
                        <Accordion variant="default" hideSeparator className="w-full">
                          <Accordion.Item id={category.id}>
                            <Accordion.Heading>
                              <Accordion.Trigger className="w-full flex items-center justify-between py-1 px-0 text-xs font-semibold text-brand-primary dark:text-[#f0a262] hover:opacity-85 transition-opacity cursor-pointer">
                                <span>¿Para qué se usan?</span>
                                <Accordion.Indicator className="text-brand-primary dark:text-[#f0a262]">
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </Accordion.Indicator>
                              </Accordion.Trigger>
                            </Accordion.Heading>
                            <Accordion.Panel>
                              <Accordion.Body className="pt-2 pb-1 px-0 space-y-2">
                                {items.map((item) => (
                                  <div
                                    key={item.title}
                                    className="rounded-xl border border-border-subtle/70 bg-surface-elevated/70 px-3.5 py-2.5"
                                  >
                                    <p className="text-xs font-bold text-text-main">
                                      {item.title}
                                    </p>
                                    <p className="text-xs text-text-muted leading-relaxed mt-0.5">
                                      {item.purpose}
                                    </p>
                                  </div>
                                ))}
                              </Accordion.Body>
                            </Accordion.Panel>
                          </Accordion.Item>
                        </Accordion>
                      </div>
                    )}
                  </div>
                );
              })}
            </Modal.Body>

            <Modal.Footer className="!mt-0 shrink-0 px-6 py-4 border-t border-border-subtle bg-surface-card/70 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onPress={handleEssentialOnly}
                className="w-full sm:w-auto rounded-xl bg-surface-muted text-text-main hover:bg-border-subtle/80 font-bold text-xs h-10 px-4"
              >
                Solo esenciales
              </Button>

              <div className="flex flex-col-reverse sm:flex-row items-center gap-2 w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onPress={handleAcceptAll}
                  className="w-full sm:w-auto rounded-xl border-border-strong text-text-main hover:bg-surface-muted font-bold text-xs h-10 px-4"
                >
                  Aceptar todas
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onPress={handleSaveSelection}
                  className="w-full sm:w-auto rounded-xl bg-brand-primary hover:bg-brand-hover dark:bg-[#f0a262] dark:hover:bg-[#f5b47c] text-white dark:text-[#1a130e] font-bold text-xs h-10 px-5 shadow-sm"
                >
                  Guardar selección
                </Button>
              </div>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </>
  );
}
