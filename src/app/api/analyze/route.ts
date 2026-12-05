import { extractText } from "@/lib/extract";
import { analyze } from "@/lib/analyze";
import { llmConfigFromEnv } from "@/lib/llm";

const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Send the CV as multipart form data." }, { status: 400 });
  }

  const file = form.get("cv");
  const jobText = String(form.get("job") ?? "");
  if (!(file instanceof File)) return Response.json({ error: "Upload a CV file." }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "The file is larger than 5 MB." }, { status: 413 });
  if (jobText.length > 30000) return Response.json({ error: "The job post is too long (30,000 characters max)." }, { status: 413 });

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const extraction = await extractText(bytes, file.name);
    const report = await analyze(extraction, jobText, { llm: llmConfigFromEnv() });
    // Nothing is stored: the file and the report live only for this request.
    return Response.json({ report, file: { name: file.name, kind: extraction.kind, pages: extraction.pageCount } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not read this file.";
    return Response.json({ error: message }, { status: 422 });
  }
}
