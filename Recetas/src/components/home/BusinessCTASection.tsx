import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ChevronRight,
  FileText,
  CalendarCheck,
  ShieldCheck,
} from "lucide-react";
import {
  AppleFlagshipButton,
  EASE_OUT_STRONG,
  SpotlightCard,
  TextReveal,
} from "@/components/ui/aceternity-effects";

export const BusinessCTASection: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section className="py-28 px-4 bg-[#111317] text-white relative overflow-hidden">
      <div className="max-w-6xl mx-auto relative z-10">
        <motion.div
          initial={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.96, y: 24 }
          }
          whileInView={
            shouldReduceMotion
              ? { opacity: 1 }
              : { opacity: 1, scale: 1, y: 0 }
          }
          viewport={{ once: true, margin: "-70px" }}
          transition={{ duration: 0.65, ease: EASE_OUT_STRONG }}
        >
          <SpotlightCard
            spotlightColor="rgba(200, 154, 116, 0.18)"
            borderGlowColor="rgba(234, 190, 155, 0.5)"
            className="p-8 md:p-14 rounded-[2.5rem]"
          >
            <div className="grid lg:grid-cols-3 gap-10 items-center">
              {/* Left Col (2 cols): Text & Info */}
              <div className="lg:col-span-2 text-left">
                {/* Title */}
                <TextReveal
                  text="Potencia tu Restaurante o Picada con"
                  highlightText="Nuestra Audiencia Gourmet"
                  className="text-3xl md:text-5xl mb-6"
                />

                {/* Description */}
                <p className="text-base md:text-lg text-zinc-300/90 mb-8 leading-relaxed font-normal">
                  Integra tu menú digital verificado, gestiona reservas sin
                  comisiones abusivas y pon tu propuesta culinaria frente a más
                  de 180,000 comensales que buscan experiencias auténticas cada
                  mes.
                </p>

                {/* Feature Points */}
                <div className="grid sm:grid-cols-3 gap-4 pt-2">
                  <div className="flex items-center gap-2.5 text-xs font-bold text-zinc-200 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3.5 py-2.5">
                    <FileText className="w-4 h-4 text-[#eabe9b] shrink-0" />
                    <span>Carta Digital & Alérgenos IA</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-bold text-zinc-200 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3.5 py-2.5">
                    <CalendarCheck className="w-4 h-4 text-[#eabe9b] shrink-0" />
                    <span>Motor de Reservas Directo</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs font-bold text-zinc-200 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3.5 py-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#eabe9b] shrink-0" />
                    <span>Sello de Calidad Verificado</span>
                  </div>
                </div>
              </div>

              {/* Right Col (1 col): Action Button */}
              <div className="flex flex-col items-center lg:items-end justify-center text-center lg:text-right pt-6 lg:pt-0">
                <AppleFlagshipButton href="/auth/register">
                  <span>POSTULAR MI RESTAURANTE</span>
                  <ChevronRight className="w-5 h-5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-1" />
                </AppleFlagshipButton>

                <span className="text-[11px] font-semibold text-zinc-500 mt-3.5 block">
                  Proceso de curaduría de 48 horas · Sin costo de apertura
                </span>
              </div>
            </div>
          </SpotlightCard>
        </motion.div>
      </div>
    </section>
  );
};

export default BusinessCTASection;
