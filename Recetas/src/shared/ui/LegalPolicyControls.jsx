import React, { useState, useEffect, useMemo } from "react";
import { Button, Chip, Tabs } from "@heroui/react";
import { Sliders, Cookie, ShieldCheck } from "lucide-react";
import {
  COOKIE_CATEGORIES,
  getStoredConsent,
  getConsentSummaryLabel,
  openCookiePreferencesModal,
} from "@/lib/cookies";

const CHIP_COLOR_BY_CATEGORY = {
  essential: "success",
  functional: "default",
  geolocation: "default",
  analytics: "warning",
  marketing: "danger",
};

/**
 * Botón compacto para la barra superior de documentos legales.
 * Muestra el estado actual del consentimiento y abre el Modal HeroUI v3 de cookies.
 */
export function ManageCookiesTriggerButton() {
  const [summaryLabel, setSummaryLabel] = useState(null);

  useEffect(() => {
    const refresh = () => {
      const stored = getStoredConsent();
      setSummaryLabel(getConsentSummaryLabel(stored));
    };
    refresh();
    window.addEventListener("chilebite:consent-updated", refresh);
    return () => window.removeEventListener("chilebite:consent-updated", refresh);
  }, []);

  return (
    <div className="flex items-center gap-2 shrink-0">
      {summaryLabel && (
        <Chip
          size="sm"
          variant="soft"
          color={
            summaryLabel === "Todas activas"
              ? "success"
              : summaryLabel === "Solo esenciales"
                ? "warning"
                : "default"
          }
          className="hidden sm:inline-flex font-semibold"
        >
          {summaryLabel}
        </Chip>
      )}
      <Button
        size="sm"
        variant="secondary"
        onPress={openCookiePreferencesModal}
        className="rounded-xl bg-surface-card border border-border-strong text-text-main hover:bg-surface-muted font-bold text-xs h-9 px-3.5"
      >
        <Sliders className="w-3.5 h-3.5" />
        <span>Configurar cookies</span>
      </Button>
    </div>
  );
}

/**
 * Guía clara y amigable de cookies para `/privacidad#cookies`.
 * Muestra únicamente de qué es cada cookie y por qué se usa, sin jerga informática.
 */
export function LegalCookieInventory() {
  const [selectedTab, setSelectedTab] = useState("all");
  const [consentState, setConsentState] = useState(null);

  useEffect(() => {
    const sync = () => setConsentState(getStoredConsent());
    sync();
    window.addEventListener("chilebite:consent-updated", sync);
    return () => window.removeEventListener("chilebite:consent-updated", sync);
  }, []);

  const flatItems = useMemo(() => {
    return COOKIE_CATEGORIES.flatMap((cat) =>
      (cat.items || []).map((item) => ({
        ...item,
        categoryId: cat.id,
        categoryLabel: cat.shortTitle,
        locked: cat.locked,
      }))
    );
  }, []);

  const visibleRows = useMemo(() => {
    if (selectedTab === "all") return flatItems;
    return flatItems.filter((row) => row.categoryId === selectedTab);
  }, [flatItems, selectedTab]);

  const summaryLabel = getConsentSummaryLabel(consentState);

  return (
    <div className="my-6 rounded-2xl border border-border-subtle bg-surface-card overflow-hidden">
      {/* Encabezado de estado actual */}
      <div className="px-5 py-4 border-b border-border-subtle flex flex-wrap items-center justify-between gap-3 bg-surface-muted/40">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-subtle text-brand-primary dark:text-[#f0a262] flex items-center justify-center shrink-0">
            <Cookie className="w-4 h-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-text-main">
              Qué cookies usamos y para qué sirven
            </p>
            <p className="text-xs text-text-subtle">
              Tu configuración actual:{" "}
              <strong className="text-text-main">{summaryLabel}</strong>
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="primary"
          onPress={openCookiePreferencesModal}
          className="rounded-xl bg-brand-primary hover:bg-brand-hover dark:bg-[#f0a262] dark:hover:bg-[#f5b47c] text-white dark:text-[#1a130e] text-xs font-bold h-9 px-4"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Personalizar mis cookies
        </Button>
      </div>

      {/* Filtro por categoría con HeroUI v3 Tabs */}
      <div className="px-4 pt-3 border-b border-border-subtle">
        <Tabs
          variant="secondary"
          selectedKey={selectedTab}
          onSelectionChange={(key) => setSelectedTab(String(key))}
          className="w-full"
        >
          <Tabs.ListContainer>
            <Tabs.List aria-label="Filtrar cookies por categoría" className="gap-1">
              <Tabs.Tab
                id="all"
                className="text-xs font-semibold px-3 py-2 cursor-pointer text-text-muted data-[hovered=true]:text-text-main data-[selected=true]:text-text-main data-[selected=true]:font-bold"
              >
                Todas ({flatItems.length})
                <Tabs.Indicator className="bg-brand-primary dark:bg-[#f0a262]" />
              </Tabs.Tab>
              {COOKIE_CATEGORIES.map((cat) => (
                <Tabs.Tab
                  key={cat.id}
                  id={cat.id}
                  className="text-xs font-semibold px-3 py-2 cursor-pointer text-text-muted data-[hovered=true]:text-text-main data-[selected=true]:text-text-main data-[selected=true]:font-bold"
                >
                  {cat.shortTitle}
                  <Tabs.Indicator className="bg-brand-primary dark:bg-[#f0a262]" />
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.ListContainer>
        </Tabs>
      </div>

      {/* Lista clara de qué es y por qué se usa */}
      <div className="divide-y divide-border-subtle">
        {visibleRows.map((row) => {
          const isCategoryActive = row.locked
            ? true
            : consentState
              ? Boolean(consentState[row.categoryId])
              : row.categoryId === "functional" || row.categoryId === "analytics";

          return (
            <div
              key={`${row.categoryId}-${row.title}`}
              className="px-5 py-3.5 flex flex-col gap-1.5 hover:bg-surface-muted/30 transition-colors"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-text-main">
                    {row.title}
                  </p>
                  <Chip
                    size="sm"
                    variant="soft"
                    color={CHIP_COLOR_BY_CATEGORY[row.categoryId] || "default"}
                  >
                    {row.locked ? "Siempre activa" : row.categoryLabel}
                  </Chip>
                </div>
                {consentState && !row.locked && (
                  <span
                    className={`text-xs font-semibold ${
                      isCategoryActive
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-text-subtle"
                    }`}
                  >
                    {isCategoryActive ? "Activada" : "Desactivada"}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-[13px] text-text-muted leading-relaxed">
                {row.purpose}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
