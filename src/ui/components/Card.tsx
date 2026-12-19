import { memo } from 'react';
import type { CardDef, ColorId, ColorMap } from '../../engine/types.js';
import { crystalCost, crystalPips } from '../../engine/crystals.js';
import { cardPips } from '../../engine/content.js';
import { colorDef, colorHex, ctx } from '../game.js';
import { CardText } from '../text.js';
import { CardArt } from './CardArt.js';
import { HourGlyph, LockIcon } from './Icons.js';

export interface CardViewProps {
  c: CardDef;
  /** Current Attunement, to mark unmet requirements. Omit outside combat. */
  att?: ColorMap;
  /** Crystal mana: crystals left this turn; cost and pips show what the card costs now. */
  crystals?: ColorId[];
  /** Energy available; marks the cost red when short. */
  energy?: number;
  riderReady?: boolean;
  dim?: boolean;
  /** Show the Attunement this card adds to the deck ("+2 Noon"). */
  gives?: boolean;
  /** Show the Uncommon tier even when the live rules merge it into Common. */
  tier?: boolean;
  className?: string;
}

const TYPE_LABEL = { attack: 'Attack', skill: 'Skill', power: 'Power' } as const;

export const CardView = memo(function CardView({ c, att, crystals, energy, riderReady, dim, gives, tier, className = '' }: CardViewProps) {
  // Crystal mana shows the pips a card pays instead of the Attunement it needs.
  const wheel = ctx.rules.mana === 'wheel' || !!crystals;
  const reqs = Object.entries(wheel ? crystalPips(c, ctx.rules.wheelMinPip) : c.req).filter(([, v]) => (v ?? 0) > 0) as [string, number][];
  const gated = att && !wheel ? reqs.some(([col, v]) => (att[col] ?? 0) < v) : false;
  const cost = crystals ? crystalCost(crystals, c, ctx.rules.wheelMinPip) : c.cost;
  const short = energy !== undefined && cost > energy;
  const offColor = (col: string, v: number) => !!crystals && crystals.filter((x) => x === col).length < v && !crystals.includes('any');
  const pips = gives ? (Object.entries(cardPips(c)).filter(([, v]) => (v ?? 0) > 0) as [string, number][]) : [];
  const c1 = c.colors.length ? colorHex(c.colors[0]) : '#c9cff5';
  const c2 = c.colors[1] ? colorHex(c.colors[1]) : c1;
  return (
    <div
      className={`card rarity-${c.rarity} type-${c.type} ${gated ? 'gated' : ''} ${dim ? 'dim' : ''} ${c.colors.length === 0 ? 'colorless' : ''} ${c.kindled ? 'kindled' : ''} ${className}`}
      style={{ ['--c1' as string]: c1, ['--c2' as string]: c2 }}
    >
      <div className="card-inner">
        <div className="card-head">
          <div className={`cost ${short ? 'short' : ''} ${cost > c.cost ? 'taxed' : ''}`}>{cost}</div>
          <div className="card-name">{c.name}</div>
        </div>
        <div className="art-wrap">
          <CardArt c={c} />
          {reqs.length > 0 && (
            <div className={`reqs ${wheel ? 'pips' : ''}`}>
              {reqs.map(([col, v]) => {
                const unmet = wheel ? offColor(col, v) : att ? (att[col] ?? 0) < v : false;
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
          {c.rarity === 'rare' ? ' · Rare' : c.rarity === 'uncommon' && (tier || ctx.rules.progression?.rarity3) ? ' · Uncommon' : ''}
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
