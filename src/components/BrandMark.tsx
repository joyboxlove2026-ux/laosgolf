import React from 'react';

interface BrandMarkProps {
  className?: string;
  light?: boolean;
}

/**
 * Custom SVG Golf Club Crest & Flag Emblem for Intra Group | Green Discovery
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-8 h-8', light = false }) => {
  const strokeColor = light ? '#F7F5EF' : '#0F3D2E';
  const accentColor = '#C9A55C';

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        stroke={accentColor}
        strokeWidth="1.5"
        fill={light ? 'rgba(15, 61, 46, 0.35)' : 'rgba(15, 61, 46, 0.04)'}
      />
      <path
        d="M17 30V10.5L28.5 14.5L17 18.5"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 10.5L28.5 14.5L17 18.5V10.5Z"
        fill={accentColor}
        fillOpacity="0.9"
      />
      <ellipse
        cx="20"
        cy="30"
        rx="9"
        ry="2.5"
        stroke={strokeColor}
        strokeWidth="1.5"
      />
      <circle cx="24" cy="27.5" r="1.5" fill={accentColor} />
    </svg>
  );
};
