/** Candidate color rule sets, owned by the colors thread (src/sim/colorRuleSets.ts). */
import { RULE_SETS as ALL } from '../src/sim/colorRuleSets.js';
export { ctxFor, LAB_CONTENT, startersFor, type RuleSet } from '../src/sim/colorRuleSets.js';

/** The final recommendation first after live, then the rest. */
const ORDER = ['live', 'rec3'];
export const RULE_SETS = [...ORDER.map((id) => ALL.find((r) => r.id === id)!), ...ALL.filter((r) => !ORDER.includes(r.id))].map((r) =>
  r.id === 'rec3' ? { ...r, name: `Recommended: ${r.name.replace(/^Recommended:\s*/, '')}` } : r,
);
