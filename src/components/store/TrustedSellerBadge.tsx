/** Small "Trusted Seller" mark for buyer pages. Shown only when the seller meets every badge rule. */
export default function TrustedSellerBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 border border-[#7E7E7E]/50 bg-[#F7F7F7] px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[#616161] ${className}`}
      title="Ships on time, few returns and cancellations, and well rated by buyers over the last 90 days"
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3" fill="currentColor">
        <path d="M8 1l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 10.8 4.2 12.8l.7-4.3-3.1-3 4.3-.6z" />
      </svg>
      Trusted Seller
    </span>
  );
}
