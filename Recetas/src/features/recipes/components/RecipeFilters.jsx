import React, { useState } from "react";
import FireContainer from "./FireContainer";
import { Button, Tooltip } from "@heroui/react";
import FilterMultiSelect from "./FilterMultiSelect";
import { getCategoryIcon } from "./categoryIcons";
import { supabase } from "../../../lib/supabaseClient";
// Iconos premium, sólidos y limpios para el Mini-Sidebar
const GlobeIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const LeafIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 21.5V11m0-1c0-3.5 2.5-6 6-6 0 3.5-2.5 6-6 6zM12 10c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6z" />
  </svg>
);

const ForkIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 4v5M15 4v5M7 4v5m4 5v7M11 14c-2.5 0-4-1.5-4-4V4h8v6c0 2.5-1.5 4-4 4z" />
  </svg>
);

const FireOutlineIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
  </svg>
);

const FilterIcon = () => (
  <svg className="w-6 h-6 text-gray-700 dark:text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
  </svg>
);

const RecipeFilters = ({
  selectedTipos = [],
  setSelectedTipos,
  selectedEstilos = [],
  setSelectedEstilos,
  selectedPortions, 
  setSelectedPortions, 
  selectedCountries = [],
  setSelectedCountries,
  recipes = [],
  selectedDifficulty,
  setSelectedDifficulty,
  resetFilters,
  isOpen: controlledOpen,
  setIsOpen: controlledSetIsOpen,
  activeFilterCount: externalActiveCount,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = controlledSetIsOpen || setInternalOpen;
  const [paises, setPaises] = useState([]);
  const [tiposPlato, setTiposPlato] = useState([]);
  const [dietas, setDietas] = useState([]);

  React.useEffect(() => {
    const fetchTaxonomies = async () => {
      const { data: paisesData } = await supabase.from('core_pais').select('nombre').order('nombre');
      const { data: tiposData } = await supabase.from('core_tipoplato').select('nombre').order('nombre');
      const { data: dietasData } = await supabase.from('core_estilovida').select('nombre').order('nombre');

      if (paisesData) setPaises(paisesData.map(d => d.nombre).filter(Boolean));
      if (tiposData) setTiposPlato(tiposData.map(d => d.nombre).filter(Boolean));
      if (dietasData) setDietas(dietasData.map(d => d.nombre).filter(Boolean));
    };
    fetchTaxonomies();
  }, []);

  const toggleIn = (list, setList) => (item) =>
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const toggleTipo = toggleIn(selectedTipos, setSelectedTipos);
  const toggleEstilo = toggleIn(selectedEstilos, setSelectedEstilos);

  const toggleCountry = (c) => {
    setSelectedCountries(
      selectedCountries.includes(c)
        ? selectedCountries.filter((x) => x !== c)
        : [...selectedCountries, c]
    );
  };

  // Conteos "facetados": cada opción muestra cuántas recetas quedarían si la eliges,
  // respetando los demás filtros activos (el grupo propio se excluye de la restricción).
  const { tipoCounts, estiloCounts, countryCounts } = React.useMemo(() => {
    const passTipo = (r) => selectedTipos.length === 0 || selectedTipos.includes(r.tipo_plato_detalle?.nombre);
    const estilosOf = (r) => (r.estilos_vida_detalle || []).map((e) => e?.nombre);
    const passEstilo = (r) => {
      if (selectedEstilos.length === 0) return true;
      const n = estilosOf(r);
      return selectedEstilos.every((e) => n.includes(e));
    };
    const passCountry = (r) => selectedCountries.length === 0 || selectedCountries.includes(r.pais_nombre);

    const tipo = {};
    const estilo = {};
    const country = {};
    paises.forEach((p) => (country[p] = 0));
    tiposPlato.forEach((t) => (tipo[t] = 0));
    dietas.forEach((d) => (estilo[d] = 0));

    recipes.forEach((r) => {
      // Tipo de plato: respeta estilo + país
      if (passEstilo(r) && passCountry(r)) {
        const t = r.tipo_plato_detalle?.nombre;
        if (t) tipo[t] = (tipo[t] || 0) + 1;
      }
      // País: respeta tipo + estilo
      if (passTipo(r) && passEstilo(r) && r.pais_nombre) {
        country[r.pais_nombre] = (country[r.pais_nombre] || 0) + 1;
      }
      // Estilo de vida (AND): respeta tipo + país y los estilos ya elegidos
      if (passTipo(r) && passCountry(r)) {
        const n = estilosOf(r);
        if (selectedEstilos.every((e) => n.includes(e))) {
          n.forEach((e) => {
            if (e && !selectedEstilos.includes(e)) estilo[e] = (estilo[e] || 0) + 1;
          });
          selectedEstilos.forEach((e) => (estilo[e] = (estilo[e] || 0) + 1));
        }
      }
    });
    return { tipoCounts: tipo, estiloCounts: estilo, countryCounts: country };
  }, [recipes, selectedTipos, selectedEstilos, selectedCountries, paises, tiposPlato, dietas]);

  const getActiveFilterCount = () => {
    if (typeof externalActiveCount === 'number') return externalActiveCount;
    let count = selectedTipos.length + selectedEstilos.length;
    count += selectedCountries.length;
    if (selectedDifficulty > 0) count++;
    return count;
  };

  const activeCount = getActiveFilterCount();

  return (
    <>
      {/* Wrapper dinámico para el DOM (Push Layout solo en desktop >= md). En móvil usa z-[120] al abrir para quedar sobre Navbar z-[100] */}
      <div 
        className={`shrink-0 transition-all duration-300 ease-in-out relative 
          ${isOpen ? 'z-[120] md:z-40 w-0 md:w-[280px] lg:w-[320px]' : 'z-40 hidden md:block md:w-[80px]'}`
        }
      >
        {/* Overlay Oscuro para móviles (< md) - Desenfoca el fondo pero no empuja */}
        {isOpen && (
          <div 
            className="fixed inset-0 bg-black/50 dark:bg-black/80 z-[115] md:hidden transition-opacity backdrop-blur-sm"
            style={{ left: 0 }}
            onClick={() => setIsOpen(false)}
          />
        )}

        {/* Sidebar Físico: 'fixed' sobre el navbar en móvil (drawer lateral izquierdo), 'sticky' en desktop */}
        <aside className={`
          ${isOpen ? 'fixed top-0 h-[100dvh] z-[120] md:sticky md:top-[5.5rem] md:h-[calc(100vh-6.5rem)] md:z-40' : 'hidden md:flex md:sticky md:top-[5.5rem] md:h-[calc(100vh-6.5rem)] md:z-40'} 
          left-0 bg-surface-elevated md:bg-surface-card border-r border-border-subtle 
          flex-col transition-all duration-300 ease-in-out
          rounded-r-3xl
          ${isOpen ? 'flex w-[85vw] max-w-[320px] shadow-2xl md:shadow-none md:w-[280px] lg:w-[320px] translate-x-0' : 'w-[80px] translate-x-0'}
        `}>
          
          {/* Header */}
          <div className={`shrink-0 rounded-tr-3xl border-b border-border-subtle transition-colors flex items-center ${isOpen ? 'justify-between px-6 py-5' : 'justify-center py-5 cursor-pointer hover:bg-surface-muted'}`} onClick={() => !isOpen && setIsOpen(true)}>
            {isOpen ? (
              <div>
                <h2 className="text-xl font-bold text-text-main tracking-tight flex items-center gap-2">
                  Filtros
                  {getActiveFilterCount() > 0 && (
                    <span className="bg-brand-primary text-white text-xs px-2 py-0.5 rounded-full font-bold">
                      {getActiveFilterCount()}
                    </span>
                  )}
                </h2>
                <p className="text-sm text-text-subtle mt-1">
                  Refina tu búsqueda
                </p>
              </div>
            ) : (
              <div className="relative">
                <FilterIcon />
                {getActiveFilterCount() > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3 rounded-full bg-brand-primary border-2 border-surface-card"></span>
                )}
              </div>
            )}
            
            {/* Click chevron to toggle desktop */}
            <button 
              onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); }} 
              className="text-text-subtle hover:text-text-main p-1.5 rounded-full hover:bg-surface-muted transition-colors hidden md:block"
              aria-label={isOpen ? "Colapsar filtros" : "Expandir filtros"}
            >
              <svg className={`w-5 h-5 transition-transform duration-300 ${isOpen ? '' : 'rotate-180'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            {/* Click X to close mobile */}
            <button 
              onClick={(e) => { e.stopPropagation(); setIsOpen(false); }} 
              className="md:hidden text-text-subtle hover:text-text-main p-2 rounded-full hover:bg-surface-muted transition-colors"
              aria-label="Cerrar filtros"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>

          <div className={`flex flex-1 flex-col overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-border-subtle ${isOpen ? 'p-6 gap-8' : 'p-3 py-6 items-center gap-6'}`}>
            
            {/* Origen / País */}
            <section className={`flex flex-col ${isOpen ? 'gap-3' : 'items-center gap-1 cursor-pointer'}`} onClick={() => !isOpen && setIsOpen(true)}>
              {isOpen ? (
                <h3 className="text-xs font-semibold text-text-subtle uppercase tracking-wider flex items-center gap-2">
                  <GlobeIcon /> Origen
                </h3>
              ) : (
                <Tooltip content="Origen / País" placement="right">
                  <div className="p-3 bg-surface-muted text-text-muted rounded-xl hover:bg-surface-muted/80 transition opacity-80 hover:opacity-100">
                    <GlobeIcon />
                  </div>
                </Tooltip>
              )}
              
              {isOpen && (
                <FilterMultiSelect
                  label="País"
                  ariaLabel="Filtrar por país"
                  placeholder="Todos los países"
                  items={paises}
                  selected={selectedCountries}
                  onToggle={toggleCountry}
                  onClear={() => setSelectedCountries([])}
                  counts={countryCounts}
                />
              )}
            </section>

            {/* Separador */}
            <div className="h-px w-full bg-border-subtle rounded-full shrink-0" />

            {/* Dificultad */}
            <section className={`flex flex-col ${isOpen ? 'gap-3' : 'items-center gap-1 cursor-pointer'}`} onClick={() => !isOpen && setIsOpen(true)}>
              {isOpen ? (
                <h3 className="text-xs font-semibold text-text-subtle uppercase tracking-wider flex items-center gap-2">
                  <FireOutlineIcon /> Dificultad
                </h3>
              ) : (
                <Tooltip content="Dificultad" placement="right">
                  <div className="p-3 bg-surface-muted text-text-muted rounded-xl hover:bg-surface-muted/80 transition opacity-80 hover:opacity-100">
                    <FireOutlineIcon />
                  </div>
                </Tooltip>
              )}

              {isOpen && (
                <div className="bg-surface-muted/60 p-4 rounded-xl border border-border-subtle flex justify-center shadow-inner">
                  <FireContainer
                    selectedDifficulty={selectedDifficulty}
                    setSelectedDifficulty={setSelectedDifficulty}
                  />
                </div>
              )}
            </section>

            {/* Separador */}
            <div className="h-px w-full bg-border-subtle rounded-full shrink-0" />

            {/* Dietas e Intolerancias */}
            <section className={`flex flex-col ${isOpen ? 'gap-3' : 'items-center gap-1 cursor-pointer'}`} onClick={() => !isOpen && setIsOpen(true)}>
              {isOpen ? (
                <h3 className="text-xs font-semibold text-text-subtle uppercase tracking-wider flex items-center gap-2">
                  <LeafIcon /> Estilo de Vida
                </h3>
              ) : (
                <Tooltip content="Estilo de Vida (Categorías)" placement="right">
                  <div className="p-3 bg-surface-muted text-text-muted rounded-xl hover:bg-surface-muted/80 transition opacity-80 hover:opacity-100">
                    <LeafIcon />
                  </div>
                </Tooltip>
              )}
              
              {isOpen && (
                <FilterMultiSelect
                  label="Estilo de Vida"
                  placeholder="Cualquier estilo de vida"
                  items={dietas}
                  selected={selectedEstilos}
                  onToggle={toggleEstilo}
                  onClear={() => setSelectedEstilos([])}
                  counts={estiloCounts}
                  getIcon={getCategoryIcon}
                  searchThreshold={7}
                />
              )}
            </section>

            {/* Separador */}
            <div className="h-px w-full bg-border-subtle rounded-full shrink-0" />

            {/* Tipo de Plato */}
            <section className={`flex flex-col ${isOpen ? 'gap-3' : 'items-center gap-1 cursor-pointer'}`} onClick={() => !isOpen && setIsOpen(true)}>
              {isOpen ? (
                <h3 className="text-xs font-semibold text-text-subtle uppercase tracking-wider flex items-center gap-2">
                  <ForkIcon /> Tipo de Plato
                </h3>
              ) : (
                  <Tooltip content="Tipo de Plato" placement="right">
                    <div className="p-3 bg-surface-muted text-text-muted rounded-xl hover:bg-surface-muted/80 transition opacity-80 hover:opacity-100">
                      <ForkIcon />
                    </div>
                  </Tooltip>
              )}
              {isOpen && (
                <FilterMultiSelect
                  label="Tipo de Plato"
                  placeholder="Todos los tipos de plato"
                  items={tiposPlato}
                  selected={selectedTipos}
                  onToggle={toggleTipo}
                  onClear={() => setSelectedTipos([])}
                  counts={tipoCounts}
                  getIcon={getCategoryIcon}
                  searchThreshold={7}
                />
              )}
            </section>

          </div>

          {/* Pie / Reset */}
          <div className={`shrink-0 rounded-br-3xl border-t border-border-subtle mt-auto transition-all overflow-hidden ${isOpen ? 'p-5' : 'p-4 flex items-center justify-center'}`}>
            {isOpen ? (
              <Button
                className={`w-full font-bold transition-colors ${
                  activeCount > 0
                    ? 'shadow-md bg-red-600 text-white hover:bg-red-700'
                    : 'bg-surface-muted text-text-subtle border border-border-subtle hover:text-text-main'
                }`}
                variant="solid"
                onPress={() => {
                  resetFilters();
                  if (window.innerWidth < 768) setIsOpen(false);
                }}
                radius="md"
              >
                Limpiar filtros
              </Button>
            ) : (
              <button 
                className="text-gray-400 hover:text-red-600 transition-colors p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-950/30"
                onClick={(e) => { e.stopPropagation(); resetFilters(); }}
                title="Limpiar filtros"
                aria-label="Limpiar filtros"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            )}
          </div>
        </aside>
      </div>
    </>
  );
};

export default RecipeFilters;
