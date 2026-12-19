import { memo } from 'react';
import type { CardDef, ColorMap } from '../../engine/types.js';
import { cardPips } from '../../engine/content.js';
import { colorDef, colorHex } from '../game.js';
import { CardText } from '../text.js';
import { CardArt } from './CardArt.js';
import { HourGlyph, LockIcon } from './Icons.js';

export interface CardViewProps {
  c: CardDef;
  /** Current Attunement, to mark unmet requirements. Omit outside combat. */
  att?: ColorMap;
  /** Energy available; marks the cost red when short. */
  energy?: number;
  riderReady?: boolean;
  dim?: boolean;
  /** Show the Attunement this card adds to the deck ("+2 Noon"). */
  gives?: boolean;
  className?: string;
}

const TYPE_LABEL = { attack: 'Attack', skill: 'Skill', power: 'Power' } as const;

export const CardView = memo(function CardView({ c, att, energy, riderReady, dim, gives, className = '' }: CardViewProps) {
  const reqs = Object.entries(c.req).filter(([, v]) => (v ?? 0) > 0) as [string, number][];
  const gated = att ? reqs.some(([col, v]) => (att[col] ?? 0) < v) : false;
  const short = energy !== undefined && c.cost > energy;
  const pips = gives ? (Object.entries(cardPips(c)).filter(([, v]) => (v ?? 0) > 0) as [string, number][]) : [];
  const c1 = c.colors.length ? colorHex(c.colors[0]) : '#c9cff5';
  const c2 = c.colors[1] ? colorHex(c.colors[1]) : c1;
  return (
    <div
      className={`card rarity-${c.rarity} type-${c.type} ${gated ? 'gated' : ''} ${dim ? 'dim' : ''} ${c.colors.length === 0 ? 'colorless' : ''} ${className}`}
      style={{ ['--c1' as string]: c1, ['--c2' as string]: c2 }}
    >
      <div className="card-inner">
        <div className="card-head">
          <div className={`cost ${short ? 'short' : ''}`}>{c.cost}</div>
          <div className="card-name">{c.name}</div>
        </div>
        <div className="art-wrap">
          <CardArt c={c} />
          {reqs.length > 0 && (
            <div className="reqs">
              {reqs.map(([col, v]) => {
                const unmet = att ? (att[col] ?? 0) < v : false;
                return (
                  <span key={col} className={`req ${unmet ? 'unmet' : ''}`} style={{ ['--rc' as string]: colorHex(col) }}>
                    <HourGlyph hour={col} size={10} color={unmet ? '#fff' : '#0b1024'} />
                    {v}
                  </span>
                );
              })}
            </div>
          )}
          {gated && (
            <div className="gate-veil">
              <LockIcon size={22} color="#fff" />
            </div>
          )}
        </div>
        <div className="type-line">
          {TYPE_LABEL[c.type]}
          {c.rarity === 'rare' ? ' · Rare' : ''}
        </div>
        <div className={`card-text ${c.text.length > 70 ? 'long' : ''}`}>
          <CardText c={c} riderReady={riderReady} />
        </div>
        {pips.length > 0 && (
          <div className="gives">
            {pips.map(([col, v]) => (
              <span key={col} className="give" style={{ ['--rc' as string]: colorHex(col) }}>
                +{v}
                <HourGlyph hour={col} size={12} color={colorHex(col)} />
                <span className="sr-only">{colorDef(col)?.name}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
