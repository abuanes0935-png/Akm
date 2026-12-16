import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export const ProductImage: React.FC<ProductImageProps> = ({ src, alt, className = 'h-10 w-10' }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-500`}
        aria-label={alt}
      >
        <Smartphone className="h-4 w-4" />
      </div>
    );
  }

  const resolvedSrc = src.startsWith('/src/') ? `.${src}` : src;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover`}
    />
  );
};
