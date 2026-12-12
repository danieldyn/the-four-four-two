import express, { Request, Response, Router } from "express";
import prisma from "./db.js";

const router: Router = express.Router();

/**
 * Reads a query parameter that may appear at most once. A missing parameter
 * gives `undefined`. A repeated key (an array) or a bracket form (an object)
 * is rejected.
 */
function readSingleParam(value: unknown): { ok: true; value: string | undefined } | { ok: false } {
  if (value === undefined)
    return { ok: true, value: undefined };
  if (typeof value === "string")
    return { ok: true, value };
  return { ok: false };
}

/**
 * Endpoint that provides a random match object from the database.
 * Designed to be used when pressing the "New Game" button, so
 * it allows the URL query to specify the category and the IDs
 * of the already played matches from that category.
 */
router.get("/random", async (_req: Request, res: Response) => {
  try {
    // Extract additional information from the URL query string
    const categoryParam = readSingleParam(_req.query.category);
    if (!categoryParam.ok)
      return res.status(400).json({ error: "Query parameter 'category' may be given only once" });

    const excludeParam = readSingleParam(_req.query.exclude);
    if (!excludeParam.ok)
      return res.status(400).json({ error: "Query parameter 'exclude' may be given only once" });

    const category = categoryParam.value?.trim();
    const excluded = excludeParam.value;

    let excludedIds: number[] = [];
    if (excluded)
      excludedIds = excluded.split(",").map((id) => parseInt(id, 10)).filter((id) => !isNaN(id));

    // Database filtering criteria
    const whereClause: any = {};
    if (category)
      whereClause.competition = { contains: category };

    if (excludedIds.length > 0)
      whereClause.id = { notIn: excludedIds };

    const count = await prisma.match.count({
      where: whereClause
    });

    if (count === 0)
      return res.status(404).json({ error: "No matches found for this category" });

    // Select a random match
    const skip = Math.floor(Math.random() * count);
    const match = await prisma.match.findFirst({
      where: whereClause,
      skip: skip,
      orderBy: { id: 'asc' },
      include: {
        lineups: {
          include: {
            player: true
          }
        }
      }
    });

    return res.json(match);
  } catch (err) {
    console.error("Match fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch match" });
  }
});

export default router;
