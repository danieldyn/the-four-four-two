export const CATEGORIES = ["All Matches", "World Cup", "Champions League", "🇷🇴 SuperLiga"] as const;

export type Category = (typeof CATEGORIES)[number];

const ALL_MATCHES: Category = "All Matches";

/**
 * Reads the `category` URL parameter.
 * `null` or "All Matches" means no filter (label: null).
 * Any other listed category returns its label. Anything else is unknown.
 */
export function parseCategoryParam(
  param: string | null
): { ok: true; label: string | null } | { ok: false } {
  if (param === null || param === ALL_MATCHES) {
    return { ok: true, label: null };
  }
  if ((CATEGORIES as readonly string[]).includes(param)) {
    return { ok: true, label: param };
  }
  return { ok: false };
}
