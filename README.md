# CV Evidence Checker

See what software reads from your CV, and which job requirements your CV actually proves.

Most "ATS checkers" give you a single score and imply it predicts what Workday or Greenhouse will do. No public evidence supports that, so this tool does not give one. The "checks passed" number counts this tool's own named checks; it is not a prediction of any employer's system.

**With just your CV** you get a "checks passed" count (for example 10 / 13), a "what to fix first" list, and:

1. **Can software read your CV?** It shows the exact text and fields a parser extracts and flags known problems: image-only PDFs, unreadable fonts, missing contact details, non-standard headings, dates it cannot read, and profile links hidden behind words like "LinkedIn" (text parsers keep the word and lose the address).
2. **CV checks.** Skills you list but never show in Experience or Projects, bullets without numbers, bullets that start with "Responsible for", repeated opening verbs, very long bullets, "I" and "my", generic phrases like "team player", missing LinkedIn or GitHub links, and role lines that a parser cannot split into job title and company (no company name, ambiguous commas, mixed formats). Every check quotes the lines it is about.

**Add a job post to also see:**

3. **Which requirements your CV proves.** Each requirement is labeled required or nice-to-have (with the reason), then matched to the exact CV line that supports it. "React" in a skills list counts as weaker than a bullet showing where you used React.
4. **Spelling differences.** When the post spells a skill differently from your CV ("Node.js" vs "NodeJS"), you are warned, because recruiter keyword search can be exact-match.

![Report screenshot](docs/screenshot.png)

## What it does not do

It cannot see an employer's screening questions, settings or recruiter decisions, and it does not predict interviews. Real ATS ranking features are optional, configured per employer, and their formulas are not public. [docs/METHODOLOGY.md](docs/METHODOLOGY.md) explains what is publicly documented about Workday, Greenhouse, Lever, Taleo and open-source parsers, and which methods this project uses.

## Checked against a real ATS

A real CV was uploaded to a live Lever application form (not submitted) to compare Lever's own parser with this tool. Lever filled name, email, phone and GitHub, and left **LinkedIn** and **current company** empty.

- **LinkedIn**: this tool had flagged the address as hidden inside a hyperlink (the CV showed only the word "LinkedIn"). Lever left the field empty, consistent with that finding.
- **Current company**: the role lines were rewritten to "Title | Company | Dates" and the CV uploaded again. Lever still left the field empty, so the cause is **unknown**. The role-line check is kept because a consistent title and company format is easier for any parser to split, but it does not claim to fix Lever's current-company field.

One CV on one system is an anecdote, not a benchmark.

## Results on the benchmark

Measured with `npm run bench` on 48 generated CVs with known content (6 people x 8 file variants), 8 hand-labeled job posts and planted skill gaps. Full results: [bench/RESULTS.md](bench/RESULTS.md).

| Check | Result |
| --- | --- |
| Contact fields extracted exactly (text files) | 100% |
| Standard sections recognized | 100% with standard headings, **0%** with creative headings like "Where I've Worked" |
| Bullet lines extracted as one whole line | 98.2% (lowest: two-column sidebar layout, 91.7%) |
| Experience months calculated exactly | 100% with standard headings |
| Image-only PDFs flagged as unreadable | 6/6 |
| Job requirements found / labeled correctly | 38/38 found, 37/38 required-vs-preferred correct |
| Evidence matching with planted gaps | 30/30 used skills shown, 24/24 absent skills not found |
| Same result after changing the candidate's name | 24/24 |

These numbers are optimistic: the CVs are synthetic and cleaner than real ones, and the job posts were labeled by the same person who wrote the rules. They measure this tool's parser, not any vendor's.

## How it works

```
CV (PDF/DOCX) -> text extraction (pdf.js, mammoth) -> lines and sections -> contact, dates, skills
Job post      -> requirement lines -> required or nice-to-have -> skills and years
                                         \-> evidence matching per requirement -> report
```

- Deterministic rules do almost everything, so every result can be explained and tested.
- An optional LLM step (any OpenAI-compatible API) helps only with requirements the rules cannot decide. Its answer is kept only if the CV line it quotes exists word for word in your CV.
- Nothing is stored. The file is processed in memory for one request.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # unit tests (Vitest)
npm run bench        # benchmark on the committed synthetic files
```

Optional LLM step: copy `.env.example` to `.env.local` and set `LLM_API_KEY` (plus `LLM_BASE_URL` and `LLM_MODEL` for non-OpenAI providers).

Regenerating the benchmark files (`npm run bench:generate`) needs Google Chrome and LibreOffice installed.

## Project structure

```
src/lib/extract/   PDF and DOCX text extraction
src/lib/cv.ts      sections, contact details, date ranges, experience months
src/lib/jobPost.ts requirement extraction and required vs nice-to-have
src/lib/skills.ts  skill dictionary with aliases
src/lib/match.ts   evidence matching per requirement
src/lib/llm.ts     optional, grounded LLM step
src/lib/risks.ts   readability checks
src/lib/quality.ts CV checks that need no job post
bench/             synthetic CV generator, labeled job posts, benchmark runner
tests/             unit and integration tests
```

## Limitations

- English only.
- The skill dictionary covers software, data and DevOps roles (86 skills). Other fields need their own list.
- Two-column layouts sometimes split or merge lines; check the extracted text view.
- Years of experience are total years from your Experience dates, not years per skill.

## License

MIT
