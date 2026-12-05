# Methodology

This document explains what real applicant tracking systems (ATS) are publicly documented to do, what open-source resume tools do, and which of those methods this project uses. Sources are linked inline and were checked in December 2026.

## 1. What real ATS platforms do with a CV

There is no single "ATS algorithm" and no universal score. Public vendor documentation describes four separate mechanisms:

| Mechanism | What is documented | Can a candidate-side tool check it? |
| --- | --- | --- |
| **Parsing** | The CV is converted into profile fields (name, contact, roles, education). Lever's parser fills name, organization and contact fields ([Lever help](https://help.lever.co/hc/en-us/articles/20087345054749)). Parsing can fail and leave fields empty ([Greenhouse help](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse)). | **Partly.** We can show what a standard parser extracts and flag known failure causes. We cannot run a vendor's parser. |
| **Recruiter keyword search** | Recruiters search parsed CVs with keywords and Boolean operators. Taleo describes keyword search as exact matching ([Oracle docs](https://docs.oracle.com/en/cloud/saas/taleo-enterprise/otrcg/c-advancedsearchkeywords.html)); Cornerstone searches the parsed CV and attached resume ([Cornerstone help](https://help.csod.com/help/csod_0/Content/Manager/Recruiting/Candidate_Search_Query/Quick_Search_Tab.htm)). | **Yes, approximately.** We check whether the job post's terms appear in the CV and whether they are spelled the same way. |
| **Screening questions** | Taleo disqualification questions can remove a candidate automatically based on answers, not CV text ([Oracle docs](https://docs.oracle.com/en/cloud/saas/taleo-enterprise/20b/otrec/candidate-prescreening.html)). | **No.** They are set per job by the employer. |
| **AI ranking (optional, per employer)** | Workday HiredScore grades candidates against job requirements ([Workday](https://blog.workday.com/en-us/screen-candidates-50-faster-workday-recruiting.html)); Greenhouse Talent Matching scores against a recruiter-built, weighted calibration and says it does not auto-reject ([Greenhouse](https://support.greenhouse.io/hc/en-us/articles/44682413339675)). Formulas are not published. | **No.** Proprietary and configured by each employer. Any tool claiming to reproduce these scores is guessing. |

The widely repeated claim that "75% of resumes are rejected by ATS" traces back to a resume company called Preptel and has no published methodology ([Fortune, 2014](https://fortune.com/2014/08/22/how-to-keep-your-resume-from-getting-lost-in-cyberspace/)). This project does not use or repeat it.

## 2. What open-source resume tools do

| Project | Method | What we took from it |
| --- | --- | --- |
| [OpenResume](https://github.com/xitanggg/open-resume) (AGPL-3.0) | Reads text items with pdf.js, groups them into lines, treats a bold, all-caps line on its own as a section title (with a keyword fallback), then scores candidate text items per field. It documents that it targets single-column English CVs ([algorithm write-up](https://www.open-resume.com/resume-parser)). | The overall pipeline idea: pdf.js text items, then lines, then sections by heading keywords plus bold and caps cues. No code was copied; this project is written from scratch. |
| [pyresparser](https://pypi.org/project/pyresparser/) (GPL-3.0) | spaCy and NLTK, with skills matched against an editable CSV list ([PyPI](https://pypi.org/project/pyresparser/1.0.1)). | Confirms that a curated skill dictionary is the standard, explainable approach. Ours adds aliases ("NodeJS" = "Node.js") and longest-match rules. |
| [Resume Matcher](https://github.com/srbhr/Resume-Matcher) (Apache-2.0) | Compares resume and job description with language models and vector similarity. | **Deliberately not used for scoring.** A 2026 preprint found that adding markdown formatting alone, with no word changes, raised an embedding similarity score by 0.91 standard deviations, and that no method beat chance at separating fit levels on the best-known public fit dataset ([Research Square](https://www.researchsquare.com/article/rs-11697563), not yet peer reviewed). A peer-reviewed study also found embedding models favored White-associated names in 85.1% of tested cases ([AIES 2024](https://ojs.aaai.org/index.php/AIES/article/view/31748)). |

## 3. The method in this project

1. **Extract.** PDF text via pdf.js (positioned items merged into lines by vertical position, bold detected from font names, wrapped bullet lines rejoined). DOCX via mammoth.
2. **Find sections** from a dictionary of standard headings, with bold or all-caps lines allowed a looser match.
3. **Extract fields** with rules: email, phone, LinkedIn, GitHub, date ranges. Experience months are summed only from dates inside the Experience section, with overlapping jobs counted once.
4. **Parse the job post.** Lines under requirement headings are requirements; lines under nice-to-have headings are preferred; About, Benefits and Responsibilities are ignored. Words in the line itself ("advantage", "is a plus", "must") override the heading. Every decision carries a human-readable reason.
5. **Match evidence** per requirement:
   - Skills are matched through a curated dictionary of 86 skills and their aliases.
   - A skill found in Experience or Projects counts as **shown**. A skill found only in a Skills list or summary is **only listed**, because recruiters read for usage, not lists.
   - "X or Y" requirements are satisfied by either.
   - Years requirements are compared with the summed Experience dates, and the calculation is shown.
   - Requirements with no skill keyword are marked **check yourself**, with the most similar CV line as a suggestion, instead of pretending to know.
6. **Exact-spelling check.** If the post writes "Node.js" and the CV only writes "NodeJS", the user is warned, because recruiter keyword search can be exact-match.
7. **Optional LLM step.** For undecided requirements only, an OpenAI-compatible model may propose a CV line as evidence. Its answer is kept **only if the quoted line exists verbatim in the CV**. Contact details are removed before sending.
8. **No overall score.** The report shows "required items your CV shows: 5 / 6" with each item quoted, so every number can be checked by the user.

## 4. How it is validated

See [bench/RESULTS.md](../bench/RESULTS.md). The benchmark generates CVs with known content in 8 variants (single column, two-column sidebar, table, creative headings, contact in a page header, image-only PDF, Word DOCX, and Word exported to PDF by LibreOffice), then measures what comes back. It also tests job post parsing on hand-labeled posts, evidence matching with planted gaps, and name-swap invariance.

Known limits of the benchmark:

- Synthetic CVs are cleaner than real ones. Real-world accuracy will be lower.
- The job posts and their labels were written by the project author, a single annotator who also wrote the rules. That inflates the score; outside, independently labeled posts are the next step.
- It measures this tool's parser, not any vendor's.
