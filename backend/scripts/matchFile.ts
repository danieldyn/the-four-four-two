import { ALLOWED_POSITIONS } from "../utils/positions.js";
import slugify from "../utils/slugify.js";

/**
 * A starting player after validation, with optional fields defaulted.
 * `alias` and `display` are null when the JSON omits them.
 */
export interface PlayerEntry {
  name: string;
  number: number;
  position: string;
  alias: string | null;
  display: string | null;
  goalsScored: number;
  isCaptain: boolean;
}

/**
 * A validated match file. Kit colours are null when the JSON omits them.
 */
export interface MatchFile {
  homeTeam: string;
  awayTeam: string;
  competition: string;
  venue: string;
  date: string;
  score: string;
  homePrimaryColour: string | null;
  homeSecondaryColour: string | null;
  awayPrimaryColour: string | null;
  awaySecondaryColour: string | null;
  homeLineup: PlayerEntry[];
  awayLineup: PlayerEntry[];
}

export type ValidationResult =
  | { ok: true; match: MatchFile }
  | { ok: false; errors: string[] };

const SCORE_PATTERN = /^\d+ - \d+( \(a\.e\.t\.\)| \(\d+ - \d+ on pens\))?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOUR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const LINEUP_SIZE = 11;

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAbsent(value: unknown): boolean {
  return value === undefined || value === null;
}

/** Returns the trimmed-non-empty string at `key`, or records an error and returns null. */
function requireText(obj: Obj, key: string, path: string, errors: string[]): string | null {
  const value = obj[key];
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`${path}.${key} must be a non-empty string`);
    return null;
  }
  return value;
}

/** Checks a YYYY-MM-DD string against the real calendar. */
function isRealDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

function requireDate(obj: Obj, errors: string[]): string | null {
  const value = obj.date;
  if (typeof value !== "string" || !isRealDate(value)) {
    errors.push(`date must be a real calendar date in YYYY-MM-DD format (got ${JSON.stringify(value)})`);
    return null;
  }
  return value;
}

function requireScore(obj: Obj, errors: string[]): string | null {
  const value = obj.score;
  if (typeof value !== "string" || !SCORE_PATTERN.test(value)) {
    errors.push(
      `score must look like "3 - 0", "1 - 1 (a.e.t.)" or "1 - 1 (4 - 2 on pens)" (got ${JSON.stringify(value)})`
    );
    return null;
  }
  return value;
}

/** Optional kit colour. Absent gives null. Present must be a 6-digit hex value. */
function optionalColour(obj: Obj, key: string, errors: string[]): string | null {
  const value = obj[key];
  if (isAbsent(value)) return null;
  if (typeof value !== "string" || !HEX_COLOUR_PATTERN.test(value)) {
    errors.push(`${key} must be a 6-digit hex colour such as "#1A2B3C" (got ${JSON.stringify(value)})`);
    return null;
  }
  return value;
}

/** Parses one lineup entry. Returns null when any field is invalid. */
function parsePlayer(raw: unknown, path: string, errors: string[]): PlayerEntry | null {
  if (!isObject(raw)) {
    errors.push(`${path} must be an object`);
    return null;
  }
  const before = errors.length;

  const name = requireText(raw, "name", path, errors);

  const number = raw.number;
  if (!Number.isInteger(number) || (number as number) <= 0) {
    errors.push(`${path}.number must be a positive integer (got ${JSON.stringify(number)})`);
  }

  const position = raw.position;
  if (typeof position !== "string" || !ALLOWED_POSITIONS.has(position)) {
    errors.push(`${path}.position must be one of the allowed positions (got ${JSON.stringify(position)})`);
  }

  let alias: string | null = null;
  if (!isAbsent(raw.alias)) {
    if (typeof raw.alias !== "string" || slugify(raw.alias) === "") {
      errors.push(`${path}.alias must be a string with a non-empty slug (got ${JSON.stringify(raw.alias)})`);
    } else {
      alias = raw.alias;
    }
  }

  let display: string | null = null;
  if (!isAbsent(raw.display)) {
    if (typeof raw.display !== "string") {
      errors.push(`${path}.display must be a string (got ${JSON.stringify(raw.display)})`);
    } else {
      display = raw.display;
    }
  }

  let goalsScored = 0;
  if (!isAbsent(raw.goalsScored)) {
    if (!Number.isInteger(raw.goalsScored) || (raw.goalsScored as number) < 0) {
      errors.push(`${path}.goalsScored must be an integer of 0 or more (got ${JSON.stringify(raw.goalsScored)})`);
    } else {
      goalsScored = raw.goalsScored as number;
    }
  }

  let isCaptain = false;
  if (!isAbsent(raw.isCaptain)) {
    if (typeof raw.isCaptain !== "boolean") {
      errors.push(`${path}.isCaptain must be true or false (got ${JSON.stringify(raw.isCaptain)})`);
    } else {
      isCaptain = raw.isCaptain;
    }
  }

  if (errors.length > before || name === null) return null;
  return {
    name,
    number: number as number,
    position: position as string,
    alias,
    display,
    goalsScored,
    isCaptain,
  };
}

/**
 * Parses a lineup array. Checks the size, unique shirt numbers, and unique
 * player slugs. Returns null when the lineup is not usable.
 */
function parseLineup(obj: Obj, key: string, errors: string[]): PlayerEntry[] | null {
  const value = obj[key];
  if (!Array.isArray(value)) {
    errors.push(`${key} must be an array of players`);
    return null;
  }
  if (value.length !== LINEUP_SIZE) {
    errors.push(`${key} must have exactly ${LINEUP_SIZE} players (found ${value.length})`);
  }

  const players: (PlayerEntry | null)[] = value.map((entry, index) =>
    parsePlayer(entry, `${key}[${index}]`, errors)
  );

  const seenNumbers = new Map<number, number>();
  const seenSlugs = new Map<string, number>();
  players.forEach((player, index) => {
    if (player === null) return;
    const numberFirst = seenNumbers.get(player.number);
    if (numberFirst === undefined) {
      seenNumbers.set(player.number, index);
    } else {
      errors.push(
        `${key}[${index}].number ${player.number} is already used by ${key}[${numberFirst}]`
      );
    }

    const slug = slugify(player.name);
    const slugFirst = seenSlugs.get(slug);
    if (slugFirst === undefined) {
      seenSlugs.set(slug, index);
    } else {
      errors.push(
        `${key}[${index}].name "${player.name}" has the same player slug "${slug}" as ${key}[${slugFirst}]`
      );
    }
  });

  if (players.some((player) => player === null)) return null;
  return players as PlayerEntry[];
}

/**
 * Validates a parsed match JSON file. Pure: it reads no files and no database.
 * Every problem is collected, so the caller can print them all.
 */
export function validateMatchFile(raw: unknown): ValidationResult {
  if (!isObject(raw)) {
    return { ok: false, errors: ["file must contain a single JSON object"] };
  }

  const errors: string[] = [];

  const homeTeam = requireText(raw, "homeTeam", "match", errors);
  const awayTeam = requireText(raw, "awayTeam", "match", errors);
  const competition = requireText(raw, "competition", "match", errors);
  const venue = requireText(raw, "venue", "match", errors);
  const date = requireDate(raw, errors);
  const score = requireScore(raw, errors);

  const homePrimaryColour = optionalColour(raw, "homePrimaryColour", errors);
  const homeSecondaryColour = optionalColour(raw, "homeSecondaryColour", errors);
  const awayPrimaryColour = optionalColour(raw, "awayPrimaryColour", errors);
  const awaySecondaryColour = optionalColour(raw, "awaySecondaryColour", errors);

  const homeLineup = parseLineup(raw, "homeLineup", errors);
  const awayLineup = parseLineup(raw, "awayLineup", errors);

  if (
    errors.length > 0 ||
    homeTeam === null ||
    awayTeam === null ||
    competition === null ||
    venue === null ||
    date === null ||
    score === null ||
    homeLineup === null ||
    awayLineup === null
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    match: {
      homeTeam,
      awayTeam,
      competition,
      venue,
      date,
      score,
      homePrimaryColour,
      homeSecondaryColour,
      awayPrimaryColour,
      awaySecondaryColour,
      homeLineup,
      awayLineup,
    },
  };
}
