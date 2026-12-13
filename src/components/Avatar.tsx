import { useState } from 'react';
import { getInitials, isSafeMediaUrl } from '../lib/format';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function Avatar({ src, name, size = 'md', isOnline, className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImage = !failed && isSafeMediaUrl(src);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {showImage ? (
        <img
          src={src!}
          alt={`${name} profile photo`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover bg-slate-100 border border-slate-200`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} rounded-full bg-slate-200 text-slate-700 font-display font-semibold flex items-center justify-center border border-slate-200 select-none`}
        >
          {getInitials(name)}
        </div>
      )}
      {isOnline ? (
        <span
          title="Online now"
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-600 ring-2 ring-white"
        />
      ) : null}
    </div>
  );
}
