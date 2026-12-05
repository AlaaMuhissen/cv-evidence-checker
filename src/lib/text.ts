/** Small, dependency-free text helpers shared by the analyzers. */

const STOPWORDS = new Set(
  `a an and are as at be been being but by can could do does for from has have having
  in into is it its of on or our ours should such than that the their them then there these
  they this those to too us was we were what when where which while who will with within you
  your yours ability able strong good great excellent solid proven experience experienced
  knowledge understanding familiarity familiar working work works year years plus etc using use
  including include includes related relevant must required requirement requirements preferred
  nice bonus advantage least minimum ideally candidate role team teams skills skill well also
  similar other any all more both e.g i.e via across new`
    .split(/\s+/)
    .filter(Boolean),
);

/** Normalize whitespace, quotes and dashes so matching is predictable. */
export function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/ /g, " ")
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Strip bullets and list markers from the start of a line. */
export function stripBullet(line: string): string {
  return line.replace(/^\s*(?:[-*•▪●‣⁃◦∙·>]+|\d{1,2}[.)])\s*/, "").trim();
}

export function isBullet(line: string): boolean {
  return /^\s*(?:[-*•▪●‣⁃◦∙·>]+|\d{1,2}[.)])\s+/.test(line);
}

/** Very light English stemmer: enough to match "deploy", "deployed", "deploying". */
export function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.length <= 4) return w;
  for (const suffix of ["ations", "ation", "ments", "ment", "ings", "ing", "ies", "ied", "ers", "er", "ed", "es", "s"]) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w;
}

/** Content words (lowercased, stemmed, stopwords removed). */
export function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z+#.]*[a-z+#]|[a-z]/g) ?? [])
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .map(stem);
}

export function countWords(text: string): number {
  return (text.match(/\S+/g) ?? []).length;
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
