import { useState, useEffect } from "react";
import { Skeleton } from "@heroui/react";
import RecipeGrid from "../../recipes/components/RecipeGrid";
import RecipeSkeleton from "../../recipes/components/RecipeSkeleton";

function CollectionDetailSkeleton() {
    return (
        <div className="flex flex-row gap-4 lg:gap-6 relative min-h-[calc(100vh-4rem)]">
            <aside className="hidden lg:block w-72 shrink-0 p-4 space-y-4">
                <Skeleton className="h-10 w-full rounded-2xl" />
                <Skeleton className="h-44 w-full rounded-3xl" />
                <Skeleton className="h-36 w-full rounded-3xl" />
            </aside>
            <section className="flex-1 px-4 lg:px-6 relative min-h-0 pb-6 space-y-6">
                <div className="pt-2">
                    <div className="p-6 sm:p-7 rounded-3xl bg-surface-card border border-border-subtle shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
                            <div className="space-y-2">
                                <Skeleton className="w-36 h-3 rounded-full" />
                                <Skeleton className="w-52 h-7 rounded-xl" />
                                <Skeleton className="w-64 h-3.5 rounded-md" />
                            </div>
                        </div>
                        <Skeleton className="w-24 h-8 rounded-2xl shrink-0" />
                    </div>
                </div>
                <Skeleton className="h-12 w-full rounded-2xl" />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pb-6">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="h-full flex flex-col min-h-[440px]">
                            <RecipeSkeleton />
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}

export default function CollectionDetail() {
    const [collectionId, setCollectionId] = useState(() => {
        if (typeof window === "undefined") return null;
        return new URLSearchParams(window.location.search).get("id");
    });
    const [collectionName, setCollectionName] = useState(() => {
        if (typeof window === "undefined") return "Colección";
        return new URLSearchParams(window.location.search).get("name") || "Colección";
    });

    useEffect(() => {
        if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const id = params.get("id");
            const name = params.get("name") || "Colección";
            setCollectionId(id);
            setCollectionName(name);
        }
    }, []);

    if (!collectionId) {
        return <CollectionDetailSkeleton />;
    }

    return (
        <RecipeGrid collectionId={collectionId} collectionTitle={`Tus Recetas de: ${collectionName}`} />
    );
}
