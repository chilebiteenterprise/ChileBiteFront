import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { supabase } from "@/lib/supabaseClient";
import {
  CaptiveScrollSection,
  EASE_OUT_STRONG,
  TextReveal,
} from "@/components/ui/aceternity-effects";

interface CylinderRecipe {
  id: string | number;
  nombre: string;
  imagen_url: string;
}

/**
 * Filtra únicamente recetas reales únicas por nombre e imagen_url
 * para evitar cualquier repetición en el anillo 3D.
 */
function deduplicateRecipes(list: CylinderRecipe[]): CylinderRecipe[] {
  const seenNames = new Set<string>();
  const seenImages = new Set<string>();
  const unique: CylinderRecipe[] = [];

  for (const item of list) {
    const normName = (item.nombre || "").trim().toLowerCase();
    const normImg = (item.imagen_url || "").trim();
    if (!normName || !normImg) continue;
    if (seenNames.has(normName) || seenImages.has(normImg)) continue;

    seenNames.add(normName);
    seenImages.add(normImg);
    unique.push(item);
  }

  return unique;
}

export const GallerySection: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const [recipes, setRecipes] = useState<CylinderRecipe[]>([]);
  const [isPaused, setIsPaused] = useState(false);

  // Drag & rotation physics
  const isDraggingRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragMovedDistanceRef = useRef(0);
  const rotationTarget = useMotionValue(0);
  const smoothRotationY = useSpring(rotationTarget, {
    stiffness: 110,
    damping: 24,
    mass: 0.7,
  });

  useEffect(() => {
    let mounted = true;
    const loadGalleryRecipes = async () => {
      try {
        const { data } = await supabase
          .from("core_receta")
          .select("id, nombre, imagen_url")
          .not("imagen_url", "is", null)
          .order("fecha_creacion", { ascending: false })
          .limit(30);

        if (mounted && data && data.length > 0) {
          const normalized: CylinderRecipe[] = data.map((r: any) => ({
            id: r.id,
            nombre: r.nombre,
            imagen_url: r.imagen_url,
          }));

          setRecipes(deduplicateRecipes(normalized));
        }
      } catch {
        // Silencioso si falla red
      }
    };
    loadGalleryRecipes();
    return () => {
      mounted = false;
    };
  }, []);

  // Continuous 3D cylinder rotation
  useAnimationFrame((_, delta) => {
    if (
      shouldReduceMotion ||
      isPaused ||
      isDraggingRef.current ||
      recipes.length === 0
    )
      return;
    rotationTarget.set(rotationTarget.get() - delta * 0.01);
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true;
    dragStartXRef.current = e.clientX;
    dragMovedDistanceRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - dragStartXRef.current;
    dragStartXRef.current = e.clientX;
    dragMovedDistanceRef.current += Math.abs(deltaX);
    rotationTarget.set(rotationTarget.get() + deltaX * 0.22);
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
  };

  const handleCardClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (dragMovedDistanceRef.current > 8) {
      e.preventDefault();
    }
  };

  const faceCount = Math.max(recipes.length, 1);
  const angleStep = 360 / faceCount;
  // Radio simétrico amplio para cubrir de esquina a esquina con las recetas reales de la BD
  const cylinderRadius = Math.max(
    740,
    Math.round((faceCount * 290) / (2 * Math.PI))
  );

  return (
    <CaptiveScrollSection overlapPrev={true}>
      {/* Ambient Warm Center Glow */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[380px] rounded-full bg-[#c89a74]/[0.07] blur-[150px]"
        aria-hidden="true"
      />

      <div className="w-full relative z-10 flex flex-col items-center">
        {/* Centered Header */}
        <div className="text-center max-w-3xl mx-auto mb-4 md:mb-6 px-4">
          <TextReveal
            text="Una galería hecha"
            highlightText="a tu medida"
            className="text-3xl sm:text-4xl md:text-5xl mb-3"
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
              delay: shouldReduceMotion ? 0 : 0.1,
              ease: EASE_OUT_STRONG,
            }}
            className="text-xs sm:text-sm md:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed font-medium tracking-[-0.01em] max-w-2xl mx-auto"
          >
            Disfruta de una interfaz agradable y fácil de usar, diseñada para
            que encuentres lo que buscas sin complicaciones. Filtra por país,
            dificultad, cantidad de porciones y más. Guarda tus favoritas en un
            solo clic.
          </motion.p>
        </div>

        {/* Full-Width Perfectly Centered 3D Cylinder Stage */}
        <div className="relative w-full flex items-center justify-center">
          {/* Subtle edge vignettes at the extreme left and right edges */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-20 bg-gradient-to-r from-[#FBF9F6] dark:from-[#111317] to-transparent z-20"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-20 bg-gradient-to-l from-[#FBF9F6] dark:from-[#111317] to-transparent z-20"
            aria-hidden="true"
          />

          <div
            onPointerEnter={() => setIsPaused(true)}
            onPointerLeave={() => {
              setIsPaused(false);
              isDraggingRef.current = false;
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            style={{
              perspective: "1600px",
            }}
            className="relative w-full h-[350px] sm:h-[380px] py-10 flex items-center justify-center select-none cursor-grab active:cursor-grabbing overflow-visible"
          >
            <motion.div
              style={{
                z: -560,
                rotateY: smoothRotationY,
                transformStyle: "preserve-3d",
              }}
              className="relative w-[225px] sm:w-[255px] h-[240px] sm:h-[268px] mx-auto"
            >
              {recipes.map((recipe, idx) => {
                const angle = idx * angleStep;

                return (
                  <a
                    key={recipe.id}
                    href="/recipes"
                    onClick={handleCardClick}
                    draggable={false}
                    aria-label={`Ver ${recipe.nombre} en la galería de recetas`}
                    style={{
                      transform: `rotateY(${angle}deg) translateZ(${cylinderRadius}px)`,
                      transformStyle: "preserve-3d",
                      backfaceVisibility: "hidden",
                      WebkitBackfaceVisibility: "hidden",
                    }}
                    className="group absolute inset-0 rounded-2xl overflow-hidden bg-[#161920] shadow-[0_12px_28px_-6px_rgba(0,0,0,0.6)] transition-transform duration-250 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  >
                    <img
                      src={recipe.imagen_url}
                      alt={recipe.nombre}
                      draggable={false}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover rounded-2xl transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105"
                    />
                    {/* Minimal Bottom Overlay: Recipe Name Only */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 pt-12 bg-gradient-to-t from-black/85 via-black/35 to-transparent">
                      <h3 className="text-white font-bold text-sm sm:text-base tracking-[-0.01em] line-clamp-1 group-hover:text-[#eabe9b] transition-colors">
                        {recipe.nombre}
                      </h3>
                    </div>
                  </a>
                );
              })}
            </motion.div>
          </div>
        </div>
      </div>
    </CaptiveScrollSection>
  );
};

export default GallerySection;
