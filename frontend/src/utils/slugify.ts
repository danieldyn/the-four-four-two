/**
 * Normalises a name: accents and punctuation are removed, 
 * spaces are replaced with hyphens and the string is lowercased.
 */
const TRANSLITERATIONS: Record<string, string> = {
  ø: "o", æ: "ae", ð: "d", þ: "th", ł: "l", ß: "ss", đ: "d",
};

export default function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[øæðþłßđ]/g, (c) => TRANSLITERATIONS[c] ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}
