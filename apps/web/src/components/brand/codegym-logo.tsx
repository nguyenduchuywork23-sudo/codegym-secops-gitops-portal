import React from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

export interface CodeGymLogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  priority?: boolean;
}

const DIMENSIONS: Record<NonNullable<CodeGymLogoProps['size']>, { width: number; height: number; className: string }> = {
  sm: { width: 136, height: 26, className: 'h-[24px] w-auto' },
  md: { width: 168, height: 32, className: 'h-[30px] w-auto' },
  lg: { width: 200, height: 38, className: 'h-[36px] w-auto' },
};

export function CodeGymLogo({
  variant = 'dark',
  size = 'md',
  className,
  priority = true,
}: CodeGymLogoProps) {
  const src =
    variant === 'dark' ? '/brand/codegym-logo-dark.png' : '/brand/codegym-logo-light.png';
  const dim = DIMENSIONS[size];

  return (
    <Image
      src={src}
      alt="CodeGym"
      width={dim.width}
      height={dim.height}
      priority={priority}
      unoptimized
      className={cn('select-none object-contain', dim.className, className)}
    />
  );
}
