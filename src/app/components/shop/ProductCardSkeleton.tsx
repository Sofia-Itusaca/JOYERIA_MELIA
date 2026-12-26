/** Esqueleto de tarjeta de producto mientras carga el catálogo (mismas proporciones que la tarjeta). */
export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-jm-border bg-white" aria-hidden>
      <div className="jm-skeleton aspect-[4/3] w-full !rounded-none" />
      <div className="space-y-2 p-2 sm:p-2.5 md:p-3">
        <div className="jm-skeleton h-3.5 w-3/4" />
        <div className="flex items-end justify-between gap-2">
          <div className="jm-skeleton h-5 w-1/2" />
          <div className="jm-skeleton size-9 !rounded-full md:size-10" />
        </div>
      </div>
    </div>
  );
}
