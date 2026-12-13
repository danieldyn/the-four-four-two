import fs from "node:fs";
import path from "node:path";
import prisma from "../src/db.js";
import slugify from "../utils/slugify.js";
import splitName, { NameSplit } from "../utils/splitName.js";
import { MatchFile, PlayerEntry, validateMatchFile } from "./matchFile.js";

/**
 * Imports one match from a JSON file into the database.
 *
 * The file is read, parsed, and validated before anything is written. A
 * match that already exists (same teams, competition, and date) is refused.
 * The match, its players and its lineup rows are written in one go.
 */
async function importMatch(arg: string | undefined): Promise<void> {
  if (!arg) {
    console.error("Usage: npm run import:match -- <path-to-match.json>");
    process.exit(1);
  }

  // INIT_CWD is the directory npm was run from
  const filePath: string = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);
  const rawText: string = fs.readFileSync(filePath, "utf-8");

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`Validation failed for ${filePath}:`);
    console.error(`- The file is not valid JSON: ${reason}`);
    process.exit(1);
  }

  const result = validateMatchFile(parsed);
  if (!result.ok) {
    console.error(`Validation failed for ${filePath}:`);
    for (const error of result.errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }

  const data: MatchFile = result.match;
  const date = new Date(data.date);

  const existing = await prisma.match.findFirst({
    where: {
      homeTeam: data.homeTeam,
      awayTeam: data.awayTeam,
      competition: data.competition,
      date
    }
  });
  if (existing) {
    console.error(
      `Match already imported as ID ${existing.id}: ${data.homeTeam} vs ${data.awayTeam} (${data.competition}, ${data.date})`
    );
    process.exit(1);
  }

  const match = await prisma.$transaction(async (tx) => {
    const created = await tx.match.create({
      data: {
        homeTeam: data.homeTeam,
        awayTeam: data.awayTeam,
        competition: data.competition,
        date,
        score: data.score,
        venue: data.venue,
        homePrimaryColour: data.homePrimaryColour,
        homeSecondaryColour: data.homeSecondaryColour,
        awayPrimaryColour: data.awayPrimaryColour,
        awaySecondaryColour: data.awaySecondaryColour
      }
    });

    /**
     * Adds one lineup entry. An existing player (matched by slug) is kept
     * as it is. A new player gets a slug, and the alias is slugified when present.
     */
    async function addPlayer(entry: PlayerEntry, team: string): Promise<void> {
      const { firstName, lastName }: NameSplit = splitName(entry.name);
      const slug: string = slugify(entry.name);

      let player = await tx.player.findUnique({ where: { slug } });
      if (!player) {
        player = await tx.player.create({
          data: {
            firstName,
            lastName,
            slug,
            alias: entry.alias ? slugify(entry.alias) : null,
            display: entry.display
          }
        });
      }

      await tx.lineup.create({
        data: {
          matchId: created.id,
          playerId: player.id,
          team,
          shirtNumber: entry.number,
          position: entry.position,
          starter: true,
          isCaptain: entry.isCaptain,
          goalsScored: entry.goalsScored
        }
      });
    }

    for (const entry of data.homeLineup) {
      await addPlayer(entry, data.homeTeam);
    }
    for (const entry of data.awayLineup) {
      await addPlayer(entry, data.awayTeam);
    }

    return created;
  });

  console.log(`Successfully imported: ${match.homeTeam} vs ${match.awayTeam}`);
}

// Execute the script
const arg: string | undefined = process.argv[2];

importMatch(arg)
  .then(() => {
    console.log("Exiting process...");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Import failed:", err);
    process.exit(1);
  });
