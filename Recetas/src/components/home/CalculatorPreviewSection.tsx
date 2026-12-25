import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Sparkles, Scale, Utensils } from "lucide-react";
import {
  BentoGrid,
  BentoGridItem,
  CaptiveScrollSection,
  EASE_OUT_STRONG,
  TextReveal,
} from "@/components/ui/aceternity-effects";

export const CalculatorPreviewSection: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <CaptiveScrollSection overlapPrev={true}>
      {/* Subtle Ambient Center Glow */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[400px] rounded-full bg-[#c89a74]/[0.08] blur-[140px]"
        aria-hidden="true"
      />

      <div className="max-w-5xl mx-auto w-full relative z-10 flex flex-col items-center">
        {/* Compact Centered Header */}
        <div className="text-center max-w-3xl mx-auto mb-4 md:mb-5">
          <TextReveal
            text="Calculadora de Recetas &"
            highlightText="Nutrición con IA"
            className="text-2xl sm:text-3xl md:text-4xl mb-2"
          />

          <motion.p
            initial={
              shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }
            }
            whileInView={
              shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
            }
            viewport={{ once: true, margin: "-70px" }}
            transition={{
              duration: 0.5,
              delay: shouldReduceMotion ? 0 : 0.08,
              ease: EASE_OUT_STRONG,
            }}
            className="text-zinc-600 dark:text-zinc-400 text-xs sm:text-sm md:text-base leading-relaxed font-medium tracking-[-0.01em] max-w-2xl mx-auto"
          >
            Optimiza tus porciones, calcula valores nutricionales precisos en
            segundos y recibe sugerencias inteligentes de platos a partir de
            los ingredientes que tienes disponibles en tu cocina.
          </motion.p>
        </div>

        {/* Aceternity UI / Vengeance UI Bento Grid fitted to viewport */}
        <BentoGrid>
          {/* Celda 1 (Grande superior): Imagen sin contorno -> redirige a /calculadora */}
          <a
            href="/calculadora"
            aria-label="Ir a la Calculadora de Recetas y Nutrición con IA"
            className="md:col-span-3 group relative w-full rounded-2xl md:rounded-3xl overflow-hidden cursor-pointer flex items-center justify-center transition-transform duration-250 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.008] active:scale-[0.99]"
          >
            <img
              src="/images/calculadora_ia.webp"
              alt="Vista previa de la Calculadora de Recetas con IA"
              width={586}
              height={356}
              className="w-full h-[210px] sm:h-[240px] lg:h-[36vh] max-h-[310px] object-cover object-top rounded-2xl md:rounded-3xl transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.015]"
              loading="lazy"
              decoding="async"
            />
          </a>

          {/* Celda 2 (Sin imagen): Selección de Ingredientes */}
          <BentoGridItem
            className="md:col-span-1"
            icon={
              <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#c89a74]/25 to-[#c89a74]/10 border border-[#c89a74]/40 dark:border-[#eabe9b]/30 text-[#8c5a32] dark:text-[#eabe9b] shadow-[0_8px_20px_-4px_rgba(200,154,116,0.22)] dark:shadow-[0_8px_20px_-4px_rgba(200,154,116,0.3),inset_0_1px_0_0_rgba(255,255,255,0.22)] flex items-center justify-center shrink-0">
                <Utensils className="w-4 h-4" />
              </div>
            }
            title="Selección de Ingredientes"
            description="Ingresa lo que tienes en tu despensa y deja que nuestro motor descubra las mejores recetas."
          />

          {/* Celda 3 (Sin imagen): Cálculo Nutricional de Precisión */}
          <BentoGridItem
            className="md:col-span-1"
            icon={
              <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#c89a74]/25 to-[#c89a74]/10 border border-[#c89a74]/40 dark:border-[#eabe9b]/30 text-[#8c5a32] dark:text-[#eabe9b] shadow-[0_8px_20px_-4px_rgba(200,154,116,0.22)] dark:shadow-[0_8px_20px_-4px_rgba(200,154,116,0.3),inset_0_1px_0_0_rgba(255,255,255,0.22)] flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </div>
            }
            title="Cálculo Nutricional de Precisión"
            description="Obtén el desglose automático de calorías, proteínas, carbohidratos y grasas por porción."
          />

          {/* Celda 4 (Sin imagen): Sugerencias Inteligentes Adaptadas */}
          <BentoGridItem
            className="md:col-span-1"
            icon={
              <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#c89a74]/25 to-[#c89a74]/10 border border-[#c89a74]/40 dark:border-[#eabe9b]/30 text-[#8c5a32] dark:text-[#eabe9b] shadow-[0_8px_20px_-4px_rgba(200,154,116,0.22)] dark:shadow-[0_8px_20px_-4px_rgba(200,154,116,0.3),inset_0_1px_0_0_rgba(255,255,255,0.22)] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
            }
            title="Sugerencias Inteligentes Adaptadas"
            description="IA entrenada para recomendarte alternativas deliciosas de la cocina chilena e internacional."
          />
        </BentoGrid>
      </div>
    </CaptiveScrollSection>
  );
};

export default CalculatorPreviewSection;
