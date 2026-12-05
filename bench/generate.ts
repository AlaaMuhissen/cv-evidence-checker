/**
 * Generates the synthetic benchmark CVs: every persona in several layouts and file producers.
 * Run once with `npm run bench:generate` (needs Chrome and LibreOffice). Output is committed,
 * so the benchmark itself (`npm run bench`) runs anywhere, including CI.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";

export interface Persona {
  id: string;
  name: string;
  label: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  summary: string;
  work: { position: string; company: string; dates: string; highlights: string[] }[];
  education: { degree: string; institution: string; dates: string }[];
  projects: { name: string; highlights: string[] }[];
  skills: string[];
}

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "bench", "files");
const personas: Persona[] = JSON.parse(readFileSync(join(ROOT, "bench", "personas.json"), "utf8"));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const BASE_CSS = `
  @page { size: A4; margin: 16mm 16mm; }
  body { font-family: "Liberation Sans", Arial, sans-serif; font-size: 10.5pt; color: #111; line-height: 1.35; }
  h1 { font-size: 20pt; margin: 0; } h2 { font-size: 11pt; margin: 14px 0 6px; text-transform: uppercase; letter-spacing: .04em; }
  ul { margin: 4px 0 8px 18px; padding: 0; } li { margin: 2px 0; } p { margin: 2px 0; }
  .role { font-weight: bold; margin-top: 6px; }
`;

type Headings = { summary: string; experience: string; projects: string; education: string; skills: string };
const STANDARD: Headings = { summary: "Summary", experience: "Experience", projects: "Projects", education: "Education", skills: "Skills" };
const CREATIVE: Headings = { summary: "My Story", experience: "Where I've Worked", projects: "Things I Built", education: "Where I Studied", skills: "What I Know" };

function contactLine(p: Persona) {
  return `${p.email} | ${p.phone} | ${p.linkedin} | ${p.github}`;
}

function mainHtml(p: Persona, h: Headings) {
  const work = p.work
    .map((w) => `<p class="role">${esc(w.position)} | ${esc(w.company)} | ${esc(w.dates)}</p><ul>${w.highlights.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`)
    .join("");
  const projects = p.projects.length
    ? `<h2>${h.projects}</h2>` + p.projects.map((pr) => `<p class="role">${esc(pr.name)}</p><ul>${pr.highlights.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`).join("")
    : "";
  return `<h2>${h.summary}</h2><p>${esc(p.summary)}</p><h2>${h.experience}</h2>${work}${projects}`;
}

function sideHtml(p: Persona, h: Headings) {
  return `<h2>${h.education}</h2>${p.education.map((e) => `<p>${esc(e.degree)}, ${esc(e.institution)}, ${esc(e.dates)}</p>`).join("")}<h2>${h.skills}</h2><p>${p.skills.map(esc).join(", ")}</p>`;
}

const layouts: Record<string, (p: Persona) => string> = {
  classic: (p) => `<style>${BASE_CSS}</style><h1>${esc(p.name)}</h1><p>${esc(p.label)}</p><p>${esc(contactLine(p))}</p>${mainHtml(p, STANDARD)}${sideHtml(p, STANDARD)}`,
  sidebar: (p) => `<style>${BASE_CSS} .grid{display:grid;grid-template-columns:32% 1fr;gap:18px}.side{background:#eef2f3;padding:10px}</style>
    <h1>${esc(p.name)}</h1><p>${esc(p.label)}</p>
    <div class="grid"><div class="side"><h2>Contact</h2><p>${esc(p.email)}</p><p>${esc(p.phone)}</p><p>${esc(p.linkedin)}</p><p>${esc(p.github)}</p>${sideHtml(p, STANDARD)}</div>
    <div>${mainHtml(p, STANDARD)}</div></div>`,
  table: (p) => `<style>${BASE_CSS} td{vertical-align:top;padding:4px 6px} td.d{width:28%;color:#444}</style>
    <h1>${esc(p.name)}</h1><p>${esc(p.label)}</p><p>${esc(contactLine(p))}</p>
    <h2>Summary</h2><p>${esc(p.summary)}</p><h2>Experience</h2><table>${p.work
      .map((w) => `<tr><td class="d">${esc(w.dates)}</td><td><b>${esc(w.position)}, ${esc(w.company)}</b><ul>${w.highlights.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></td></tr>`)
      .join("")}</table>${p.projects.length ? `<h2>Projects</h2>` + p.projects.map((pr) => `<p class="role">${esc(pr.name)}</p><ul>${pr.highlights.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`).join("") : ""}${sideHtml(p, STANDARD)}`,
  creative: (p) => `<style>${BASE_CSS}</style><h1>${esc(p.name)}</h1><p>${esc(p.label)}</p><p>${esc(contactLine(p))}</p>${mainHtml(p, CREATIVE)}${sideHtml(p, CREATIVE)}`,
  "header-contact": (p) => `<style>${BASE_CSS} header{position:fixed;top:0;left:0;right:0;font-size:8.5pt;color:#555;border-bottom:1px solid #ccc;padding-bottom:4px} .body{padding-top:28px}</style>
    <header>${esc(contactLine(p))}</header><div class="body"><h1>${esc(p.name)}</h1><p>${esc(p.label)}</p>${mainHtml(p, STANDARD)}${sideHtml(p, STANDARD)}</div>`,
};

async function docxFor(p: Persona): Promise<Buffer> {
  const para = (text: string, bold = false) => new Paragraph({ children: [new TextRun({ text, bold })] });
  const heading = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2 });
  const bullet = (text: string) => new Paragraph({ text, bullet: { level: 0 } });
  const children: Paragraph[] = [
    new Paragraph({ text: p.name, heading: HeadingLevel.HEADING_1 }),
    para(p.label),
    para(contactLine(p)),
    heading("Summary"),
    para(p.summary),
    heading("Experience"),
  ];
  for (const w of p.work) {
    children.push(para(`${w.position} | ${w.company} | ${w.dates}`, true));
    w.highlights.forEach((x) => children.push(bullet(x)));
  }
  if (p.projects.length) {
    children.push(heading("Projects"));
    for (const pr of p.projects) {
      children.push(para(pr.name, true));
      pr.highlights.forEach((x) => children.push(bullet(x)));
    }
  }
  children.push(heading("Education"));
  p.education.forEach((e) => children.push(para(`${e.degree}, ${e.institution}, ${e.dates}`)));
  children.push(heading("Skills"), para(p.skills.join(", ")));
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const executablePath = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
  const browser = await chromium.launch({ executablePath });
  const page = await browser.newPage();

  for (const p of personas) {
    for (const [layout, html] of Object.entries(layouts)) {
      await page.setContent(`<!doctype html><html><body>${html(p)}</body></html>`);
      await page.pdf({ path: join(OUT, `${p.id}--${layout}--chrome.pdf`), format: "A4", printBackground: true });
    }
    // Image-only PDF: a screenshot of the classic layout, with no text layer.
    await page.setViewportSize({ width: 820, height: 1160 });
    await page.setContent(`<!doctype html><html><body style="background:white">${layouts.classic(p)}</body></html>`);
    const png = await page.screenshot({ fullPage: true });
    await page.setContent(`<!doctype html><html><body style="margin:0"><img style="width:100%" src="data:image/png;base64,${png.toString("base64")}"></body></html>`);
    await page.pdf({ path: join(OUT, `${p.id}--image--chrome.pdf`), format: "A4" });

    // Word document, and the same document exported to PDF by LibreOffice (a second PDF producer).
    const docxPath = join(OUT, `${p.id}--word--docx.docx`);
    writeFileSync(docxPath, await docxFor(p));
    execFileSync("soffice", ["--headless", "--convert-to", "pdf", "--outdir", OUT, docxPath], { stdio: "ignore" });
    const converted = join(OUT, `${p.id}--word--docx.pdf`);
    if (existsSync(converted)) renameSync(converted, join(OUT, `${p.id}--word--libreoffice.pdf`));
  }
  await browser.close();

  // The demo sample in the web app is the classic layout of the first persona.
  mkdirSync(join(ROOT, "public", "samples"), { recursive: true });
  copyFileSync(join(OUT, `${personas[0].id}--classic--chrome.pdf`), join(ROOT, "public", "samples", "sample-cv.pdf"));
  console.log(`Generated files in ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
