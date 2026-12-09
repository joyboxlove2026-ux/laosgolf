import React, { useState } from 'react';
import { BrandMark } from './BrandMark.tsx';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle = 'Green Discovery Laos',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F3D2E] via-[#174E3B] to-[#0A2B20] text-[#F7F5EF] p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <BrandMark light className="w-10 h-10 mb-2 opacity-90" />
        <span className="font-serif-accent text-sm tracking-wider text-[#C9A55C]">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
