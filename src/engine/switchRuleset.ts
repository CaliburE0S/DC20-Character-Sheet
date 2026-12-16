// Moving a character between rules versions. Nothing is ever deleted: data a
// version doesn't use (Grit, removed skills, Save Points) stays in the record
// and comes back if the character is switched back. Only values that moved
// to a new home are copied across.
import type { Character } from "./character";
import { RULESETS } from "./index";

/** Skills that became trades in 0.11: skill key -> trade key. */
const SKILL_TO_TRADE: Record<string, string> = { ani: "ani" };

export function switchRuleset(c: Character, to: string): Character {
  if (!RULESETS[to]) throw new Error(`Unknown rules version ${to}`);
  if (c.ruleset === to) return c;
  const target = RULESETS[to];
  const skills = { ...c.skills };
  const hasSkill = (k: string) => target.skills.some((s) => s.key === k);
  const hasTrade = (k: string) => target.trades.some((t) => t.key === k);
  for (const [skill, trade] of Object.entries(SKILL_TO_TRADE)) {
    const s = skills[skill] ?? 0;
    const t = skills[`trade.${trade}`] ?? 0;
    // Copy forward/back only into an empty slot, so switching twice changes nothing.
    if (!hasSkill(skill) && hasTrade(trade) && s && !t) skills[`trade.${trade}`] = s;
    if (hasSkill(skill) && !hasTrade(trade) && t && !s) skills[skill] = t;
  }
  return { ...c, ruleset: to, skills };
}
