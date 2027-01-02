/**
 * Bespoke geometric Opervia logo mark:
 * Two interlocking precision arcs representing Inventory + Orders synchronized in one atomic flow.
 */
export function OperviaLogo({ size = 28, showWordmark = true, className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="opLogoGrad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14b8a6" />
            <stop offset="100%" stopColor="#0f766e" />
          </linearGradient>
          <linearGradient id="opLogoInner" x1="10" y1="10" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#99f6e4" />
            <stop offset="100%" stopColor="#2dd4bf" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill="url(#opLogoGrad)" />
        {/* Precision interlocking orbital ring */}
        <path
          d="M18 8.5C12.753 8.5 8.5 12.753 8.5 18C8.5 23.247 12.753 27.5 18 27.5"
          stroke="#ffffff"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M18 27.5C23.247 27.5 27.5 23.247 27.5 18C27.5 12.753 23.247 8.5 18 8.5"
          stroke="url(#opLogoInner)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray="16 5"
        />
        {/* Synced center node */}
        <circle cx="18" cy="18" r="3.4" fill="#ffffff" />
      </svg>
      {showWordmark && (
        <span className="font-semibold tracking-[-0.025em] leading-none">
          Opervia
        </span>
      )}
    </span>
  );
}
