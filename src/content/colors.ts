import type { ColorDef } from '../engine/content.js';

/**
 * The five Hours. Source: "Five Hours: final colors and setting"
 * (https://claude.ai/artifact/ELLaJVPkHVVYuTKGxJo1Lu). Order is for UI layout only.
 */
export const COLORS: ColorDef[] = [
  {
    id: 'dawn',
    name: 'Dawn',
    fantasy: 'Birdsong, seedlings and a choir of small lights.',
    owns: ['Wisp', 'Grow', 'healing'],
    hex: '#EE7FA8',
    quirk: 'chargePerWisp',
  },
  {
    id: 'noon',
    name: 'Noon',
    fantasy: 'Sun-blades and duelists. Strike while it lasts.',
    owns: ['Streak', 'Exposed'],
    hex: '#F5C451',
    quirk: 'chargeToDamage',
  },
  {
    id: 'gloam',
    name: 'Gloam',
    fantasy: 'The last red light. Bargains and endings.',
    owns: ['Toll', 'Fade', 'Wither'],
    hex: '#D9553B',
    quirk: 'hpForCharge',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    fantasy: 'Astronomers and dreamers. The moon sees what comes.',
    owns: ['Foresee', 'Hold', 'Stall'],
    hex: '#7B7CF0',
    quirk: 'chargePersists',
  },
  {
    id: 'vigil',
    name: 'Vigil',
    fantasy: 'The night watch, holding the gate till morning.',
    owns: ['Ward', 'Riposte'],
    hex: '#3CC2B0',
    quirk: 'chargeToBlock',
  },
];
