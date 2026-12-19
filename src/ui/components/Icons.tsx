/** Hand-drawn SVG glyphs. All original, drawn for this project. */
import type { ReactNode } from 'react';

interface IconProps {
  size?: number;
  color?: string;
  className?: string;
}

const Svg = ({ size = 16, className, children, vb = '0 0 24 24' }: { size?: number; className?: string; children: ReactNode; vb?: string }) => (
  <svg width={size} height={size} viewBox={vb} className={className} aria-hidden="true">
    {children}
  </svg>
);

/** The five Hours' glyphs (spec: half sun, rayed disc, hourglass, crescent, lantern). */
export function HourGlyph({ hour, size = 16, color = 'currentColor', className }: IconProps & { hour: string }) {
  switch (hour) {
    case 'dawn':
      return (
        <Svg size={size} className={className}>
          <path d="M5 15 a7 7 0 0 1 14 0z" fill={color} />
          <rect x="2" y="16.5" width="20" height="2.2" rx="1.1" fill={color} />
          <g stroke={color} strokeWidth="1.8" strokeLinecap="round">
            <line x1="12" y1="3" x2="12" y2="5.5" />
            <line x1="4.6" y1="6.6" x2="6.3" y2="8.3" />
            <line x1="19.4" y1="6.6" x2="17.7" y2="8.3" />
          </g>
        </Svg>
      );
    case 'noon':
      return (
        <Svg size={size} className={className}>
          <circle cx="12" cy="12" r="5" fill={color} />
          <g stroke={color} strokeWidth="2" strokeLinecap="round">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <line key={a} x1="12" y1="2.5" x2="12" y2="4.8" transform={`rotate(${a} 12 12)`} />
            ))}
          </g>
        </Svg>
      );
    case 'gloam':
      return (
        <Svg size={size} className={className}>
          <rect x="5" y="2.5" width="14" height="2.4" rx="1" fill={color} />
          <rect x="5" y="19.1" width="14" height="2.4" rx="1" fill={color} />
          <path d="M7 5 h10 c0 4 -3.5 5.5 -3.5 7 s3.5 3 3.5 7 h-10 c0 -4 3.5 -5.5 3.5 -7 s-3.5 -3 -3.5 -7z" fill="none" stroke={color} strokeWidth="1.8" />
          <path d="M9.2 17.6 h5.6 c-0.6 -1.6 -2 -2.4 -2.8 -3 c-0.8 0.6 -2.2 1.4 -2.8 3z" fill={color} />
        </Svg>
      );
    case 'midnight':
      return (
        <Svg size={size} className={className}>
          <path d="M15.5 3.2 a9 9 0 1 0 5.3 13.6 a7.2 7.2 0 1 1 -5.3 -13.6z" fill={color} />
        </Svg>
      );
    case 'vigil':
      return (
        <Svg size={size} className={className}>
          <path d="M10 2.5 h4 v2 h-4z" fill={color} />
          <path d="M7 5.5 h10 l-1.4 2.4 h-7.2z" fill={color} />
          <rect x="7.8" y="8.2" width="1.6" height="10" fill={color} />
          <rect x="14.6" y="8.2" width="1.6" height="10" fill={color} />
          <path d="M12 10 c-1.6 2 -1.6 4.4 0 6 c1.6 -1.6 1.6 -4 0 -6z" fill={color} />
          <path d="M7 18.4 h10 l-1 2.6 h-8z" fill={color} />
        </Svg>
      );
    default:
      return (
        <Svg size={size} className={className}>
          <path d="M12 3 l8 9 l-8 9 l-8 -9z" fill="none" stroke={color} strokeWidth="2" />
        </Svg>
      );
  }
}

export const SwordIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <path d="M19.5 3 L21 4.5 L10 15.5 L8.5 14z" fill={color} />
    <path d="M5 13 l6 6 l-1.4 1.4 l-1.6 -1.6 l-2.6 2.6 l-1.8 -1.8 l2.6 -2.6 l-1.6 -1.6z" fill={color} />
  </Svg>
);

export const ShieldIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <path d="M12 2.5 L20 5.5 V11 c0 5 -3.4 8.6 -8 10.5 C7.4 19.6 4 16 4 11 V5.5z" fill={color} />
  </Svg>
);

export const HeartIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <path d="M12 20.5 C5 15.6 2.5 12.4 2.5 8.6 A4.6 4.6 0 0 1 12 6.4 A4.6 4.6 0 0 1 21.5 8.6 C21.5 12.4 19 15.6 12 20.5z" fill={color} />
  </Svg>
);

export const CoinIcon = ({ size, className }: IconProps) => (
  <Svg size={size} className={className}>
    <circle cx="12" cy="12" r="9" fill="#F5C451" />
    <circle cx="12" cy="12" r="6.2" fill="none" stroke="#B8862A" strokeWidth="1.4" />
    <path d="M12 8 l1.2 2.8 l3 .3 l-2.3 2 l.7 3 l-2.6 -1.6 l-2.6 1.6 l.7 -3 l-2.3 -2 l3 -.3z" fill="#B8862A" />
  </Svg>
);

export const UpIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <path d="M12 3 l7 8 h-4.5 v9 h-5 v-9 H5z" fill={color} />
  </Svg>
);

export const SwirlIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <path d="M12 12 m-1 0 a1.5 1.5 0 1 1 3 0 a3.5 3.5 0 0 1 -7 0 a5.5 5.5 0 0 1 11 0 a7.5 7.5 0 0 1 -15 0" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
  </Svg>
);

export const ZzzIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <path d="M4 6 h7 l-7 8 h7 M13 4 h5 l-5 6 h5 M14 15 h5 l-5 6 h5" fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
  </Svg>
);

export const DeckIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <rect x="7" y="3" width="12" height="16" rx="2" fill="none" stroke={color} strokeWidth="1.8" />
    <path d="M5 6 v13 a2 2 0 0 0 2 2 h9" fill="none" stroke={color} strokeWidth="1.8" />
  </Svg>
);

export const SoundIcon = ({ size, on, color = 'currentColor', className }: IconProps & { on: boolean }) => (
  <Svg size={size} className={className}>
    <path d="M4 9 h4 l5 -4 v14 l-5 -4 h-4z" fill={color} />
    {on ? (
      <path d="M16 8.5 a5 5 0 0 1 0 7 M18.5 6 a8.5 8.5 0 0 1 0 12" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    ) : (
      <path d="M16 9 l5 6 M21 9 l-5 6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    )}
  </Svg>
);

export const MenuIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <g fill={color}>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </g>
  </Svg>
);

export const LockIcon = ({ size, color = 'currentColor', className }: IconProps) => (
  <Svg size={size} className={className}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" fill={color} />
    <path d="M8 10.5 v-3 a4 4 0 0 1 8 0 v3" fill="none" stroke={color} strokeWidth="2.2" />
  </Svg>
);

/** Status effects. */
export function StatusIcon({ status, size = 14 }: { status: string; size?: number }) {
  switch (status) {
    case 'strength':
      return <UpIcon size={size} color="#ff9a7a" />;
    case 'weak':
      return (
        <Svg size={size}>
          <path d="M5 20 L19 4 M9 4 l-4 4 M19 16 l-4 4" stroke="#b6b2d9" strokeWidth="2.4" strokeLinecap="round" />
        </Svg>
      );
    case 'exposed':
      return (
        <Svg size={size}>
          <circle cx="12" cy="12" r="8" fill="none" stroke="#F5C451" strokeWidth="2" />
          <circle cx="12" cy="12" r="3" fill="#F5C451" />
        </Svg>
      );
    case 'wither':
      return (
        <Svg size={size}>
          <path d="M12 3 C8 9 6 12 6 15 a6 6 0 0 0 12 0 c0 -3 -2 -6 -6 -12z" fill="#D9553B" />
        </Svg>
      );
    case 'riposte':
      return (
        <Svg size={size}>
          <path d="M4 20 L18 6 M14 4 h6 v6" fill="none" stroke="#3CC2B0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case 'ward':
      return <ShieldIcon size={size} color="#3CC2B0" />;
    case 'wispGrowth':
      return (
        <Svg size={size}>
          <path d="M12 21 v-9 M12 12 c-5 0 -7 -3 -7 -7 c4 0 7 2 7 7z M12 14 c4 0 7 -2 7 -6 c-4 0 -7 2 -7 6z" fill="#EE7FA8" stroke="#EE7FA8" strokeWidth="1.6" />
        </Svg>
      );
    case 'regen':
      return (
        <Svg size={size}>
          <path d="M10 4 h4 v6 h6 v4 h-6 v6 h-4 v-6 h-6 v-4 h6z" fill="#8fd18f" />
        </Svg>
      );
    case 'bristle':
      return (
        <Svg size={size}>
          <path d="M12 2 l2 6 l6 -3 l-3 6 l6 2 l-6 2 l3 6 l-6 -3 l-2 6 l-2 -6 l-6 3 l3 -6 l-6 -2 l6 -2 l-3 -6 l6 3z" fill="#c9b48a" />
        </Svg>
      );
    default:
      return <SwirlIcon size={size} />;
  }
}

export const STATUS_INFO: Record<string, { name: string; text: (n: number) => string }> = {
  strength: { name: 'Strength', text: (n) => `Increases attack damage by ${n}.` },
  weak: { name: 'Weak', text: (n) => `Attacks deal 25% less damage for ${n} turn${n > 1 ? 's' : ''}.` },
  exposed: { name: 'Exposed', text: (n) => `Takes 50% more damage from attacks, Wisps and Riposte for ${n} turn${n > 1 ? 's' : ''}.` },
  wither: { name: 'Wither', text: (n) => `Loses ${n} HP at the end of its turn, ignoring Block. Then Wither is reduced by 1.` },
  riposte: { name: 'Riposte', text: (n) => `Until your next turn, whenever you are attacked, deal ${n} damage back.` },
  ward: { name: 'Ward', text: () => 'Your Block is not removed at the start of your next turn.' },
  wispGrowth: { name: 'Morning Chorus', text: (n) => `At the start of your turn, Wisps gain ${n} power.` },
  regen: { name: 'Regen', text: (n) => `Heals ${n} HP at the end of its turn.` },
  bristle: { name: 'Bristle', text: (n) => `Gains ${n} Block whenever you play a card.` },
};
