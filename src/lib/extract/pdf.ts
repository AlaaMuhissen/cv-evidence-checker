/**
 * PDF text extraction with pdf.js.
 *
 * Approach (similar in spirit to the parser OpenResume documents publicly):
 * 1. Read positioned text items from each page.
 * 2. Merge items into lines by their vertical position.
 * 3. Record whether each line is bold or all caps, which helps heading detection.
 *
 * We keep the content-stream order rather than re-sorting by coordinates,
 * because most PDF producers write each column in reading order.
 */

import { headingSection } from "../cv";

export interface PdfLine {
  text: string;
  page: number;
  bold: boolean;
}

export interface PdfExtraction {
  lines: PdfLine[];
  pageCount: number;
  /** Characters pdf.js could not map to Unicode (font encoding problems) */
  unmappedChars: number;
  /** Hyperlink targets in the file (link annotations), in page order */
  links: string[];
}

interface Item {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
  hasEOL: boolean;
}

export async function extractPdf(data: Uint8Array): Promise<PdfExtraction> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // On the server pdf.js runs its worker in the same process ("fake worker"). Loading the worker
  // module here, with a static import path, makes bundlers and file tracing include it and lets
  // pdf.js find it through globalThis.pdfjsWorker instead of a runtime file lookup.
  const g = globalThis as { pdfjsWorker?: unknown };
  if (!g.pdfjsWorker) {
    g.pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  }
  const task = pdfjs.getDocument({
    // pdf.js may detach the buffer it is given, so pass a copy.
    data: data.slice(),
    disableFontFace: true,
    // Needed so font objects keep their names ("Arial-BoldMT"), which is how bold text is detected.
    fontExtraProperties: true,
    useSystemFonts: false,
    verbosity: 0,
  });
  const doc = await task.promise;

  const lines: PdfLine[] = [];
  const links: string[] = [];
  let unmappedChars = 0;

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    // Loading the operator list makes font objects available, so we can read real font names.
    await page.getOperatorList();
    const content = await page.getTextContent();
    for (const a of (await page.getAnnotations()) as { subtype?: string; url?: string }[]) {
      if (a.subtype === "Link" && a.url && !links.includes(a.url)) links.push(a.url);
    }

    const boldCache = new Map<string, boolean>();
    const isBold = (fontName: string): boolean => {
      if (boldCache.has(fontName)) return boldCache.get(fontName)!;
      let bold = false;
      try {
        const font = page.commonObjs.get(fontName) as { name?: string; bold?: boolean } | undefined;
        bold = Boolean(font?.bold) || /bold|black|heavy|semibold|demi/i.test(font?.name ?? "");
      } catch {
        bold = false;
      }
      boldCache.set(fontName, bold);
      return bold;
    };

    let current: { parts: string[]; y: number; boldChars: number; chars: number } | null = null;
    const flush = () => {
      if (!current) return;
      const text = current.parts.join("").replace(/\s+/g, " ").trim();
      if (text) lines.push({ text, page: p, bold: current.chars > 0 && current.boldChars / current.chars > 0.6 });
      current = null;
    };

    let prevEndX: number | null = null;
    for (const raw of content.items as unknown[]) {
      const item = raw as Item;
      if (typeof item.str !== "string") continue;
      const y = item.transform[5];
      const x = item.transform[4];
      const tolerance = Math.max(2, (item.height || 10) * 0.5);

      if (current && Math.abs(current.y - y) > tolerance) {
        flush();
        prevEndX = null;
      }
      if (!current) current = { parts: [], y, boldChars: 0, chars: 0 };

      // Insert a space when two items on the same line are visibly separated.
      if (prevEndX !== null && item.str && x - prevEndX > (item.height || 10) * 0.2) {
        const last = current.parts[current.parts.length - 1] ?? "";
        if (!last.endsWith(" ") && !item.str.startsWith(" ")) current.parts.push(" ");
      }
      current.parts.push(item.str);
      const visible = item.str.replace(/\s/g, "").length;
      current.chars += visible;
      if (visible && isBold(item.fontName)) current.boldChars += visible;
      unmappedChars += (item.str.match(/[�-]/g) ?? []).length;
      prevEndX = x + item.width;

      if (item.hasEOL) {
        flush();
        prevEndX = null;
      }
    }
    flush();
    page.cleanup();
  }

  const pageCount = doc.numPages;
  await task.destroy();
  return { lines: mergeWrappedLines(lines), pageCount, unmappedChars, links };
}

const BULLET_START = /^[\u2022\u25AA\u25CF\u2023\u25E6\u2219\u00B7*-]\s/;
const HAS_DATE_RANGE = /(19|20)\d{2}\s*(?:-|\u2013|\u2014|to)\s*(?:[a-z]+\.?\s*|\d{1,2}[/.])?((19|20)\d{2}|present|current|now)/i;
const CONTACT_LIKE = /^[\w.+-]+@|^(https?:|www\.|[a-z0-9-]+\.(com|io|dev|me|net|org|app)\b)/i;

/**
 * A long line wraps onto a second visual line. Two cases are rejoined:
 * 1. The next line starts with a lowercase letter or "(" (it continues a sentence).
 * 2. The previous line is a bullet that has not ended with a full stop, and the next line
 *    is not a new bullet, a heading-like bold line, or a line with dates (a new role).
 */
export function mergeWrappedLines(lines: PdfLine[]): PdfLine[] {
  const out: PdfLine[] = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    const samePage = prev && prev.page === l.page;
    const continues =
      samePage &&
      !l.bold &&
      headingSection(l.text) === null &&
      !CONTACT_LIKE.test(l.text) &&
      !BULLET_START.test(l.text) &&
      ((/^[a-z(]/.test(l.text) && !/[:.]$/.test(prev.text)) ||
        (BULLET_START.test(prev.text) && !/[.!?:]$/.test(prev.text) && !HAS_DATE_RANGE.test(l.text)));
    if (continues) prev.text = `${prev.text} ${l.text}`;
    else out.push({ ...l });
  }
  return out;
}
