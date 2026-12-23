interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 28, className }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="16"
        stroke="currentColor"
        strokeWidth="3.5"
      />
      <path
        d="M19 45V21H25.5L39 39.5V21H45.5V45H39L25.5 26.5V45H19Z"
        fill="currentColor"
      />
      <circle cx="48" cy="16" r="4.5" fill="var(--accent)" />
    </svg>
  );
}
