/** The coin of the design: a round one with a square hole. */
export function CoinIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.667}
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="10" cy="10" r="7.92" />
      <rect x="7.33" y="7.33" width="5.33" height="5.33" rx="1" />
    </svg>
  );
}
