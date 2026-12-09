import React from 'react';

interface FolioShelfLogoProps {
  className?: string;
}

export const FolioShelfLogo: React.FC<FolioShelfLogoProps> = ({ className = 'w-9 h-9' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fs-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e1714" />
          <stop offset="100%" stopColor="#0b0908" />
        </linearGradient>
        <linearGradient id="fs-gold" x1="10" y1="48" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f3cf82" />
          <stop offset="55%" stopColor="#d49b42" />
          <stop offset="100%" stopColor="#9f6823" />
        </linearGradient>
        <linearGradient id="fs-book1" x1="14" y1="15" x2="24" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a33240" />
          <stop offset="100%" stopColor="#651822" />
        </linearGradient>
        <linearGradient id="fs-book2" x1="26" y1="19" x2="36" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#266155" />
          <stop offset="100%" stopColor="#143730" />
        </linearGradient>
        <linearGradient id="fs-book3" x1="38" y1="16" x2="51" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#eab75e" />
          <stop offset="100%" stopColor="#b17424" />
        </linearGradient>
      </defs>

      {/* Dark obsidian badge */}
      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#fs-bg)" />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="14"
        stroke="#e2bc71"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />

      {/* Left upright book */}
      <rect x="13" y="14" width="10" height="31" rx="2.4" fill="url(#fs-book1)" />
      <rect x="15.5" y="18.5" width="5" height="1.6" rx="0.8" fill="#f5d996" fillOpacity="0.9" />
      <rect x="15.5" y="39.5" width="5" height="1.6" rx="0.8" fill="#f5d996" fillOpacity="0.7" />

      {/* Center upright book with bookmark ribbon */}
      <rect x="25" y="18" width="10" height="27" rx="2.4" fill="url(#fs-book2)" />
      <path d="M28.5 18H31.5V25L30 23.6L28.5 25V18Z" fill="#f4cf7a" />
      <rect x="27.5" y="39.5" width="5" height="1.6" rx="0.8" fill="#e6ca86" fillOpacity="0.7" />

      {/* Right leaning accent volume */}
      <g transform="rotate(-10 44.5 44)">
        <rect x="40" y="16" width="10.5" height="29" rx="2.5" fill="url(#fs-book3)" />
        <rect x="42.5" y="20.5" width="5.5" height="1.8" rx="0.9" fill="#23160f" fillOpacity="0.45" />
        <rect x="42.5" y="39" width="5.5" height="1.8" rx="0.9" fill="#23160f" fillOpacity="0.45" />
      </g>

      {/* Sleek beveled gold shelf plank */}
      <rect x="10" y="45.5" width="44" height="5.5" rx="2.75" fill="url(#fs-gold)" />
      <rect x="12" y="46.2" width="40" height="1.2" rx="0.6" fill="#fff2cc" fillOpacity="0.55" />
    </svg>
  );
};
