/** Keepsake (relic) pieces: gem, tile, the run's keepsake sheet and pick screens. */
import { CROWNED_GIFTS, giftOf } from '../../engine/gifts.js';
import { keepsakeDef, keepParam } from '../../engine/keepsakes.js';
import { runMods, type RunState } from '../../engine/run.js';
import { colorHex } from '../game.js';
import { HourGlyph } from './Icons.js';
import { Sheet } from './Sheet.js';

export interface KeepView {
  key: string;
  name: string;
  text: string;
  tier: string;
  color: string;
  hour?: string;
}

const TIER: Record<string, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', boss: 'Boss' };

/** `run` lets Crowned Hour name the gift it upgrades. */
export function keepView(id: string, run?: RunState): KeepView {
  const k = keepsakeDef(id);
  const p = keepParam(id);
  const hour = k.hour ?? p;
  const name = p ? `${k.name}: ${cap(p)}` : k.name;
  const lead = run?.colors[0];
  const crown = k.id === 'crowned_hour' && lead ? CROWNED_GIFTS[lead] : undefined;
  const text = p ? `Add ${cap(p)} to your run. It starts at 2 Attunement.` : crown ? `Your gift grows. ${crown.name}: ${crown.text}` : k.text;
  return { key: id, name, text, tier: TIER[k.rarity] ?? k.rarity, color: hour ? colorHex(hour) : k.rarity === 'boss' ? '#ff4d5e' : '#efe6d6', hour };
}

/** The lead Hour's gift, shown as the run's first keepsake. */
export function giftView(run: RunState): KeepView | null {
  const h = run.colors[0];
  const crowned = !!runMods(run).crowned;
  const g = giftOf(h, crowned);
  if (!g || !h) return null;
  return { key: 'gift', name: g.name + (crowned ? ' (Crowned)' : ''), text: g.text, tier: 'Gift', color: colorHex(h), hour: h };
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function KeepGem({ v, size = 26 }: { v: KeepView; size?: number }) {
  return (
    <span className={`kp-gem ${v.tier === 'Boss' ? 'boss' : ''}`} style={{ ['--kc' as string]: v.color, width: size, height: size }}>
      {v.hour ? <HourGlyph hour={v.hour} size={Math.round(size * 0.5)} color={v.color} /> : <span className="kp-dot" />}
    </span>
  );
}

export function KeepTile({ v, on, onClick }: { v: KeepView; on?: boolean; onClick?: () => void }) {
  return (
    <button className={`kp-tile ${on ? 'on' : ''} ${v.tier === 'Boss' ? 'boss' : ''}`} style={{ ['--kc' as string]: v.color }} onClick={onClick} disabled={!onClick}>
      <span className="kp-top">
        <KeepGem v={v} />
        <span className="kp-name">{v.name}</span>
      </span>
      <span className="kp-text">{v.text}</span>
      <span className="kp-tier">
        {v.tier}
        {v.hour && v.tier !== 'Gift' ? ` · ${cap(v.hour)}` : ''}
      </span>
    </button>
  );
}

/** Everything the run holds, gift first. */
export function runKeepViews(run: RunState): KeepView[] {
  const g = giftView(run);
  return [...(g ? [g] : []), ...(run.keepsakes ?? []).map((id) => keepView(id, run))];
}

export function KeepsakeSheet({ run, onClose }: { run: RunState; onClose: () => void }) {
  const views = runKeepViews(run);
  return (
    <Sheet title={`Keepsakes (${views.length})`} onClose={onClose}>
      {views.length === 0 ? <p className="info-p">None yet. Dreads, caches and the Peddler have them.</p> : null}
      <div className="kp-list">
        {views.map((v) => (
          <KeepTile key={v.key} v={v} />
        ))}
      </div>
    </Sheet>
  );
}
