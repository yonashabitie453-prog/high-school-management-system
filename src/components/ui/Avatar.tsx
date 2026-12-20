import { useState } from 'react';
import { getInitials } from '../../utils/schoolMath';

interface AvatarProps {
  firstName: string;
  lastName: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
};

const TONES = [
  'bg-slate-200 text-slate-700',
  'bg-navy-100 text-navy-800',
  'bg-stone-200 text-stone-700',
  'bg-zinc-200 text-zinc-700',
];

export function Avatar({ firstName, lastName, src, size = 'sm' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const hash = (firstName.charCodeAt(0) + lastName.charCodeAt(0)) % TONES.length;
  const tone = TONES[hash];

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${firstName} ${lastName}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-md object-cover shrink-0 border border-slate-200`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} ${tone} rounded-md font-semibold flex items-center justify-center shrink-0 select-none`}
    >
      {getInitials(firstName, lastName)}
    </div>
  );
}
