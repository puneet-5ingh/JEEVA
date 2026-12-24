export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <span aria-hidden="true" className="font-display text-3xl tracking-[0.42em] text-onyx/80">JEEVA</span>
      <span aria-hidden="true" className="jeeva-loading-line relative block h-px w-24 overflow-hidden bg-[#8A8A8A]/20" />
    </div>
  );
}
