import React, { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
};

const BG_PALETTE = [
  'bg-[#7B61FF]',
  'bg-[#4B79FF]',
  'bg-[#1FBFA0]',
  'bg-[#9333EA]',
  'bg-[#EC4899]',
  'bg-[#0EA5E9]',
];

function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return BG_PALETTE[Math.abs(hash) % BG_PALETTE.length];
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const initial = (name.trim().charAt(0) || 'م').toUpperCase();

  if (!src || failed) {
    return (
      <div
        aria-label={name}
        className={`${SIZE_CLASSES[size]} ${pickColor(name)} flex shrink-0 items-center justify-center rounded-full font-bold text-white select-none ${className}`}
      >
        {initial}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${SIZE_CLASSES[size]} shrink-0 rounded-full object-cover bg-[#222030] ${className}`}
    />
  );
};
