'use client';

interface BrandBackgroundProps {
  imageUrl?: string | null;
  blurPx?: number;
  overlayPercent?: number;
  fixed?: boolean;
  className?: string;
}

export default function BrandBackground({
  imageUrl,
  blurPx = 10,
  overlayPercent = 55,
  fixed = false,
  className = '',
}: BrandBackgroundProps) {
  const cleanUrl = (imageUrl || '').trim();
  const hasImage = /^(https?:\/\/|\/|data:image\/)/i.test(cleanUrl);
  if (!hasImage) return null;

  const safeBlur = Math.min(24, Math.max(0, Number(blurPx) || 0));
  const safeOverlay = Math.min(90, Math.max(0, Number(overlayPercent) || 0)) / 100;

  return (
    <div
      aria-hidden="true"
      className={`${fixed ? 'fixed' : 'absolute'} inset-0 overflow-hidden pointer-events-none select-none ${className}`}
    >
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-all duration-300"
        style={{
          backgroundImage: `url("${cleanUrl.replace(/"/g, '\\"')}")`,
          filter: safeBlur > 0 ? `blur(${safeBlur}px)` : undefined,
          transform: safeBlur > 0 ? 'scale(1.08)' : 'scale(1.01)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: `rgba(2, 6, 23, ${safeOverlay})`,
        }}
      />
    </div>
  );
}
