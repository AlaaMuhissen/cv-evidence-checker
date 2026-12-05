import type { ParsedCv, Risk } from "./types";
import type { Extraction } from "./extract";

/** Checks for things that commonly stop software from reading a CV correctly. */
export function findRisks(cv: ParsedCv, extraction: Pick<Extraction, "kind" | "pageCount" | "unmappedChars">): Risk[] {
  const risks: Risk[] = [];

  if (cv.wordCount < 20) {
    risks.push({
      id: "no-text",
      severity: "critical",
      title: "Almost no readable text",
      detail:
        extraction.kind === "pdf"
          ? "This PDF has little or no text layer. It may be a scanned image or exported as pictures. Most systems will store it as an empty profile. Export it again from Word or Google Docs as a text PDF."
          : "Very little text was found in this file.",
    });
    return risks;
  }

  if (extraction.unmappedChars > 5) {
    risks.push({
      id: "garbled",
      severity: "critical",
      title: "Some characters cannot be read",
      detail: `${extraction.unmappedChars} characters came out unreadable. This usually means an unusual font or icon font. Search for words that look broken in the extracted text below, and switch to a standard font.`,
    });
  }

  if (!cv.contact.email) {
    risks.push({ id: "no-email", severity: "critical", title: "No email address found", detail: "Put your email as plain text in the main body, not only inside a header, image or icon link." });
  }
  if (!cv.contact.phone) {
    risks.push({ id: "no-phone", severity: "warning", title: "No phone number found", detail: "Write your phone number as plain text, for example +972 50 123 4567." });
  }

  if (cv.contact.linkedin && !cv.contact.linkedinVisible) {
    risks.push({
      id: "linkedin-hidden",
      severity: "warning",
      title: "Your LinkedIn address is only inside a hyperlink",
      detail: `The CV shows a word like "LinkedIn", but the address itself is hidden in the link. Parsers that read text store only the word, and printed or pasted copies lose the link. Write the address as text: ${cv.contact.linkedin.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}`,
    });
  }
  if (cv.contact.github && !cv.contact.githubVisible) {
    risks.push({
      id: "github-hidden",
      severity: "warning",
      title: "Your GitHub address is only inside a hyperlink",
      detail: `Write it as visible text: ${cv.contact.github.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}`,
    });
  }
  const otherHidden = cv.hiddenLinks.filter((l) => l !== cv.contact.linkedin && l !== cv.contact.github);
  if (otherHidden.length) {
    risks.push({
      id: "hidden-links",
      severity: "info",
      title: `${otherHidden.length} other link${otherHidden.length > 1 ? "s are" : " is"} only clickable, not visible`,
      detail: "Words like \"Live\", \"Code\" or \"Portfolio\" work for someone clicking the PDF, but a text parser keeps only the word. Make sure your portfolio address appears as text at least once.",
    });
  }

  const core: [string, string][] = [
    ["experience", "Experience"],
    ["education", "Education"],
    ["skills", "Skills"],
  ];
  for (const [id, label] of core) {
    if (!cv.sectionsFound.includes(id as never)) {
      risks.push({
        id: `no-${id}`,
        severity: id === "experience" ? "warning" : "info",
        title: `No "${label}" heading recognized`,
        detail: `Parsers map content into fields using standard headings. Use a plain heading such as "${label}"${id === "experience" ? ' or "Work Experience"' : ""}. Creative headings may not be recognized.`,
      });
    }
  }

  if (cv.sectionsFound.includes("experience") && cv.experienceMonths === null) {
    risks.push({
      id: "no-dates",
      severity: "warning",
      title: "No date ranges found under Experience",
      detail: 'Use a consistent format such as "Jan 2023 - Present" or "01/2023 - 06/2024" on each role so systems can calculate your experience.',
    });
  }

  if (!cv.sectionsFound.includes("experience") && cv.sectionsFound.includes("projects")) {
    risks.push({
      id: "projects-no-experience",
      severity: "info",
      title: "Projects but no Experience section",
      detail: "If you did freelance or paid project work, list it under Experience with dates. Some systems only count dated roles toward years of experience.",
    });
  }

  if (extraction.pageCount !== null && extraction.pageCount > 2) {
    risks.push({ id: "long", severity: "info", title: `${extraction.pageCount} pages`, detail: "Parsing is not affected, but recruiters skim. Most junior and mid-level CVs fit in one or two pages." });
  }

  // Lines that look like two columns merged into one ("Python 2021 - 2023 Team lead ...") are hard to detect reliably;
  // we flag very short line fragments, which often mean a table or sidebar was split apart.
  const shortLines = cv.lines.filter((l) => l.text.length <= 3).length;
  if (shortLines > 8) {
    risks.push({
      id: "fragments",
      severity: "warning",
      title: "Many fragmented lines",
      detail: "The text came out in many tiny pieces. This often happens with tables, text boxes or two-column layouts. Check the extracted text below reads in the right order.",
    });
  }

  return risks;
}
