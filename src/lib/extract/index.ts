import { extractPdf } from "./pdf";
import { normalize } from "../text";

export type FileKind = "pdf" | "docx" | "text";

export interface Extraction {
  kind: FileKind;
  text: string;
  /** Lines judged bold by the PDF reader (empty for DOCX and text) */
  boldLines: Set<string>;
  pageCount: number | null;
  unmappedChars: number;
  /** Hyperlink targets found in the file */
  links: string[];
}

export function detectKind(bytes: Uint8Array, fileName = ""): FileKind | null {
  // %PDF
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf";
  // DOCX is a ZIP container (PK..)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && /\.docx$/i.test(fileName)) return "docx";
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return "docx";
  if (/\.(txt|md)$/i.test(fileName)) return "text";
  return null;
}

export async function extractText(bytes: Uint8Array, fileName = ""): Promise<Extraction> {
  const kind = detectKind(bytes, fileName);
  if (kind === "pdf") {
    const pdf = await extractPdf(bytes);
    const boldLines = new Set(pdf.lines.filter((l) => l.bold).map((l) => l.text));
    return {
      kind,
      text: normalize(pdf.lines.map((l) => l.text).join("\n")),
      boldLines,
      pageCount: pdf.pageCount,
      unmappedChars: pdf.unmappedChars,
      links: pdf.links,
    };
  }
  if (kind === "docx") {
    const mammoth = await import("mammoth");
    const buffer = Buffer.from(bytes);
    const result = await mammoth.extractRawText({ buffer });
    const html = await mammoth.convertToHtml({ buffer });
    const links = [...new Set([...html.value.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))];
    return { kind, text: normalize(result.value), boldLines: new Set(), pageCount: null, unmappedChars: 0, links };
  }
  if (kind === "text") {
    return { kind, text: normalize(new TextDecoder().decode(bytes)), boldLines: new Set(), pageCount: null, unmappedChars: 0, links: [] };
  }
  throw new Error("Unsupported file. Upload a PDF or DOCX.");
}
