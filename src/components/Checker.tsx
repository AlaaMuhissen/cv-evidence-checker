"use client";

import { useRef, useState } from "react";
import type { Evidence, EvidenceStatus, QualityCheck, QualityReport, Report, Requirement, Risk, Summary } from "@/lib/types";

const SAMPLE_JOB = `Requirements
- 3+ years of experience as a full-stack developer
- Strong experience with React and TypeScript
- Experience with Node.js and PostgreSQL
- Experience deploying with Docker
- Excellent communication skills in English
- B.Sc. in Computer Science or equivalent

Nice to have
- Experience with AWS or GCP
- Familiarity with GraphQL
- Experience with Next.js is a plus`;

const STATUS: Record<EvidenceStatus, { label: string; className: string }> = {
  found: { label: "Shown", className: "bg-emerald-100 text-emerald-900 ring-emerald-300" },
  "listed-only": { label: "Only listed", className: "bg-amber-100 text-amber-900 ring-amber-300" },
  partial: { label: "Partly shown", className: "bg-amber-100 text-amber-900 ring-amber-300" },
  missing: { label: "Not found", className: "bg-rose-100 text-rose-900 ring-rose-300" },
  check: { label: "Check yourself", className: "bg-stone-200 text-stone-800 ring-stone-300" },
};

const CHECK_STATUS: Record<QualityCheck["status"], { label: string; className: string }> = {
  pass: { label: "Good", className: "bg-emerald-100 text-emerald-900 ring-emerald-300" },
  improve: { label: "Improve", className: "bg-amber-100 text-amber-900 ring-amber-300" },
  note: { label: "Note", className: "bg-stone-200 text-stone-800 ring-stone-300" },
};

const SEVERITY: Record<Risk["severity"], { label: string; className: string }> = {
  critical: { label: "Fix", className: "bg-rose-600 text-white" },
  warning: { label: "Check", className: "bg-amber-500 text-white" },
  info: { label: "Note", className: "bg-stone-500 text-white" },
};

interface ApiResult {
  report: Report;
  file: { name: string; kind: string; pages: number | null };
}

function months(m: number | null): string {
  if (m === null) return "Not found";
  const y = Math.floor(m / 12);
  const r = m % 12;
  return r ? `${y} yr ${r} mo` : `${y} yr`;
}

export default function Checker() {
  const [file, setFile] = useState<File | null>(null);
  const [job, setJob] = useState("");
  const [result, setResult] = useState<ApiResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function useSampleCv() {
    const res = await fetch("/samples/sample-cv.pdf");
    const blob = await res.blob();
    setFile(new File([blob], "sample-cv.pdf", { type: "application/pdf" }));
  }

  async function submit() {
    if (!file) {
      setError("Choose a CV file first.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    const body = new FormData();
    body.append("cv", file);
    body.append("job", job);
    try {
      const res = await fetch("/api/analyze", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
      setResult(data as ApiResult);
      setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
      <header className="mb-10 max-w-3xl">
        <p className="text-sm font-medium uppercase tracking-wide text-teal-700">CV Evidence Checker</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">
          See what software reads from your CV, and which job requirements it actually proves.
        </h1>
        <p className="mt-4 text-stone-600">
          No made-up &quot;ATS score&quot;. You get the text a parser extracts, readability problems, and a line-by-line list of
          requirements with the exact CV lines that support them. Nothing is stored.
        </p>
      </header>

      <section className="grid gap-5 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm md:grid-cols-2 sm:p-6">
        <div>
          <label className="mb-2 block text-sm font-semibold">1. Your CV (PDF or DOCX)</label>
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) setFile(f);
            }}
            className={`flex h-56 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 text-center transition ${
              dragging ? "border-teal-600 bg-teal-50" : "border-stone-300 hover:border-teal-500 hover:bg-stone-50"
            }`}
          >
            {file ? (
              <>
                <p className="font-medium">{file.name}</p>
                <p className="mt-1 text-sm text-stone-500">{(file.size / 1024).toFixed(0)} KB · click to change</p>
              </>
            ) : (
              <>
                <p className="font-medium">Drop your CV here or click to choose</p>
                <p className="mt-1 text-sm text-stone-500">PDF or DOCX, up to 5 MB</p>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <button type="button" onClick={useSampleCv} className="mt-3 text-sm font-medium text-teal-700 hover:underline">
            Use a sample CV
          </button>
        </div>

        <div className="flex flex-col">
          <label htmlFor="job" className="mb-2 block text-sm font-semibold">
            2. The job post (optional)
          </label>
          <textarea
            id="job"
            value={job}
            onChange={(e) => setJob(e.target.value)}
            placeholder="Leave empty to check your CV on its own, or paste a full job post to see which requirements your CV proves."
            className="h-56 w-full resize-none rounded-xl border border-stone-300 p-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          />
          <button type="button" onClick={() => setJob(SAMPLE_JOB)} className="mt-3 self-start text-sm font-medium text-teal-700 hover:underline">
            Use a sample job post
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 md:col-span-2">
          <button
            type="button"
            onClick={submit}
            disabled={loading}
            className="rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? "Checking..." : "Check my CV"}
          </button>
          {error && <p className="text-sm font-medium text-rose-700">{error}</p>}
        </div>
      </section>

      {result && <Results data={result} />}

      <footer className="mt-16 border-t border-stone-200 pt-6 text-sm text-stone-500">
        <p>
          What this does not do: it cannot see an employer&apos;s screening questions, settings or recruiter decisions, and it does not
          predict interviews. It checks what is checkable. Method and benchmark:{" "}
          <a className="text-teal-700 hover:underline" href="https://github.com/AlaaMuhissen/cv-evidence-checker">
            GitHub
          </a>
          .
        </p>
      </footer>
    </main>
  );
}

function Results({ data }: { data: ApiResult }) {
  const { report } = data;
  const critical = report.risks.filter((r) => r.severity === "critical").length;
  const hasJob = report.requirements.length > 0;

  return (
    <div id="results" className="mt-10 space-y-8">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="CV checks passed"
          value={`${report.summary.passed} / ${report.summary.total}`}
          tone={report.summary.passed === report.summary.total ? "good" : undefined}
          note="Our own checks, listed below. Not a prediction of any company's ATS."
        />
        {hasJob ? (
          <>
            <Stat label="Required items your CV shows" value={`${report.coverage.required.withEvidence} / ${report.coverage.required.total}`} />
            <Stat label="Nice-to-have items your CV shows" value={`${report.coverage.preferred.withEvidence} / ${report.coverage.preferred.total}`} />
          </>
        ) : (
          <>
            <Stat label="Bullets that include a number" value={`${report.quality.bulletsWithNumbers} / ${report.quality.bullets}`} />
            <Stat label="Skills shown in your experience or projects" value={`${report.quality.skillsShown} / ${report.quality.skillsTotal}`} />
          </>
        )}
      </div>

      <FixFirst summary={report.summary} />

      {!hasJob && (
        <p className="rounded-xl bg-teal-50 px-4 py-3 text-sm text-teal-900 ring-1 ring-teal-200">
          Checked your CV on its own. Paste a job post above to also see which of its requirements your CV proves.
        </p>
      )}

      {!hasJob && <QualityCard quality={report.quality} />}

      {hasJob && (
        <Card title="Requirements and the evidence in your CV" subtitle="Each item is quoted from your CV, so you can verify it yourself.">
          <ul className="divide-y divide-stone-200">
            {report.requirements.map((req) => (
              <RequirementRow key={req.id} req={req} ev={report.evidence.find((e) => e.requirementId === req.id)!} />
            ))}
          </ul>
          {report.llmUsed && <p className="mt-4 text-xs text-stone-500">Items marked &quot;AI&quot; were found by a language model and kept only after the quoted line was verified to exist in your CV.</p>}
        </Card>
      )}

      {hasJob && report.missingKeywords.length > 0 && (
        <Card title="Skills in the post that never appear in your CV" subtitle="Add only what is true. Recruiters often search for exact words.">
          <div className="flex flex-wrap gap-2">
            {report.missingKeywords.map((k) => (
              <span key={k} className="rounded-full bg-rose-50 px-3 py-1 text-sm font-medium text-rose-800 ring-1 ring-rose-200">
                {k}
              </span>
            ))}
          </div>
        </Card>
      )}

      {hasJob && <QualityCard quality={report.quality} />}

      <Card title="Readability checks" subtitle="Problems that commonly stop software from reading a CV correctly.">
        {report.risks.length === 0 ? (
          <p className="text-stone-600">No readability problems found.</p>
        ) : (
          <ul className="space-y-3">
            {report.risks.map((r) => (
              <li key={r.id} className="flex gap-3">
                <span className={`mt-0.5 h-fit shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${SEVERITY[r.severity].className}`}>
                  {SEVERITY[r.severity].label}
                </span>
                <div>
                  <p className="font-medium">{r.title}</p>
                  <p className="text-sm text-stone-600">{r.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="What the parser read" subtitle={`${data.file.name} · ${data.file.kind.toUpperCase()}${data.file.pages ? ` · ${data.file.pages} page(s)` : ""} · ${report.cv.wordCount} words`}>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Email" value={report.cv.contact.email} />
          <Field label="Phone" value={report.cv.contact.phone} />
          <Field label="LinkedIn" value={report.cv.contact.linkedin} hint={report.cv.contact.linkedin && !report.cv.contact.linkedinVisible ? "Only inside a hyperlink" : undefined} />
          <Field label="GitHub" value={report.cv.contact.github} hint={report.cv.contact.github && !report.cv.contact.githubVisible ? "Only inside a hyperlink" : undefined} />
          <Field label="Experience from dates" value={months(report.cv.experienceMonths)} />
          <Field label="Sections recognized" value={report.cv.sectionsFound.join(", ") || null} />
        </dl>
        <p className="mt-5 text-sm font-semibold">Skills recognized</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {report.cv.skills.length ? (
            report.cv.skills.map((s) => (
              <span key={s} className="rounded-full bg-stone-100 px-3 py-1 text-sm ring-1 ring-stone-200">
                {s}
              </span>
            ))
          ) : (
            <span className="text-sm text-stone-500">None recognized</span>
          )}
        </div>
        <details className="mt-5">
          <summary className="cursor-pointer text-sm font-semibold text-teal-700">Show the full extracted text, line by line</summary>
          <p className="mt-2 text-xs text-stone-500">If this reads out of order or has broken words, a parser will see the same thing.</p>
          <ol className="mt-3 max-h-96 overflow-auto rounded-lg bg-stone-950 p-4 font-mono text-xs leading-relaxed text-stone-100">
            {report.cv.lines.map((l) => (
              <li key={l.index} className="flex gap-3">
                <span className="w-24 shrink-0 text-stone-500">{l.section ?? "header"}</span>
                <span className="whitespace-pre-wrap break-words">{l.text}</span>
              </li>
            ))}
          </ol>
        </details>
      </Card>
    </div>
  );
}

function FixFirst({ summary }: { summary: Summary }) {
  return (
    <Card title={summary.fixFirst.length ? "What to fix first" : "Nothing urgent to fix"} subtitle="Most important first. Details for each are further down.">
      {summary.fixFirst.length > 0 && (
        <ol className="space-y-3">
          {summary.fixFirst.map((f, i) => (
            <li key={f.title} className="flex gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white">{i + 1}</span>
              <div>
                <p className="font-medium">{f.title}</p>
                <p className="text-sm text-stone-600">{f.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <details className="mt-5">
        <summary className="cursor-pointer text-sm font-semibold text-teal-700">See all {summary.total} checks</summary>
        <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {summary.items.map((i) => (
            <li key={i.title} className="flex gap-2">
              <span className={i.passed ? "text-emerald-700" : "text-rose-700"}>{i.passed ? "\u2713" : "\u2717"}</span>
              <span>{i.title}</span>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

function QualityCard({ quality }: { quality: QualityReport }) {
  const order = { improve: 0, note: 1, pass: 2 } as const;
  const checks = [...quality.checks].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <Card title="CV checks" subtitle="Writing checks that need no job post. Each one quotes the lines it is about.">
      <ul className="divide-y divide-stone-200">
        {checks.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start gap-3 py-4 first:pt-0 last:pb-0">
            <span className={`w-28 shrink-0 rounded-md px-2 py-1 text-center text-xs font-semibold ring-1 ${CHECK_STATUS[c.status].className}`}>
              {CHECK_STATUS[c.status].label}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{c.title}</p>
              <p className="mt-1 text-sm text-stone-600">{c.detail}</p>
              {c.examples.map((e) => (
                <blockquote key={e.lineIndex} className="mt-2 border-l-4 border-amber-400 bg-amber-50/60 px-3 py-1.5 text-sm text-stone-800">
                  &ldquo;{e.text}&rdquo;
                </blockquote>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function RequirementRow({ req, ev }: { req: Requirement; ev: Evidence }) {
  const s = STATUS[ev.status];
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start gap-3">
        <span className={`w-28 shrink-0 rounded-md px-2 py-1 text-center text-xs font-semibold ring-1 ${s.className}`}>{s.label}</span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{req.text}</p>
          <p className="mt-0.5 text-xs text-stone-500" title={req.priorityReason}>
            {req.priority === "required" ? "Required" : "Nice to have"} · {req.priorityReason}
            {ev.method === "llm" && " · AI"}
          </p>
          {ev.quotes.map((q) => (
            <blockquote key={q.lineIndex} className="mt-2 border-l-4 border-teal-600 bg-teal-50/60 px-3 py-1.5 text-sm text-stone-800">
              &ldquo;{q.text}&rdquo;
              <span className="ml-2 text-xs text-stone-500">({q.section ?? "top of CV"})</span>
            </blockquote>
          ))}
          <p className="mt-2 text-sm text-stone-600">{ev.explanation}</p>
          {ev.spellingNotes.map((n) => (
            <p key={n.skill} className="mt-2 rounded-md bg-amber-50 px-3 py-1.5 text-sm text-amber-900 ring-1 ring-amber-200">
              The post writes &ldquo;{n.jobForm}&rdquo;, your CV writes &ldquo;{n.cvForms.join("”, “")}&rdquo;. Some recruiter
              searches match exact words, so consider using the post&apos;s spelling.
            </p>
          ))}
        </div>
      </div>
    </li>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Stat({ label, value, tone, note }: { label: string; value: string; tone?: "good" | "bad"; note?: string }) {
  const color = tone === "bad" ? "text-rose-700" : tone === "good" ? "text-emerald-700" : "text-stone-900";
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-stone-500">{label}</p>
      <p className={`mt-2 text-3xl font-semibold ${color}`}>{value}</p>
      {note && <p className="mt-2 text-xs text-stone-500">{note}</p>}
    </div>
  );
}

function Field({ label, value, hint }: { label: string; value: string | null; hint?: string }) {
  return (
    <div>
      <dt className="text-stone-500">{label}</dt>
      <dd className={value ? "font-medium break-words" : "font-medium text-rose-700"}>{value ?? "Not found"}</dd>
      {hint && <dd className="text-xs font-medium text-amber-700">{hint}</dd>}
    </div>
  );
}
