import type { ReactNode } from "react";
import { CONTENT } from "../src/content/index.js";
import { HourGlyph } from "../src/ui/components/Icons.js";

export const hex = (h: string) =>
  CONTENT.colors.find((c) => c.id === h)?.hex ?? "#c9cff5";
export const hname = (h: string) =>
  CONTENT.colors.find((c) => c.id === h)?.name ?? h;

export function Chips<T extends string | number>(p: {
  label: string;
  value: T;
  options: { id: T; name: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="chips" role="radiogroup" aria-label={p.label}>
      <span className="chips-label">{p.label}</span>
      {p.options.map((o) => (
        <button
          key={String(o.id)}
          role="radio"
          aria-checked={o.id === p.value}
          className={`chip ${o.id === p.value ? "on" : ""}`}
          onClick={() => p.onChange(o.id)}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

export const Glyph = ({ h, size = 14 }: { h: string; size?: number }) => (
  <HourGlyph hour={h} size={size} color={hex(h)} />
);

/** A colored mana unit: crystal (wheel), source (lands) or die face (dice). */
export function Mana({
  h,
  kind,
  spent,
  picked,
  onClick,
}: {
  h: string;
  kind: "crystal" | "source" | "die";
  spent?: boolean;
  picked?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      className={`mana ${kind} ${spent ? "spent" : ""} ${picked ? "picked" : ""}`}
      style={{ ["--h" as string]: hex(h) }}
      onClick={onClick}
      disabled={!onClick}
      aria-label={`${hname(h)} ${kind}${spent ? ", spent" : ""}`}
    >
      <HourGlyph hour={h} size={18} color="#07050a" />
    </button>
  );
}

export function Bar({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label: ReactNode;
}) {
  return (
    <div className="bar">
      <div className="bar-label">{label}</div>
      <div className="bar-track">
        <div
          className="bar-fill"
          style={{
            width: `${Math.min(100, (100 * value) / (max || 1))}%`,
            background: color,
          }}
        />
      </div>
    </div>
  );
}

export const pairs = CONTENT.starters.map((s) => s.colors as [string, string]);
export const PairName = ({ p }: { p: string[] }) => (
  <span className="pairname">
    {p.map((h) => (
      <span key={h}>
        <Glyph h={h} /> {hname(h)}
      </span>
    ))}
  </span>
);
