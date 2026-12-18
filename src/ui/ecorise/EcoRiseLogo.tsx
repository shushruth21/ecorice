import { memo } from 'react';

export interface EcoRiseLogoProps {
  readonly size?: 'sm' | 'md' | 'lg';
  readonly showWordmark?: boolean;
  readonly showTagline?: boolean;
}

const ICON_SIZES: Record<'sm' | 'md' | 'lg', number> = {
  sm: 30,
  md: 42,
  lg: 68,
};

/**
 * Lightweight original EcoRise SVG logo emblem & wordmark.
 * Crisp at favicon, HUD, tablet, and desktop hero sizes.
 */
export const EcoRiseLogo = memo(function EcoRiseLogo({
  size = 'md',
  showWordmark = true,
  showTagline = false,
}: EcoRiseLogoProps) {
  const px = ICON_SIZES[size];
  return (
    <div className={`ecorise-logo ecorise-logo-${size}`}>
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="ecorise-logo-mark"
      >
        <defs>
          <linearGradient
            id={`eco-bg-${size}`}
            x1="8"
            y1="6"
            x2="56"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1b4332" />
            <stop offset="55%" stopColor="#2d6a4f" />
            <stop offset="100%" stopColor="#40916c" />
          </linearGradient>
          <linearGradient
            id={`eco-sun-${size}`}
            x1="32"
            y1="12"
            x2="32"
            y2="38"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#ffe066" />
            <stop offset="100%" stopColor="#f4a261" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="58" height="58" rx="16" fill={`url(#eco-bg-${size})`} />
        <circle cx="32" cy="27" r="13" fill={`url(#eco-sun-${size})`} />
        <path
          d="M12 46C18 37 25 34 32 34C39 34 46 37 52 46V51C52 54.3 49.3 57 46 57H18C14.7 57 12 54.3 12 51V46Z"
          fill="#163526"
        />
        <path d="M22 44L32 20L42 44H22Z" fill="#52b788" />
        <path d="M26 44L32 25L38 44H26Z" fill="#95d5b2" />
        <rect x="30.3" y="42" width="3.4" height="10" rx="1.6" fill="#e9c46a" />
        <path d="M32 14C34.8 14 37 11.8 37 9C34.2 9 32 11.2 32 14Z" fill="#b7e4c7" />
        <path d="M32 14C29.2 14 27 11.8 27 9C29.8 9 32 11.2 32 14Z" fill="#74c69d" />
      </svg>

      {showWordmark && (
        <div className="ecorise-logo-text">
          <span className="ecorise-logo-name">EcoRise</span>
          {showTagline && (
            <span className="ecorise-logo-tagline">
              Grow Forests. Protect Wildlife. Restore Our Planet.
            </span>
          )}
        </div>
      )}
    </div>
  );
});
