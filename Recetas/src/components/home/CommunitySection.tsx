import React, { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import {
  CaptiveScrollSection,
  EASE_OUT_STRONG,
  TextReveal,
} from "@/components/ui/aceternity-effects";

export const CommunitySection: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const imageWrapRef = useRef<HTMLDivElement>(null);

  // Interactive 3D float tilt directly on the frameless image (Apple Design spring inertia)
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateX = useSpring(pointerY, { stiffness: 150, damping: 22, mass: 0.6 });
  const rotateY = useSpring(pointerX, { stiffness: 150, damping: 22, mass: 0.6 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageWrapRef.current || shouldReduceMotion) return;
    const rect = imageWrapRef.current.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(normX * 8);
    pointerY.set(-normY * 8);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <CaptiveScrollSection overlapPrev={true} isLast={true}>
      {/* Aceternity Radial Dot-Matrix Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            "radial-gradient(rgba(234, 190, 155, 0.45) 1px, transparent 1px)",
          backgroundSize: "26px 26px",
          maskImage:
            "radial-gradient(ellipse 75% 60% at 60% 50%, #000 25%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 60% at 60% 50%, #000 25%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      {/* Ambient Aurora Backlight behind the image */}
      <div
        className="pointer-events-none absolute top-1/2 right-[10%] -translate-y-1/2 w-[540px] h-[420px] rounded-full bg-gradient-to-tr from-[#c89a74]/15 via-[#eabe9b]/10 to-transparent blur-[140px]"
        aria-hidden="true"
      />

      <div className="max-w-6xl mx-auto w-full relative z-10">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column (5 cols): Editorial Typography & Visual Accent */}
          <div className="lg:col-span-5 text-center lg:text-left flex flex-col items-center lg:items-start">
            <TextReveal
              text="Comunidad"
              highlightText="ChileBite"
              className="text-4xl sm:text-5xl md:text-6xl mb-5"
            />

            <motion.p
              initial={
                shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }
              }
              whileInView={
                shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
              }
              viewport={{ once: true, margin: "-70px" }}
              transition={{
                duration: 0.55,
                delay: shouldReduceMotion ? 0 : 0.12,
                ease: EASE_OUT_STRONG,
              }}
              className="text-base sm:text-lg md:text-xl text-zinc-600 dark:text-zinc-300/90 leading-relaxed font-normal tracking-[-0.01em] max-w-xl"
            >
              Cocinillas, sommeliers aficionados y chefs de todo el territorio
              compartiendo hallazgos y reinterpretaciones en tiempo real.
            </motion.p>

            {/* Purely Visual Aceternity Animated Activity Pulse Line (Zero extra text) */}
            <motion.div
              initial={{ opacity: 0, scaleX: 0.6 }}
              whileInView={{ opacity: 1, scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.7, delay: 0.22, ease: EASE_OUT_STRONG }}
              className="mt-8 flex items-center gap-2.5 origin-left"
              aria-hidden="true"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#eabe9b] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#c89a74]" />
              </span>
              <div className="h-[2px] w-28 sm:w-36 rounded-full bg-gradient-to-r from-[#c89a74] via-[#eabe9b]/40 to-transparent" />
            </motion.div>
          </div>

          {/* Right Column (7 cols): Frameless 3D Floating Comments Image */}
          <div
            ref={imageWrapRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            style={{ perspective: "1200px" }}
            className="lg:col-span-7 w-full flex items-center justify-center"
          >
            <motion.div
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 24, scale: 0.95 }
              }
              whileInView={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, y: 0, scale: 1 }
              }
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.65, delay: 0.1, ease: EASE_OUT_STRONG }}
              style={
                shouldReduceMotion
                  ? undefined
                  : {
                      rotateX,
                      rotateY,
                      transformStyle: "preserve-3d",
                    }
              }
              className="relative w-full flex items-center justify-center"
            >
              <img
                src="/images/Carta.webp"
                alt="Comunidad y comentarios en ChileBite"
                width="720"
                height="480"
                className="w-full max-h-[52vh] object-contain rounded-3xl drop-shadow-[0_30px_70px_rgba(0,0,0,0.85)] transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.02]"
                loading="lazy"
                decoding="async"
              />
            </motion.div>
          </div>
        </div>
      </div>
    </CaptiveScrollSection>
  );
};

export default CommunitySection;
