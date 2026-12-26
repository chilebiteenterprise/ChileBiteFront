import React, { useState, useEffect } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { Section, Row } from "./SettingsShared";
import {
  getIsDarkTheme,
  subscribeToThemeChange,
  toggleThemeWithTransition,
} from "@/shared/utils/themeTransition";

export function AppearanceSection() {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof document !== "undefined") {
      return getIsDarkTheme();
    }
    return typeof window !== "undefined" && window.localStorage.getItem("theme") === "dark";
  });

  useEffect(() => {
    return subscribeToThemeChange(setIsDarkMode);
  }, []);

  const toggleDarkMode = (event) => {
    toggleThemeWithTransition(event, {
      flush: flushSync,
      onThemeChange: setIsDarkMode,
    });
  };

  return (
    <Section title="Apariencia">
      <Row icon={isDarkMode ? Moon : Sun} label="Tema visual" sublabel="Cambiar entre modo claro y oscuro" iconColor="#f59e0b">
        <div className="flex items-center justify-between mt-2 py-1">
          <div className="flex flex-col">
            <p className="text-sm font-bold text-text-main dark:text-zinc-100">Modo Oscuro</p>
            <p className="text-xs text-text-muted dark:text-zinc-400 mt-0.5">Activar para cambiar toda la aplicación al modo oscuro</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isDarkMode}
            aria-label="Alternar modo oscuro"
            onClick={toggleDarkMode}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent active:scale-95 transition-[transform,background-color] duration-150 ease-[var(--cb-ease-out)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary dark:focus-visible:ring-[#f0a262] ${
              isDarkMode ? 'bg-brand-primary dark:bg-[#f0a262]' : 'bg-zinc-300 dark:bg-zinc-700'
            }`}
          >
            <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white dark:bg-zinc-900 shadow ring-0 transition-transform duration-150 ease-[var(--cb-ease-out)] ${isDarkMode ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </Row>
    </Section>
  );
}
