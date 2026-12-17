import React from 'react';
import abLogoInline from '../../assets/images/ab_logo_inline.jpg?inline';
import abBadgeInline from '../../assets/images/ab_badge_inline.jpg?inline';

export const BRAND_LOGO_SRC: string = abLogoInline;
export const BRAND_BADGE_SRC: string = abBadgeInline;

interface BrandLogoProps {
  variant?: 'icon' | 'badge';
  alt?: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'icon',
  alt = 'AB Mobile',
  className = 'h-9 w-9 rounded-lg object-cover',
}) => {
  const isBadge = variant === 'badge';
  return (
    <img
      src={isBadge ? BRAND_BADGE_SRC : BRAND_LOGO_SRC}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="sync"
      draggable={false}
      className={`${isBadge ? 'bg-white' : 'bg-[#0A162E]'} ${className}`}
    />
  );
};
