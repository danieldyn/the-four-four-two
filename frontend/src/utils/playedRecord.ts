export const LEGACY_KEY = "playedMatches";

const KEY_PREFIX = "playedMatches:";

export function recordKey(label: string | null): string {
  return `${KEY_PREFIX}${label ?? "all"}`;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function readPlayed(label: string | null): number[] {
  const raw = window.localStorage.getItem(recordKey(label));
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  return parsed.filter(isPositiveInteger);
}

export function addPlayed(label: string | null, id: number): void {
  const ids = readPlayed(label);
  if (!ids.includes(id)) ids.push(id);
  window.localStorage.setItem(recordKey(label), JSON.stringify(ids));
}

export function clearPlayed(label: string | null): void {
  window.localStorage.removeItem(recordKey(label));
}

export function removeLegacyRecord(): void {
  window.localStorage.removeItem(LEGACY_KEY);
}
