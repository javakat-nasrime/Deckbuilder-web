/** Card text rendering and the keyword glossary. */
import type { ReactNode } from 'react';
import type { CardDef } from '../engine/types.js';
import { HourGlyph } from './components/Icons.js';
import { colorHex } from './game.js';

export const KEYWORDS: Record<string, string> = {
  Wisp: "Ally with HP equal to its power. At end of turn, deals its power as damage to the front enemy. Max 3; extra summons grow the weakest.",
  Grow: "At the start of your turn, this Wisp gains N power.",
  Streak: "Bonus if this is at least your Nth card played this turn.",
  Exposed: "Attacks, Wisps and Riposte deal 50% more damage to this enemy.",
  Toll: "Lose N HP to play this. Can't be played at N HP or less.",
  Fade: "Gone for the rest of this combat once played.",
  Wither: "At the end of its turn, the enemy loses N HP through Block. Then Wither drops by 1.",
  Foresee: "Check the top N cards of your draw pile. Discard any, then reorder the rest.",
  Hold: "Stays in your hand when your turn ends.",
  Stall: "The enemy skips its next action. Steadfast enemies (elites and bosses) deal half damage instead.",
  Ward: "Your Block carries over into your next turn.",
  Riposte: "Until your next turn, each hit an enemy lands on you deals N damage back to it.",
  Chorus: "Bonus if you played cards of N or more colors this turn. Colorless cards don't count.",
  Block: "Absorbs damage until your next turn.",
  Power: "Stays active for the rest of this combat.",
};

const KW_RE = /\b(Wisps?|Grow|Streak|Exposed|Toll|Fade|Wither|Foresee|Hold|Stall|Ward|Riposte|Chorus|Block)\b/g;
const RIDER_RE = /(Dawn|Noon|Gloam|Midnight|Vigil) (\d+):/;

function highlight(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(KW_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    out.push(
      <b key={`${keyPrefix}${i++}`} className="kw">
        {m[0]}
      </b>,
    );
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Splits a card's text into the main text and its Charge rider. */
export function splitText(c: CardDef): { main: string; rider: string | null } {
  const m = RIDER_RE.exec(c.text);
  if (!m || m.index === undefined) return { main: c.text, rider: null };
  return { main: c.text.slice(0, m.index).trim(), rider: c.text.slice(m.index + m[0].length).trim() };
}

export function CardText({ c, riderReady }: { c: CardDef; riderReady?: boolean }) {
  const { main, rider } = splitText(c);
  return (
    <>
      <span>{highlight(main, 'm')}</span>
      {rider && c.charge && (
        <span className={`rider ${riderReady ? 'ready' : ''}`} style={{ ['--rc' as string]: colorHex(c.charge.color) }}>
          <span className="rider-cost">
            <HourGlyph hour={c.charge.color} size={10} color="#fff" />
            {c.charge.cost}
          </span>
          {highlight(rider, 'r')}
        </span>
      )}
    </>
  );
}

/** Keywords a card uses, for the glossary strip. */
export function cardKeywords(c: CardDef): string[] {
  const found = new Set<string>();
  for (const m of c.text.matchAll(KW_RE)) found.add(m[0] === 'Wisps' ? 'Wisp' : m[0]);
  if (c.type === 'power') found.add('Power');
  found.delete('Block');
  return [...found];
}
