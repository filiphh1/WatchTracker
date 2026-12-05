// The round tick used everywhere (lists, episodes, seasons):
// empty ring = not watched, green disc with a check = watched. It springs a little when ticked.
import { Check } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  done: boolean;
  label: string;
  size?: 'normal' | 'small';
};

export function CheckCircle({ done, label, size = 'normal', className = '', ...button }: Props) {
  return (
    <button
      type="button"
      className={`check-circle ${size === 'small' ? 'small' : ''} ${done ? 'done' : ''} ${className}`}
      aria-label={label}
      aria-pressed={done}
      {...button}
    >
      {done && <Check size={size === 'small' ? 15 : 17} strokeWidth={3} aria-hidden="true" />}
    </button>
  );
}
