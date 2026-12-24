// One-line explanations of sheet terms for new players, in our own words
// (not rulebook text). Keyed by stat or resource key.
export const HELP_0_11: Record<string, string> = {
  prime: "Your highest attribute. It's added to your Attack / Spell Check and your Save DC.",
  cm: "Combat Mastery: half your level, rounded up. It's added to your attacks, saves, defenses and Save DC.",
  tier: "Goes up every 5 levels. The extra damage from Heavy, Brutal and Critical hits grows with it.",
  attack: "Added to your d20 when you attack, cast a spell, or make a Martial or Spell Check.",
  saveDC: "The number a creature has to reach on its Save to resist your spells and effects.",
  languageCheck: "Rolled to understand, or be understood in, a language you only know at Limited.",
  save: "Rolled to resist an effect aimed at this attribute. Save Points can add up to +3 to each.",
  pd: "Precision Defense: what an attack has to reach to hit you when it targets PD (most weapon attacks).",
  ad: "Area Defense: the defense an attack or effect targets when it says AD.",
  heavy: "Beat your defense by 5 or more and the hit is Heavy: it deals extra damage.",
  brutal: "Beat your defense by 10 or more and the hit is Brutal: it deals even more extra damage.",
  speed: "How far you can move, in Spaces.",
  startingMovement: "Free movement on your first turn of Combat: 2 + your Agility, in Spaces.",
  jump: "How far you can jump, in Spaces (your Agility, at least 1).",
  breath: "How long you can hold your breath (your Might, at least 1).",
  "hp.max": "Health Points. At 0 you're on Death's Door.",
  hp: "Health Points. At 0 you're on Death's Door.",
  tempHp: "Temporary HP: lost before your real HP, and doesn't stack.",
  sp: "Stamina Points: spent on maneuvers and other martial abilities. In Combat you get half your max back when your turn ends; all of it after Combat or a Short Rest.",
  "sp.max": "Stamina Points: spent on maneuvers and other martial abilities. In Combat you get half your max back when your turn ends; all of it after Combat or a Short Rest.",
  mp: "Mana Points: spent to cast spells. They only come back on a Long Rest.",
  "mp.max": "Mana Points: spent to cast spells. They only come back on a Long Rest.",
  restPoints: "Spent during any rest (and by some abilities) to regain HP: 1 HP per point. Use Spend Rest Points below.",
  "restPoints.max": "Spent while resting (and by some abilities) to regain HP: 1 HP per point. Equal to your max HP.",
  "savePoints.max": "Each point adds +1 to one attribute Save, up to +3 per Save. Set them under each attribute on Main.",
  "hp.bloodied": "At or below this HP you're Bloodied; some effects care about that.",
  "hp.wellBloodied": "At or below this HP you're Well-Bloodied.",
  deathThreshold: "At 0 HP or lower you're on Death's Door (−3 AP, a DC 10 Death Save each turn). At this HP your character dies.",
  grit: "Grit Points from the Grit Talent: spend them to reduce damage from a hit by 2 each, or to gain ADV on Saves for 1 Round. Back on a Long Rest.",
  "grit.max": "Grit Points from the Grit Talent: spend them to reduce damage from a hit by 2 each, or to gain ADV on Saves for 1 Round. Back on a Long Rest.",
  spendLimit: "The most Stamina, and separately the most Mana, you can spend on one action.",
};

/** Help for a stat key, including the shared lines for saves and defense tiers. */
export function help0_11(key: string): string | undefined {
  if (HELP_0_11[key]) return HELP_0_11[key];
  if (key.startsWith("save.")) return HELP_0_11.save;
  if (key.endsWith(".heavy")) return HELP_0_11.heavy;
  if (key.endsWith(".brutal")) return HELP_0_11.brutal;
  return undefined;
}
