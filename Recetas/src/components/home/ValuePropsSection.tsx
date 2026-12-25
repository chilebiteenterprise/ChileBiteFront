import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { UtensilsCrossed, Store, ArrowRight } from "lucide-react";
import {
  CaptiveScrollSection,
  EASE_OUT_STRONG,
  SpotlightCard,
  TextReveal,
} from "@/components/ui/aceternity-effects";

export const ValuePropsSection: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <CaptiveScrollSection overlapPrev={false}>
      {/* Subtle Architectural Radial Dot Grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(234, 190, 155, 0.45) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
          maskImage:
            "radial-gradient(ellipse 70% 60% at 50% 45%, #000 35%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 70% 60% at 50% 45%, #000 35%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto w-full relative z-10">
        {/* Section Header */}
        <div className="text-center mb-16 md:mb-20">
          <TextReveal
            text="¿Qué te"
            highlightText="ofrecemos?"
            className="text-4xl sm:text-5xl md:text-6xl mb-6"
          />

          <motion.p
            initial={
              shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }
            }
            whileInView={
              shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
            }
            viewport={{ once: true, margin: "-70px" }}
            transition={{
              duration: 0.55,
              delay: shouldReduceMotion ? 0 : 0.14,
              ease: EASE_OUT_STRONG,
            }}
            className="text-lg md:text-2xl text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto font-medium leading-relaxed tracking-[-0.01em]"
          >
            Todo lo que necesitas para tu próxima aventura culinaria, en un solo
            lugar.
          </motion.p>
        </div>

        {/* Bento Spotlight Cards Grid (Intacto como en la primera imagen) */}
        <div className="grid md:grid-cols-2 gap-8 lg:gap-10">
          {/* Card 1: Aprende a Cocinar */}
          <SpotlightCard
            as="a"
            href="/recipes"
            spotlightColor="rgba(200, 154, 116, 0.18)"
            borderGlowColor="rgba(234, 190, 155, 0.55)"
            className="h-full p-9 md:p-12"
          >
            <div
              className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#c89a74]/10 blur-3xl transition-opacity duration-500 group-hover:opacity-100 opacity-50"
              aria-hidden="true"
            />

            <div className="flex flex-col h-full justify-between">
              <div>
                <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-b from-[#c89a74]/25 to-[#c89a74]/10 border border-[#c89a74]/40 dark:border-[#eabe9b]/30 shadow-[0_10px_30px_-5px_rgba(200,154,116,0.25)] dark:shadow-[0_10px_30px_-5px_rgba(200,154,116,0.35),inset_0_1px_0_0_rgba(255,255,255,0.25)] flex items-center justify-center mb-9 transition-transform duration-250 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105">
                  <UtensilsCrossed className="w-7 h-7 text-[#8c5a32] dark:text-[#eabe9b]" />
                </div>

                <div className="flex items-center justify-between gap-4 mb-5">
                  <h3 className="text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tracking-[-0.02em] transition-colors duration-200 group-hover:text-[#7c5838] dark:group-hover:text-[#eabe9b]">
                    Aprende a Cocinar
                  </h3>
                  <div className="w-11 h-11 rounded-full bg-zinc-900/[0.04] dark:bg-white/[0.04] border border-zinc-900/10 dark:border-white/10 flex items-center justify-center shrink-0 transition-[transform,background-color,border-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:bg-[#c89a74]/20 group-hover:border-[#c89a74]/40 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-1">
                    <ArrowRight className="w-5 h-5 text-[#8c5a32] dark:text-[#eabe9b]" />
                  </div>
                </div>
              </div>

              <p className="text-zinc-600 dark:text-zinc-300/90 leading-relaxed text-base md:text-lg font-normal">
                Explora un catálogo extenso de recetas detalladas paso a paso.
                Desde platos tradicionales chilenos hasta innovación
                gastronómica, apoyado con nuestros videotutoriales exclusivos.
              </p>
            </div>
          </SpotlightCard>

          {/* Card 2: Marketplace Barrial */}
          <SpotlightCard
            as="a"
            href="/marketplace"
            spotlightColor="rgba(16, 185, 129, 0.16)"
            borderGlowColor="rgba(52, 211, 153, 0.55)"
            className="h-full p-9 md:p-12"
          >
            <div
              className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl transition-opacity duration-500 group-hover:opacity-100 opacity-50"
              aria-hidden="true"
            />

            <div className="flex flex-col h-full justify-between">
              <div>
                <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-b from-emerald-500/20 to-emerald-500/10 border border-emerald-500/35 dark:border-emerald-400/30 shadow-[0_10px_30px_-5px_rgba(16,185,129,0.25)] dark:shadow-[0_10px_30px_-5px_rgba(16,185,129,0.35),inset_0_1px_0_0_rgba(255,255,255,0.25)] flex items-center justify-center mb-9 transition-transform duration-250 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105">
                  <Store className="w-7 h-7 text-emerald-700 dark:text-emerald-300" />
                </div>

                <div className="flex items-center justify-between gap-4 mb-5">
                  <h3 className="text-2xl md:text-3xl font-bold text-zinc-900 dark:text-white tracking-[-0.02em] transition-colors duration-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                    Marketplace Barrial
                  </h3>
                  <div className="w-11 h-11 rounded-full bg-zinc-900/[0.04] dark:bg-white/[0.04] border border-zinc-900/10 dark:border-white/10 flex items-center justify-center shrink-0 transition-[transform,background-color,border-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:bg-emerald-500/20 group-hover:border-emerald-400/40 [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-1">
                    <ArrowRight className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />
                  </div>
                </div>
              </div>

              <p className="text-zinc-600 dark:text-zinc-300/90 leading-relaxed text-base md:text-lg font-normal">
                Ubica puestos de feria, verdulerías y caseros con productos
                frescos del día. Conoce ofertas semanales y pide directo a su
                WhatsApp.
              </p>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </CaptiveScrollSection>
  );
};

export default ValuePropsSection;
