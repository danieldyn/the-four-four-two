import slugify from "./slugify";
import { LineupEntry, Player } from "../types/football";

export type Resolution =
  | { kind: "credit"; slug: string }
  | { kind: "already"; slug: string }
  | { kind: "ambiguous"; slugs: string[] }
  | { kind: "none" };

/** Returns one player per distinct slug, in the order of the lineup. */
function distinctPlayers(lineup: LineupEntry[]): Player[] {
  const bySlug = new Map<string, Player>();
  for (const entry of lineup) {
    if (!bySlug.has(entry.player.slug)) {
      bySlug.set(entry.player.slug, entry.player);
    }
  }
  return [...bySlug.values()];
}

/**
 * Resolves a typed guess against the players of the current match.
 *
 * 1. An empty guess (after slugify) resolves to none.
 * 2. Exact candidates are players whose slug or alias equals the guess. Credited
 *    candidates are removed first. One open candidate is credited, several are ambiguous,
 *    and when every candidate is credited the result is already.
 * 3. Surname candidates are players whose slugified lastName equals the guess. No
 *    surname candidate gives none.
 * 4. Surname candidates that are not credited are the open ones. None gives already,
 *    one gives credit, and several give ambiguous.
 *
 * Slugs in every result are sorted, so the result does not depend on lineup order.
 */
export function resolveGuess(
  input: string,
  lineup: LineupEntry[],
  credited: ReadonlySet<string>
): Resolution {
  const n = slugify(input);
  if (n === "") {
    return { kind: "none" };
  }

  const players = distinctPlayers(lineup);

  const exact = players
    .filter((p) => p.slug === n || p.alias === n)
    .map((p) => p.slug)
    .sort();
  if (exact.length > 0) {
    const open = exact.filter((slug) => !credited.has(slug));
    if (open.length === 0) {
      return { kind: "already", slug: exact[0] };
    }
    if (open.length === 1) {
      return { kind: "credit", slug: open[0] };
    }
    return { kind: "ambiguous", slugs: open };
  }

  const surname = players
    .filter((p) => slugify(p.lastName) === n)
    .map((p) => p.slug)
    .sort();
  if (surname.length === 0) {
    return { kind: "none" };
  }

  const open = surname.filter((slug) => !credited.has(slug));
  if (open.length === 0) {
    return { kind: "already", slug: surname[0] };
  }
  if (open.length === 1) {
    return { kind: "credit", slug: open[0] };
  }
  return { kind: "ambiguous", slugs: open };
}

/**
 * A game is finished when the player resigned, or when every distinct player
 * in the lineup (both teams) has been credited.
 */
export function isGameFinished(
  resigned: boolean,
  credited: ReadonlySet<string>,
  lineup: LineupEntry[]
): boolean {
  if (resigned) {
    return true;
  }
  return distinctPlayers(lineup).every((p) => credited.has(p.slug));
}
