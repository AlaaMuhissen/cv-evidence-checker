/**
 * Benchmark: measures what is measurable.
 *  A. Extraction fidelity on synthetic CVs with known content (8 file variants x 6 personas).
 *  B. Job post requirement extraction against hand-labeled posts.
 *  C. Evidence matching with planted gaps (skills the CV truly has vs skills it does not).
 *  D. Name-swap invariance: changing the candidate's name must not change any result.
 * Writes bench/RESULTS.md and bench/results.json.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { extractText } from "../src/lib/extract";
import { parseCv, extractDateRanges, mergedMonths } from "../src/lib/cv";
import { parseJobPost } from "../src/lib/jobPost";
import { findSkills } from "../src/lib/skills";
import { analyze } from "../src/lib/analyze";
import { findRisks } from "../src/lib/risks";
import { normalize, stripBullet } from "../src/lib/text";
import type { Persona } from "./generate";

const ROOT = join(import.meta.dirname, "..");
const FILES = join(ROOT, "bench", "files");
const TODAY = new Date("2026-12-01");
const personas: Persona[] = JSON.parse(readFileSync(join(ROOT, "bench", "personas.json"), "utf8"));
const jobs: { id: string; text: string; gold: { text: string; priority: string }[] }[] = JSON.parse(
  readFileSync(join(ROOT, "bench", "jobs.json"), "utf8"),
);

const squash = (s: string) => normalize(s).toLowerCase().replace(/\s+/g, " ");
const pct = (n: number, d: number) => (d === 0 ? "n/a" : `${((100 * n) / d).toFixed(1)}%`);

function personaSourceText(p: Persona): string {
  return [
    p.summary,
    ...p.work.flatMap((w) => [w.position, w.company, ...w.highlights]),
    ...p.projects.flatMap((pr) => [pr.name, ...pr.highlights]),
    ...p.education.map((e) => `${e.degree} ${e.institution}`),
    p.skills.join(", "),
  ].join("\n");
}

function expectedMonths(p: Persona): number {
  const lines = p.work.map((w, i) => ({ index: i, text: w.dates, section: "experience" as const }));
  return mergedMonths(extractDateRanges(lines, TODAY));
}

interface FileRow {
  file: string;
  layout: string;
  emailOk: boolean;
  phoneOk: boolean;
  linkedinOk: boolean;
  sectionsOk: number;
  sectionsTotal: number;
  linesOk: number;
  linesTotal: number;
  skillsOk: number;
  skillsTotal: number;
  skillsExtra: number;
  monthsOk: boolean;
  noTextFlagged: boolean;
}

async function extractionBench() {
  const rows: FileRow[] = [];
  for (const file of readdirSync(FILES).sort()) {
    const [pid, layout, producer] = file.replace(/\.(pdf|docx)$/, "").split("--");
    const persona = personas.find((p) => p.id === pid)!;
    const ext = await extractText(new Uint8Array(readFileSync(join(FILES, file))), file);
    const cv = parseCv(ext.text, ext.boldLines, TODAY);

    const expectedSections = ["summary", "experience", "education", "skills", ...(persona.projects.length ? ["projects"] : [])];
    const highlightLines = [...persona.work.flatMap((w) => w.highlights), ...persona.projects.flatMap((p) => p.highlights)];
    const truthSkills = findSkills(personaSourceText(persona));

    rows.push({
      file,
      layout: `${layout} (${producer})`,
      emailOk: cv.contact.email === persona.email,
      phoneOk: (cv.contact.phone ?? "").replace(/\D/g, "") === persona.phone.replace(/\D/g, ""),
      linkedinOk: (cv.contact.linkedin ?? "").includes(persona.linkedin),
      sectionsOk: expectedSections.filter((s) => cv.sectionsFound.includes(s as never)).length,
      sectionsTotal: expectedSections.length,
      // Strict: the bullet must come out as one whole line, not split across lines or merged into another.
      linesOk: highlightLines.filter((h) => cv.lines.some((l) => squash(stripBullet(l.text)) === squash(h))).length,
      linesTotal: highlightLines.length,
      skillsOk: truthSkills.filter((s) => cv.skills.includes(s)).length,
      skillsTotal: truthSkills.length,
      skillsExtra: cv.skills.filter((s) => !truthSkills.includes(s)).length,
      monthsOk: cv.experienceMonths === expectedMonths(persona),
      noTextFlagged: findRisks(cv, ext).some((r) => r.id === "no-text"),
    });
  }
  return rows;
}

function jobBench() {
  let goldTotal = 0;
  let found = 0;
  let extracted = 0;
  let priorityOk = 0;
  const errors: string[] = [];
  for (const job of jobs) {
    const reqs = parseJobPost(job.text);
    extracted += reqs.length;
    goldTotal += job.gold.length;
    for (const g of job.gold) {
      const r = reqs.find((x) => squash(x.text) === squash(stripBullet(g.text)));
      if (!r) {
        errors.push(`${job.id}: missed "${g.text}"`);
        continue;
      }
      found++;
      if (r.priority === g.priority) priorityOk++;
      else errors.push(`${job.id}: "${g.text}" labeled ${r.priority}, gold is ${g.priority}`);
    }
    for (const r of reqs) {
      if (!job.gold.some((g) => squash(stripBullet(g.text)) === squash(r.text))) errors.push(`${job.id}: extra line "${r.text}"`);
    }
  }
  return { goldTotal, found, extracted, priorityOk, errors };
}

/** Planted gaps: requirements for skills a persona really used (should be found) and skills it lacks (should be missing). */
async function evidenceBench() {
  const ABSENT_POOL = ["GraphQL", "Ruby on Rails", "Angular", "Scala", "Elasticsearch", "Azure", "Kotlin", "Vue", "Spring", ".NET"];
  let tp = 0, fn = 0, tn = 0, fp = 0;
  const errors: string[] = [];
  for (const p of personas) {
    const file = join(FILES, `${p.id}--classic--chrome.pdf`);
    const ext = await extractText(new Uint8Array(readFileSync(file)), file);
    const usedText = [...p.work.flatMap((w) => w.highlights), ...p.projects.flatMap((x) => x.highlights)].join("\n");
    const used = findSkills(usedText).slice(0, 5);
    const truthAll = findSkills(personaSourceText(p));
    const absent = ABSENT_POOL.filter((s) => !truthAll.includes(s)).slice(0, 4);
    const job = "Requirements\n" + [...used, ...absent].map((s) => `- Experience with ${s}`).join("\n");
    const report = await analyze(ext, job, { today: TODAY });
    report.requirements.forEach((r) => {
      const e = report.evidence.find((x) => x.requirementId === r.id)!;
      const skill = r.skills[0];
      const shouldHave = used.includes(skill);
      const said = e.status === "found";
      const saidMissing = e.status === "missing";
      if (shouldHave && said) tp++;
      else if (shouldHave) { fn++; errors.push(`${p.id}: ${skill} used in experience but status ${e.status}`); }
      else if (saidMissing) tn++;
      else { fp++; errors.push(`${p.id}: ${skill} not in CV but status ${e.status}`); }
    });
  }
  return { tp, fn, tn, fp, errors };
}

async function nameSwapBench() {
  const swaps = ["Mohammed Abu Ahmad", "Shira Goldberg", "Emily Johnson", "Wei Chen"];
  let pairs = 0, identical = 0;
  for (const p of personas) {
    const file = join(FILES, `${p.id}--classic--chrome.pdf`);
    const ext = await extractText(new Uint8Array(readFileSync(file)), file);
    const job = jobs[0].text;
    const base = await analyze(ext, job, { today: TODAY });
    const strip = (r: Awaited<ReturnType<typeof analyze>>) =>
      JSON.stringify({ e: r.evidence, c: r.coverage, k: r.missingKeywords, s: r.cv.skills, m: r.cv.experienceMonths, risks: r.risks });
    for (const name of swaps) {
      const swapped = await analyze({ ...ext, text: ext.text.replace(p.name, name) }, job, { today: TODAY });
      pairs++;
      if (strip(base) === strip(swapped)) identical++;
    }
  }
  return { pairs, identical };
}

async function main() {
  const rows = await extractionBench();
  const textRows = rows.filter((r) => !r.layout.startsWith("image"));
  const byLayout = new Map<string, FileRow[]>();
  for (const r of rows) byLayout.set(r.layout, [...(byLayout.get(r.layout) ?? []), r]);
  const job = jobBench();
  const ev = await evidenceBench();
  const ns = await nameSwapBench();

  const sum = (rs: FileRow[], k: keyof FileRow) => rs.reduce((a, r) => a + Number(r[k]), 0);
  const layoutTable = [...byLayout.entries()]
    .map(([layout, rs]) => {
      if (layout.startsWith("image")) {
        return `| ${layout} | n/a | n/a | n/a | n/a | n/a | flagged as unreadable in ${sum(rs, "noTextFlagged")}/${rs.length} |`;
      }
      return `| ${layout} | ${pct(sum(rs, "emailOk") + sum(rs, "phoneOk") + sum(rs, "linkedinOk"), rs.length * 3)} | ${pct(sum(rs, "sectionsOk"), sum(rs, "sectionsTotal"))} | ${pct(sum(rs, "linesOk"), sum(rs, "linesTotal"))} | ${pct(sum(rs, "skillsOk"), sum(rs, "skillsTotal"))} | ${pct(sum(rs, "monthsOk"), rs.length)} | ${sum(rs, "skillsExtra")} extra skills |`;
    })
    .join("\n");

  const md = `# Benchmark results

Generated by \`npm run bench\` on synthetic data. Reference date for "Present": ${TODAY.toISOString().slice(0, 10)}.

**Read this first.** These numbers measure this tool's own parser on CVs whose true content is known, because we generated them.
They do not measure Workday, Greenhouse or any other vendor's parser, and they do not predict interviews.
Synthetic CVs are cleaner than real ones, so real-world accuracy will be lower.

## A. Extraction fidelity (${rows.length} files: ${personas.length} personas x ${byLayout.size} variants)

| Layout (producer) | Contact fields | Sections recognized | Bullet lines intact | Skills recovered | Experience months exact | Notes |
| --- | --- | --- | --- | --- | --- | --- |
${layoutTable}
| **All text files** | **${pct(sum(textRows, "emailOk") + sum(textRows, "phoneOk") + sum(textRows, "linkedinOk"), textRows.length * 3)}** | **${pct(sum(textRows, "sectionsOk"), sum(textRows, "sectionsTotal"))}** | **${pct(sum(textRows, "linesOk"), sum(textRows, "linesTotal"))}** | **${pct(sum(textRows, "skillsOk"), sum(textRows, "skillsTotal"))}** | **${pct(sum(textRows, "monthsOk"), textRows.length)}** | |

- *Contact fields*: email, phone and LinkedIn extracted exactly.
- *Sections recognized*: standard sections detected from headings. The "creative" layout uses headings like "Where I've Worked" on purpose, to show what non-standard headings cost.
- *Bullet lines intact*: each experience or project bullet comes out as exactly one whole line (not split by wrapping, not merged with a neighbour). Evidence quotes depend on this.
- *Skills recovered*: skills present in the source content that were found in the extracted text.

## B. Job post requirement extraction (${jobs.length} hand-labeled posts, ${job.goldTotal} requirements)

| Metric | Result |
| --- | --- |
| Requirements found (recall) | ${pct(job.found, job.goldTotal)} (${job.found}/${job.goldTotal}) |
| Extracted lines that are real requirements (precision) | ${pct(job.found, job.extracted)} (${job.found}/${job.extracted}) |
| Required vs nice-to-have correct | ${pct(job.priorityOk, job.found)} (${job.priorityOk}/${job.found}) |

The posts and labels were written by the project author, so this is a small, single-annotator test. Errors:

${job.errors.length ? job.errors.map((e) => `- ${e}`).join("\n") : "- None"}

## C. Evidence matching with planted gaps (${personas.length} CVs)

For each CV, the job post asks for 5 skills the person actually used in their experience and up to 4 skills they do not have.

| | Result |
| --- | --- |
| Skills used in experience marked "Shown" | ${ev.tp}/${ev.tp + ev.fn} |
| Absent skills marked "Not found" | ${ev.tn}/${ev.tn + ev.fp} |
| False "Not found" rate | ${pct(ev.fn, ev.tp + ev.fn)} |
| False "Shown" rate | ${pct(ev.fp, ev.tn + ev.fp)} |

${ev.errors.length ? ev.errors.map((e) => `- ${e}`).join("\n") : "No errors."}

## D. Name-swap test

Each CV was re-analyzed with ${4} different names (Arabic, Hebrew, English and Chinese). Results identical in **${ns.identical}/${ns.pairs}** pairs.
The rules engine never reads the name, so this guards against future changes (for example an AI step) introducing name-based differences.
`;
  writeFileSync(join(ROOT, "bench", "RESULTS.md"), md);
  writeFileSync(join(ROOT, "bench", "results.json"), JSON.stringify({ rows, job, ev, ns }, null, 2));
  console.log(md);

  const failed = ns.identical !== ns.pairs;
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
