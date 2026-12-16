// Character data versioning.
//
// `schema` is the shape of the stored record (this app's data format).
// `ruleset` is the DC20 rules version the character was built with.
// They change independently: a new DC20 release adds a ruleset, it does
// not have to change the schema.
//
// Rules for migrations:
//  - Never delete data. Fields a migration doesn't understand are kept as-is.
//  - Each step takes schema N to N+1 and is pure (no I/O).
//  - A record written by a NEWER app version is opened read-only, so an old
//    cached copy of the extension can never overwrite newer data.

export const CURRENT_SCHEMA = 1;

type Raw = Record<string, unknown>;

/** SCHEMA_STEPS[n] upgrades a schema-n record to schema n+1. */
const SCHEMA_STEPS: Record<number, (c: Raw) => Raw> = {
  // 0 -> 1: records created before versioning existed.
  0: (c) => ({ ...c, schema: 1 }),
};

export interface MigrationResult {
  data: Raw;
  /** true if the record came from a newer version of this app */
  fromNewerApp: boolean;
  migratedFrom: number | null;
}

export function migrateSchema(raw: Raw): MigrationResult {
  let schema = typeof raw.schema === "number" ? raw.schema : 0;
  if (schema > CURRENT_SCHEMA) return { data: raw, fromNewerApp: true, migratedFrom: null };
  const from = schema;
  let data = raw;
  while (schema < CURRENT_SCHEMA) {
    const step = SCHEMA_STEPS[schema];
    if (!step) throw new Error(`No migration from schema ${schema}`);
    data = step(data);
    schema++;
  }
  return { data, fromNewerApp: false, migratedFrom: from === CURRENT_SCHEMA ? null : from };
}

/**
 * Ruleset upgrades (e.g. dc20-0.10.5 -> dc20-0.11) are explicit, user-confirmed
 * actions, never automatic, and the previous version is kept in backups.
 * Each ruleset module registers its own upgrade function in chunk 6.
 */
export type RulesetUpgrade = (c: Raw) => Raw;
export const RULESET_UPGRADES: Record<string, { to: string; upgrade: RulesetUpgrade }> = {};
