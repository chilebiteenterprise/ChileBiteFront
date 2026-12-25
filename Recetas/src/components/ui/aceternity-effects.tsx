import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Curva ease-out fuerte de Emil Kowalski (--ease-out: cubic-bezier(0.23, 1, 0.32, 1))
 */
export const EASE_OUT_STRONG: [number, number, number, number] = [
  0.23, 1, 0.32, 1,
];

/**
 * 1. CaptiveScrollSection (Apple Product Page Sticky / Pinned Scroll Reveal)
 * - Fija cada sección en el viewport (sticky top-0 h-screen) mientras el usuario hace scroll.
 * - Transiciona de una sección a la siguiente mediante profundidad (scale, opacity, blur, translateY)
 *   sin líneas divisorias ni cortes bruscos.
 */
interface CaptiveScrollSectionProps {
  children: React.ReactNode;
  className?: string;
  overlapPrev?: boolean;
  isLast?: boolean;
}

export const CaptiveScrollSection: React.FC<CaptiveScrollSectionProps> = ({
  children,
  className,
  overlapPrev = false,
  isLast = false,
}) => {
  const trackRef = useRef<HTMLElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start end", "end start"],
  });

  // Suavizado con resorte críticamente amortiguado (Apple Design: damping 1.0, sin rebote artificial)
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    mass: 0.65,
  });

  // Entrada desde profundidad -> Estancia cautiva (pinned) -> Salida hacia el fondo
  const opacity = useTransform(
    smoothProgress,
    isLast ? [0.12, 0.34, 0.85, 1] : [0.14, 0.35, 0.56, 0.72],
    isLast ? [0, 1, 1, 1] : [0, 1, 1, 0]
  );

  const scale = useTransform(
    smoothProgress,
    isLast ? [0.12, 0.36, 0.85, 1] : [0.14, 0.36, 0.56, 0.73],
    isLast ? [0.92, 1, 1, 1] : [0.92, 1, 1, 0.91]
  );

  const y = useTransform(
    smoothProgress,
    isLast ? [0.12, 0.36, 0.85, 1] : [0.14, 0.36, 0.56, 0.73],
    isLast ? [56, 0, 0, 0] : [56, 0, 0, -44]
  );

  const blurPx = useTransform(
    smoothProgress,
    isLast ? [0.12, 0.34, 0.85, 1] : [0.14, 0.34, 0.57, 0.71],
    isLast ? [10, 0, 0, 0] : [10, 0, 0, 10]
  );

  const filterBlur = useTransform(blurPx, (v) =>
    v < 0.25 ? "none" : `blur(${v.toFixed(1)}px)`
  );

  const pointerEvents = useTransform(scrollYProgress, (p) => {
    if (isLast) return p >= 0.2 ? "auto" : "none";
    return p >= 0.22 && p <= 0.66 ? "auto" : "none";
  });

  if (mounted && shouldReduceMotion) {
    return (
      <section className={cn("relative py-24 px-4 bg-transparent text-zinc-900 dark:text-white", className)}>
        {children}
      </section>
    );
  }

  return (
    <section
      ref={trackRef}
      className={cn(
        "relative w-full min-h-screen lg:h-[170vh] text-zinc-900 dark:text-white",
        overlapPrev && "lg:-mt-[38vh]",
        className
      )}
    >
      <div className="lg:sticky lg:top-0 lg:h-screen w-full flex items-center justify-center py-12 lg:py-4 overflow-hidden">
        <motion.div
          style={{
            opacity,
            scale,
            y,
            filter: filterBlur,
            pointerEvents,
          }}
          className="w-full mx-auto flex flex-col items-center justify-center will-change-[transform,opacity,filter]"
        >
          {children}
        </motion.div>
      </div>
    </section>
  );
};

/**
 * 2. SpotlightCard (Aceternity CardSpotlight + Vengeance UI Glowing Border + Apple Translucent Material)
 * - Rastreo de puntero suavizado por físicas de resorte (useSpring) para conservar inercia.
 * - Ilumina tanto el borde de 1px como la superficie de cristal oscuro.
 */
interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  borderGlowColor?: string;
  as?: "div" | "a";
  href?: string;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className,
  spotlightColor = "rgba(200, 154, 116, 0.16)",
  borderGlowColor = "rgba(234, 190, 155, 0.45)",
  as = "div",
  href,
}) => {
  const containerRef = useRef<HTMLDivElement & HTMLAnchorElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springX = useSpring(mouseX, { stiffness: 180, damping: 24, mass: 0.6 });
  const springY = useSpring(mouseY, { stiffness: 180, damping: 24, mass: 0.6 });

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!containerRef.current || shouldReduceMotion) return;
    const rect = containerRef.current.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const surfaceSpotlight = useMotionTemplate`radial-gradient(520px circle at ${springX}px ${springY}px, ${spotlightColor}, transparent 75%)`;
  const borderSpotlight = useMotionTemplate`radial-gradient(340px circle at ${springX}px ${springY}px, ${borderGlowColor}, transparent 80%)`;

  const Component = as === "a" ? motion.a : motion.div;

  return (
    <Component
      ref={containerRef as any}
      href={href}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      className={cn(
        "group relative rounded-[2.25rem] bg-white/95 dark:bg-[#14171f]/85 backdrop-blur-2xl border border-[#e5d6c5] dark:border-white/[0.08]",
        "shadow-[0_20px_50px_-15px_rgba(124,88,56,0.14)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.7),inset_0_1px_0_0_rgba(255,255,255,0.12)]",
        "transition-[transform,border-color,box-shadow] duration-250 ease-[cubic-bezier(0.23,1,0.32,1)]",
        "[@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-1.5",
        as === "a" && "active:scale-[0.985] cursor-pointer block",
        className
      )}
    >
      {/* Dynamic Glowing Border Mask */}
      <motion.div
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{
          background: borderSpotlight,
          WebkitMask:
            "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
          padding: "1.25px",
        }}
        aria-hidden="true"
      />

      {/* Ambient Surface Spotlight */}
      <motion.div
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300"
        style={{
          background: surfaceSpotlight,
          opacity: isHovered ? 1 : 0,
        }}
        aria-hidden="true"
      />

      {/* Top Specular Edge Catch-Light */}
      <div
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#c89a74]/30 dark:via-white/25 to-transparent"
        aria-hidden="true"
      />

      <div className="relative z-10 h-full">{children}</div>
    </Component>
  );
};

/**
 * 3. TextReveal (Aceternity TextGenerateEffect + Apple Optical Typography)
 */
interface TextRevealProps {
  text: string;
  highlightText?: string;
  highlightClassName?: string;
  className?: string;
  as?: "h2" | "h3" | "p";
}

export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  highlightText,
  highlightClassName = "bg-gradient-to-r from-[#8c5a32] via-[#a66e40] to-[#7c5838] dark:from-[#f3cfa8] dark:via-[#d8a77b] dark:to-[#c89a74] bg-clip-text text-transparent",
  className,
  as: Tag = "h2",
}) => {
  const shouldReduceMotion = useReducedMotion();
  const words = text.trim().split(/\s+/);
  const highlightWords = highlightText ? highlightText.trim().split(/\s+/) : [];

  return (
    <Tag
      className={cn(
        "tracking-[-0.03em] leading-[1.08] font-black text-zinc-900 dark:text-white",
        className
      )}
    >
      {words.map((word, idx) => {
        const nonUniformDelay = Math.pow(idx, 0.78) * 0.045;
        return (
          <motion.span
            key={`${word}-${idx}`}
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.96, filter: "blur(6px)" }
            }
            whileInView={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
            }
            viewport={{ once: true, margin: "-70px" }}
            transition={{
              duration: 0.55,
              delay: shouldReduceMotion ? 0 : nonUniformDelay,
              ease: EASE_OUT_STRONG,
            }}
            className="inline-block mr-[0.27em]"
          >
            {word}
          </motion.span>
        );
      })}
      {highlightWords.map((word, idx) => {
        const totalIdx = words.length + idx;
        const nonUniformDelay = Math.pow(totalIdx, 0.78) * 0.045;
        return (
          <motion.span
            key={`hl-${word}-${idx}`}
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.96, filter: "blur(6px)" }
            }
            whileInView={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }
            }
            viewport={{ once: true, margin: "-70px" }}
            transition={{
              duration: 0.6,
              delay: shouldReduceMotion ? 0 : nonUniformDelay,
              ease: EASE_OUT_STRONG,
            }}
            className={cn(
              "inline-block mr-[0.27em] last:mr-0",
              highlightClassName
            )}
          >
            {word}
          </motion.span>
        );
      })}
    </Tag>
  );
};

/**
 * 5. BentoGrid & BentoGridItem (Aceternity UI BentoGrid + Vengeance UI Spotlight Surface)
 * - Grilla asimétrica de 3 columnas ([2 | 1] / [1 | 2]) con cabeceras visuales animadas
 *   y desplazamiento táctil group-hover/bento:translate-x-1.5.
 */
export const BentoGrid: React.FC<{
  className?: string;
  children?: React.ReactNode;
}> = ({ className, children }) => {
  return (
    <div
      className={cn(
        "grid grid-cols-1 md:grid-cols-3 gap-3.5 md:gap-4 max-w-5xl mx-auto w-full",
        className
      )}
    >
      {children}
    </div>
  );
};

export const BentoGridItem: React.FC<{
  className?: string;
  title?: string | React.ReactNode;
  description?: string | React.ReactNode;
  header?: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ className, title, description, header, icon }) => {
  return (
    <SpotlightCard
      spotlightColor="rgba(200, 154, 116, 0.18)"
      borderGlowColor="rgba(234, 190, 155, 0.5)"
      className={cn(
        "row-span-1 rounded-2xl md:rounded-3xl group/bento p-4 md:p-5 justify-between flex flex-col overflow-hidden",
        className
      )}
    >
      <div className="flex flex-col h-full justify-between gap-2">
        {header ? header : null}
        <div className="transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover/bento:translate-x-1.5">
          <div className="flex items-center gap-2.5 mb-1.5">
            {icon}
            <h3 className="font-bold text-zinc-900 dark:text-white text-sm sm:text-base tracking-[-0.015em] leading-snug group-hover/bento:text-[#7c5838] dark:group-hover/bento:text-[#eabe9b] transition-colors duration-200">
              {title}
            </h3>
          </div>
          <p className="font-normal text-zinc-600 dark:text-zinc-300/85 text-xs sm:text-[13px] leading-relaxed">
            {description}
          </p>
        </div>
      </div>
    </SpotlightCard>
  );
};

/**
 * 6. AppleFlagshipButton (Aceternity HoverBorderGradient + Apple Direct Press Feedback)
 */
interface AppleFlagshipButtonProps {
  href: string;
  children: React.ReactNode;
  className?: string;
}

export const AppleFlagshipButton: React.FC<AppleFlagshipButtonProps> = ({
  href,
  children,
  className,
}) => {
  return (
    <a
      href={href}
      className={cn(
        "group relative inline-flex items-center gap-3.5 px-8 py-4 rounded-full",
        "bg-gradient-to-b from-[#e5b993] via-[#d2a177] to-[#c08e65]",
        "text-[#181008] font-extrabold text-base md:text-lg tracking-[-0.01em]",
        "shadow-[0_12px_35px_-8px_rgba(200,154,116,0.55),inset_0_1px_0_0_rgba(255,255,255,0.65)]",
        "border border-[#f3cfa8]/40",
        "transition-[transform,box-shadow,filter] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
        "[@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.025]",
        "[@media(hover:hover)_and_(pointer:fine)]:hover:shadow-[0_18px_45px_-8px_rgba(200,154,116,0.75),inset_0_1px_0_0_rgba(255,255,255,0.8)]",
        "[@media(hover:hover)_and_(pointer:fine)]:hover:brightness-105",
        "active:scale-[0.97]",
        className
      )}
    >
      {children}
    </a>
  );
};
