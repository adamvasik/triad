import React from 'react';

export interface TriadLogoProps {
  variant?: 'full' | 'mark';
  surface?: 'light' | 'dark';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const HEIGHT_CLASS_MAP: Record<NonNullable<TriadLogoProps['size']>, string> = {
  xs: 'h-5',
  sm: 'h-6',
  md: 'h-8',
  lg: 'h-9',
  xl: 'h-10',
};

export const TriadLogo: React.FC<TriadLogoProps> = ({
  variant = 'full',
  surface = 'light',
  size = 'md',
  className = '',
}) => {
  const heightClass = HEIGHT_CLASS_MAP[size];
  const imgStyle: React.CSSProperties | undefined =
    surface === 'dark'
      ? { filter: 'invert(1) hue-rotate(180deg) brightness(1.2)' }
      : undefined;

  const graphic =
    variant === 'mark' ? (
      <span className={`inline-block ${heightClass} aspect-[181/96] overflow-hidden shrink-0`}>
        <img
          src="/triad_logo_horizontal.png"
          alt="Triad"
          style={imgStyle}
          className="h-full max-w-none w-auto object-left select-none"
        />
      </span>
    ) : (
      <img
        src="/triad_logo_horizontal.png"
        alt="Triad"
        style={imgStyle}
        className={`${heightClass} w-auto max-w-full shrink-0 object-contain select-none`}
      />
    );

  return <span className={`inline-flex items-center ${className}`.trim()}>{graphic}</span>;
};

export default TriadLogo;
