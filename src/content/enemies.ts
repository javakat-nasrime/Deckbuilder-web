/**
 * First-pass enemies. Each act includes at least one enemy that pressures each
 * color (spec: "Enemy counters"):
 *  - Dawn: area attacks that kill Wisps; fast early damage
 *  - Noon: Bristle (Block per card played); high HP
 *  - Gloam: Regen
 *  - Midnight: Steadfast elites and bosses; raw damage races
 *  - Vigil: Pierce; non-attacking turns; enemies that grow while you turtle
 *
 * Normal enemies and elites are reused across acts with HP and Strength
 * scaling applied by the run layer. Bosses are per act and unscaled.
 */
import type { Encounter } from '../engine/content.js';
import type { EnemyDef, EnemyMove, Effect } from '../engine/types.js';
import { aoe, blk, dmg, exposed, st } from './dsl.js';

const mv = (id: string, name: string, ...effects: Effect[]): EnemyMove => ({ id, name, effects });
const weak = (n: number) => st('weak', n);
const str = (n: number) => st('strength', n, 'self');

export const ENEMIES: EnemyDef[] = [
  // --- Normal -------------------------------------------------------------
  { id: 'mire_toad', name: 'Mire Toad', tier: 'normal', hp: [26, 30], pattern: 'cycle', moves: [mv('tongue', 'Tongue', dmg(7)), mv('croak', 'Croak', dmg(4), weak(1))] },
  { id: 'fog_wraith', name: 'Fog Wraith', tier: 'normal', hp: [18, 22], pattern: 'random', moves: [mv('chill', 'Chill', dmg(2, { times: 2 })), mv('shroud', 'Shroud', blk(5), dmg(3))] },
  { id: 'stilt_crow', name: 'Stilt Crow', tier: 'normal', hp: [12, 15], pattern: 'random', moves: [mv('peck', 'Peck', dmg(3, { times: 2 })), mv('caw', 'Caw', dmg(3), exposed(1))] },
  { id: 'scarecrow', name: 'Drowned Scarecrow', tier: 'normal', hp: [38, 42], pattern: 'cycle', moves: [mv('gather', 'Gather', str(2), blk(6)), mv('flail', 'Flail', aoe(6)), mv('swipe', 'Swipe', dmg(9))] },
  { id: 'rust_beetle', name: 'Rust Beetle', tier: 'normal', hp: [30, 34], pattern: 'cycle', startStatus: { bristle: 1 }, moves: [mv('bite', 'Bite', dmg(6)), mv('harden', 'Harden', blk(8), dmg(3))] },
  { id: 'moth_swarm', name: 'Moth Swarm', tier: 'normal', hp: [20, 24], pattern: 'random', startStatus: { regen: 3 }, moves: [mv('flutter', 'Flutter', dmg(2, { times: 2 })), mv('dust', 'Dust', weak(1), dmg(3))] },
  { id: 'clock_hound', name: 'Clock Hound', tier: 'normal', hp: [34, 38], pattern: 'cycle', moves: [mv('gnaw', 'Gnaw', dmg(7, { pierce: true })), mv('howl', 'Howl', str(2)), mv('bite', 'Bite', dmg(6))] },

  // --- Elites (Steadfast by default) --------------------------------------
  { id: 'bell_ringer', name: 'Bell-Ringer', tier: 'elite', hp: [70, 74], pattern: 'cycle', moves: [mv('peal', 'Peal', aoe(4, 2)), mv('clang', 'Clang', dmg(12)), mv('resonate', 'Resonate', str(1), blk(8))] },
  { id: 'lamp_thief', name: 'Lamp Thief', tier: 'elite', hp: [56, 60], pattern: 'cycle', moves: [mv('snuff', 'Snuff', weak(1), exposed(1), dmg(4)), mv('stab', 'Stab', dmg(5, { times: 2, pierce: true })), mv('slip', 'Slip', blk(10), dmg(4))] },
  { id: 'gloom_knight', name: 'Gloom Knight', tier: 'elite', hp: [80, 84], pattern: 'cycle', startStatus: { regen: 1 }, moves: [mv('guard', 'Guard', blk(12), str(1)), mv('cleave', 'Cleave', dmg(12)), mv('sweep', 'Sweep', dmg(5, { times: 2 }))] },

  // --- Bosses -------------------------------------------------------------
  {
    id: 'bell_toad',
    name: 'The Bell-Toad',
    tier: 'boss',
    hp: [100, 100],
    pattern: 'cycle',
    moves: [mv('swallow', 'Swallow the Bells', blk(12), str(2)), mv('bellow', 'Bellow', aoe(5, 2)), mv('crush', 'Crush', dmg(15)), mv('ring', 'Ring', weak(2), exposed(2), dmg(6))],
  },
  {
    id: 'stilled_choir',
    name: 'The Stilled Choir',
    tier: 'boss',
    hp: [150, 150],
    pattern: 'cycle',
    startStatus: { bristle: 1 },
    moves: [mv('hymn', 'Hymn', aoe(6, 2)), mv('silence', 'Silence', weak(2), exposed(2), blk(18)), mv('crescendo', 'Crescendo', dmg(22)), mv('refrain', 'Refrain', str(2), st('regen', 2, 'self'))],
  },
  {
    id: 'long_night',
    name: 'The Long Night',
    tier: 'boss',
    hp: [180, 180],
    pattern: 'cycle',
    moves: [mv('eclipse', 'Eclipse', blk(20), str(2)), mv('starfall', 'Starfall', aoe(6, 3)), mv('devour', 'Devour', dmg(20, { pierce: true })), mv('gloom', 'Gloom', weak(2), exposed(2), dmg(10))],
  },
];

const enc = (id: string, act: 1 | 2 | 3, tier: Encounter['tier'], enemies: string[]): Encounter => ({ id, act, tier, enemies });

export const ENCOUNTERS: Encounter[] = [
  // Act 1: The Drowned Fields
  enc('a1_toad', 1, 'normal', ['mire_toad']),
  enc('a1_wraiths', 1, 'normal', ['fog_wraith', 'fog_wraith']),
  enc('a1_crows', 1, 'normal', ['stilt_crow', 'stilt_crow']),
  enc('a1_scarecrow', 1, 'normal', ['scarecrow']),
  enc('a1_beetle', 1, 'normal', ['rust_beetle']),
  enc('a1_moths', 1, 'normal', ['moth_swarm', 'stilt_crow']),
  enc('a1_hound', 1, 'normal', ['clock_hound']),
  enc('a1_e_bell', 1, 'elite', ['bell_ringer']),
  enc('a1_e_thief', 1, 'elite', ['lamp_thief']),
  enc('a1_e_knight', 1, 'elite', ['gloom_knight']),
  enc('a1_boss', 1, 'boss', ['bell_toad']),
  // Act 2: The Clockless City
  enc('a2_hounds', 2, 'normal', ['clock_hound', 'stilt_crow']),
  enc('a2_beetles', 2, 'normal', ['rust_beetle', 'rust_beetle']),
  enc('a2_mixed', 2, 'normal', ['scarecrow', 'fog_wraith']),
  enc('a2_moths', 2, 'normal', ['moth_swarm', 'moth_swarm']),
  enc('a2_toads', 2, 'normal', ['mire_toad', 'mire_toad']),
  enc('a2_e_bell', 2, 'elite', ['bell_ringer']),
  enc('a2_e_thief', 2, 'elite', ['lamp_thief', 'stilt_crow']),
  enc('a2_e_knight', 2, 'elite', ['gloom_knight']),
  enc('a2_boss', 2, 'boss', ['stilled_choir']),
  // Act 3: The Gnomon
  enc('a3_pack', 3, 'normal', ['clock_hound', 'clock_hound']),
  enc('a3_field', 3, 'normal', ['scarecrow', 'mire_toad']),
  enc('a3_swarm', 3, 'normal', ['moth_swarm', 'fog_wraith', 'stilt_crow']),
  enc('a3_beetle', 3, 'normal', ['rust_beetle', 'moth_swarm']),
  enc('a3_e_bell', 3, 'elite', ['bell_ringer', 'fog_wraith']),
  enc('a3_e_thief', 3, 'elite', ['lamp_thief', 'clock_hound']),
  enc('a3_e_knight', 3, 'elite', ['gloom_knight', 'stilt_crow']),
  enc('a3_boss', 3, 'boss', ['long_night']),
];
