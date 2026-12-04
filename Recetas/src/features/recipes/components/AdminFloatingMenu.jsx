import React, { useState } from 'react';
import { Modal, Button, useOverlayState } from "@heroui/react";
import { BarChart3, Plus, Tag, Apple, Pencil, Trash2, ShieldCheck } from "lucide-react";
import { useAuth } from '@/features/auth/context/AuthContext';
import { supabase } from '@/lib/supabaseClient';

function FloatingTooltip({ title, description, dotColor }) {
    return (
        <div
            role="tooltip"
            className="pointer-events-none absolute bottom-[calc(100%+14px)] left-1/2 -translate-x-1/2 z-[90] opacity-0 translate-y-2 scale-95 group-hover/adminbtn:opacity-100 group-hover/adminbtn:translate-y-0 group-hover/adminbtn:scale-100 group-focus-within/adminbtn:opacity-100 group-focus-within/adminbtn:translate-y-0 group-focus-within/adminbtn:scale-100 transition-all duration-200 ease-out"
        >
            <div className="relative rounded-2xl bg-surface-elevated text-text-main border border-border-subtle shadow-[0_12px_30px_rgba(32,27,24,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.5)] px-3.5 py-2.5 whitespace-nowrap transition-colors">
                <div className="flex items-center gap-2.5">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                    <div className="flex flex-col leading-tight text-left">
                        <span className="font-bold text-xs tracking-tight text-text-main">
                            {title}
                        </span>
                        <span className="text-[11px] text-text-muted font-medium mt-0.5">
                            {description}
                        </span>
                    </div>
                </div>
                <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-surface-elevated border-r border-b border-border-subtle"
                />
            </div>
        </div>
    );
}

export default function AdminFloatingMenu({ selectedRecipes = [], onDeleteSuccess, onClearSelection }) {
    const { session } = useAuth();
    const state = useOverlayState();
    const [isDeleting, setIsDeleting] = useState(false);

    const hasSelection = selectedRecipes?.length > 0;
    const isSingleSelection = selectedRecipes?.length === 1;

    const handleDelete = async (onClose) => {
        setIsDeleting(true);
        try {
            // Borrar referencias en cascada manualmente
            await supabase.from('core_recetaingrediente').delete().in('receta_id', selectedRecipes);
            await supabase.from('core_receta_estilos_vida').delete().in('receta_id', selectedRecipes);
            await supabase.from('core_coleccion_receta').delete().in('receta_id', selectedRecipes);
            await supabase.from('core_recetalike').delete().in('receta_id', selectedRecipes);

            const { error } = await supabase
                .from('core_receta')
                .delete()
                .in('id', selectedRecipes);
            if (error) throw error;
            onDeleteSuccess && onDeleteSuccess(selectedRecipes);
            onClose();
        } catch (error) {
            console.error("Error al eliminar", error);
            alert("Hubo un error al eliminar las recetas: " + error.message);
        } finally {
            setIsDeleting(false);
        }
    };

    const adminActions = [
        {
            id: 'dashboard',
            label: "Dashboard",
            description: "Analíticas, historiales y panel general",
            icon: <BarChart3 className="w-5 h-5" />,
            action: () => { window.location.href = '/admin/dashboard'; },
            color: "text-white",
            bg: "bg-indigo-600",
            bgHover: "hover:bg-indigo-700",
            dotColor: "bg-indigo-400"
        },
        {
            id: 'new_recipe',
            label: "Crear Nueva Receta",
            description: "Abrir editor culinario",
            icon: <Plus className="w-5 h-5" />,
            action: () => { window.location.href = '/admin/recipe-editor'; },
            color: "text-white",
            bg: "bg-[#A0522D]",
            bgHover: "hover:bg-[#8B4513]",
            dotColor: "bg-[#f0a262]"
        },
        {
            id: 'taxonomies',
            label: "Gestionar Clasificaciones",
            description: "Países, tipos de plato y dietas",
            icon: <Tag className="w-5 h-5" />,
            action: () => { window.location.href = '/admin/taxonomy-manager'; },
            color: "text-white",
            bg: "bg-[#4A5568]",
            bgHover: "hover:bg-[#2D3748]",
            dotColor: "bg-slate-300"
        },
        {
            id: 'ingredients',
            label: "Gestionar Ingredientes",
            description: "Catálogo nutricional y demanda IA",
            icon: <Apple className="w-5 h-5" />,
            action: () => { window.location.href = '/admin/ingredient-manager'; },
            color: "text-white",
            bg: "bg-[#2E8B57]",
            bgHover: "hover:bg-[#236B43]",
            dotColor: "bg-emerald-400"
        }
    ];

    if (hasSelection) {
        if (isSingleSelection) {
            adminActions.push({
                id: 'edit_recipe',
                label: "Editar Receta",
                description: `Modificar receta #${selectedRecipes[0]}`,
                icon: <Pencil className="w-5 h-5" />,
                action: () => { window.location.href = `/admin/recipe-editor?id=${selectedRecipes[0]}`; },
                color: "text-white",
                bg: "bg-blue-600",
                bgHover: "hover:bg-blue-700",
                dotColor: "bg-blue-400"
            });
        }

        adminActions.push({
            id: 'delete_recipes',
            label: `Eliminar (${selectedRecipes.length})`,
            description: "Borrar receta(s) seleccionada(s)",
            icon: <Trash2 className="w-5 h-5" />,
            action: state.open,
            color: "text-white",
            bg: "bg-red-600",
            bgHover: "hover:bg-red-700",
            dotColor: "bg-red-400"
        });
    }

    return (
        <div className="sticky bottom-6 z-50 flex justify-center w-full pointer-events-none px-4">
            <div className="pointer-events-auto bg-surface-elevated shadow-[0_8px_30px_rgba(32,27,24,0.14)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] border border-border-subtle rounded-[2rem] px-5 py-3 flex items-center gap-3 transition-colors overflow-visible">

                {/* Admin Badge Prefix */}
                <div className="relative group/adminbtn pr-4 mr-1 border-r border-border-subtle flex items-center select-none">
                    <button
                        type="button"
                        onClick={() => hasSelection && onClearSelection && onClearSelection()}
                        className={`flex items-center gap-2 text-xs font-black tracking-widest text-brand-primary uppercase ${hasSelection ? 'cursor-pointer hover:opacity-80' : 'cursor-default'}`}
                        aria-label={hasSelection ? "Limpiar selección de recetas" : "Panel de Administración"}
                    >
                        <ShieldCheck className="w-4 h-4" />
                        Admin
                    </button>
                    <FloatingTooltip
                        title={hasSelection ? "Limpiar selección" : "Panel Administrador"}
                        description={
                            hasSelection
                                ? `${selectedRecipes.length} receta(s) seleccionada(s)`
                                : "Accesos rápidos de administración"
                        }
                        dotColor="bg-brand-primary"
                    />
                </div>

                {adminActions.map((item) => (
                    <div key={item.id} className="relative group/adminbtn flex items-center justify-center">
                        <button
                            type="button"
                            onClick={item.action}
                            aria-label={`${item.label}: ${item.description}`}
                            className={`w-10 h-10 flex items-center justify-center rounded-full transition-all duration-300 ${item.color} ${item.bg} ${item.bgHover} shadow-md hover:scale-105 hover:-translate-y-1 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#A0522D]`}
                        >
                            {item.icon}
                        </button>
                        <FloatingTooltip
                            title={item.label}
                            description={item.description}
                            dotColor={item.dotColor}
                        />
                    </div>
                ))}
            </div>

            <Modal>
                <Modal.Backdrop isOpen={state.isOpen} onOpenChange={state.setOpen}>
                    <Modal.Container>
                        <Modal.Dialog className="bg-surface-elevated text-text-main border border-border-subtle rounded-3xl shadow-2xl">
                            <Modal.Header>
                                <Modal.Heading className="text-red-600 dark:text-red-400">Confirmar Eliminación</Modal.Heading>
                            </Modal.Header>
                            <Modal.Body>
                                <p className="text-text-muted text-sm">¿Estás seguro de que deseas eliminar {selectedRecipes.length} receta(s)? Esta acción no se puede deshacer.</p>
                            </Modal.Body>
                            <Modal.Footer>
                                <Button variant="light" onPress={state.close} disabled={isDeleting}>Cancelar</Button>
                                <Button color="danger" onPress={() => handleDelete(state.close)} isLoading={isDeleting}>
                                    Eliminar Definitivamente
                                </Button>
                            </Modal.Footer>
                        </Modal.Dialog>
                    </Modal.Container>
                </Modal.Backdrop>
            </Modal>
        </div>
    );
}
