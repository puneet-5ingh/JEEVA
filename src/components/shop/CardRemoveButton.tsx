"use client";

/** Small round × in a product card's corner (Continue browsing, Wishlist). */
export default function CardRemoveButton({ label, onClick, disabled = false }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 place-items-center rounded-full border border-white/70 bg-white/90 text-[#171717] shadow-[0_6px_16px_-8px_rgba(0,0,0,.45)] backdrop-blur transition duration-300 hover:border-[#090909] hover:bg-[#090909] hover:text-[#D4AF72] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A17A3F] disabled:opacity-50"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" /></svg>
    </button>
  );
}
