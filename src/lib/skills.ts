import { escapeRegExp } from "./text";

/**
 * Curated skill dictionary: canonical name -> aliases.
 * Matching is deterministic. A skill counts only when one of its aliases
 * appears as a whole token, so "Java" does not match inside "JavaScript".
 * Aliases in `exact` are matched case-sensitively (short or ambiguous words).
 */
interface SkillDef {
  name: string;
  aliases?: string[];
  exact?: string[];
  category: "language" | "frontend" | "backend" | "data" | "cloud" | "devops" | "testing" | "tools" | "practice" | "ai";
}

export const SKILLS: SkillDef[] = [
  // Languages
  { name: "JavaScript", aliases: ["javascript", "ecmascript", "es6", "es2015"], exact: ["JS"], category: "language" },
  { name: "TypeScript", aliases: ["typescript"], exact: ["TS"], category: "language" },
  { name: "Python", aliases: ["python", "python3"], category: "language" },
  { name: "Java", aliases: ["java"], category: "language" },
  { name: "C#", aliases: ["c#", "csharp", "c sharp"], category: "language" },
  { name: "C++", aliases: ["c++", "cpp"], category: "language" },
  { name: "Go", aliases: ["golang"], exact: ["Go"], category: "language" },
  { name: "Rust", aliases: ["rust"], category: "language" },
  { name: "Ruby", aliases: ["ruby"], category: "language" },
  { name: "PHP", aliases: ["php"], category: "language" },
  { name: "Kotlin", aliases: ["kotlin"], category: "language" },
  { name: "Swift", aliases: ["swift"], category: "language" },
  { name: "Scala", aliases: ["scala"], category: "language" },
  { name: "SQL", aliases: ["sql"], category: "data" },
  { name: "HTML", aliases: ["html", "html5"], category: "frontend" },
  { name: "CSS", aliases: ["css", "css3"], category: "frontend" },
  { name: "Bash", aliases: ["bash", "shell scripting", "shell scripts"], category: "tools" },

  // Frontend
  { name: "React", aliases: ["react", "react.js", "reactjs"], category: "frontend" },
  { name: "React Native", aliases: ["react native", "react-native"], category: "frontend" },
  { name: "Next.js", aliases: ["next.js", "nextjs", "next js"], category: "frontend" },
  { name: "Angular", aliases: ["angular", "angularjs"], category: "frontend" },
  { name: "Vue", aliases: ["vue", "vue.js", "vuejs"], category: "frontend" },
  { name: "Svelte", aliases: ["svelte", "sveltekit"], category: "frontend" },
  { name: "Redux", aliases: ["redux", "redux toolkit"], category: "frontend" },
  { name: "Tailwind CSS", aliases: ["tailwind", "tailwindcss", "tailwind css"], category: "frontend" },
  { name: "Sass", aliases: ["sass", "scss"], category: "frontend" },
  { name: "Material UI", aliases: ["material ui", "material-ui", "mui"], category: "frontend" },
  { name: "Webpack", aliases: ["webpack"], category: "frontend" },
  { name: "Vite", aliases: ["vite"], category: "frontend" },
  { name: "Accessibility", aliases: ["accessibility", "a11y", "wcag"], category: "frontend" },
  { name: "Responsive design", aliases: ["responsive design", "responsive web design", "mobile-first"], category: "frontend" },
  { name: "PWA", aliases: ["pwa", "progressive web app", "progressive web apps"], category: "frontend" },

  // Backend
  { name: "Node.js", aliases: ["node.js", "nodejs", "node js"], exact: ["Node"], category: "backend" },
  { name: "Express", aliases: ["express", "express.js", "expressjs"], category: "backend" },
  { name: "NestJS", aliases: ["nestjs", "nest.js"], category: "backend" },
  { name: "Django", aliases: ["django"], category: "backend" },
  { name: "Flask", aliases: ["flask"], category: "backend" },
  { name: "FastAPI", aliases: ["fastapi"], category: "backend" },
  { name: "Spring", aliases: ["spring boot", "spring framework", "springboot"], category: "backend" },
  { name: ".NET", aliases: [".net", "dotnet", "asp.net", ".net core"], category: "backend" },
  { name: "Ruby on Rails", aliases: ["rails", "ruby on rails"], category: "backend" },
  { name: "REST APIs", aliases: ["restful", "rest api", "rest apis", "restful api", "restful apis"], category: "backend" },
  { name: "GraphQL", aliases: ["graphql"], category: "backend" },
  { name: "gRPC", aliases: ["grpc"], category: "backend" },
  { name: "WebSockets", aliases: ["websocket", "websockets", "socket.io"], category: "backend" },
  { name: "Microservices", aliases: ["microservices", "microservice", "micro-services"], category: "backend" },
  { name: "Authentication", aliases: ["oauth", "oauth2", "jwt", "authentication", "sso", "clerk", "clerk auth", "firebase auth", "auth0", "role-based access", "rbac"], category: "backend" },

  // Data
  { name: "PostgreSQL", aliases: ["postgresql", "postgres"], category: "data" },
  { name: "MySQL", aliases: ["mysql"], category: "data" },
  { name: "MongoDB", aliases: ["mongodb", "mongo", "mongoose"], category: "data" },
  { name: "Redis", aliases: ["redis"], category: "data" },
  { name: "Elasticsearch", aliases: ["elasticsearch", "elastic search", "opensearch"], category: "data" },
  { name: "DynamoDB", aliases: ["dynamodb"], category: "data" },
  { name: "Firebase", aliases: ["firebase", "firestore"], category: "data" },
  { name: "Supabase", aliases: ["supabase"], category: "data" },
  { name: "Prisma", aliases: ["prisma"], category: "data" },
  { name: "Kafka", aliases: ["kafka"], category: "data" },
  { name: "RabbitMQ", aliases: ["rabbitmq"], category: "data" },
  { name: "Pandas", aliases: ["pandas"], category: "data" },
  { name: "Spark", aliases: ["apache spark", "pyspark"], category: "data" },
  { name: "Data visualization", aliases: ["data visualization", "tableau", "power bi"], category: "data" },

  // Cloud and DevOps
  { name: "AWS", aliases: ["aws", "amazon web services", "ec2", "s3", "aws lambda", "athena"], category: "cloud" },
  { name: "Azure", aliases: ["azure"], category: "cloud" },
  { name: "GCP", aliases: ["gcp", "google cloud", "google cloud platform"], category: "cloud" },
  { name: "Vercel", aliases: ["vercel"], category: "cloud" },
  { name: "Docker", aliases: ["docker", "containerization", "dockerized"], category: "devops" },
  { name: "Kubernetes", aliases: ["kubernetes", "k8s", "eks", "gke"], category: "devops" },
  { name: "Terraform", aliases: ["terraform", "infrastructure as code"], category: "devops" },
  { name: "CI/CD", aliases: ["ci/cd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment", "github actions", "gitlab ci", "jenkins", "circleci"], category: "devops" },
  { name: "Linux", aliases: ["linux", "ubuntu", "unix"], category: "devops" },
  { name: "Monitoring", aliases: ["monitoring", "observability", "prometheus", "grafana", "datadog", "sentry"], category: "devops" },

  // Testing
  { name: "Unit testing", aliases: ["unit testing", "unit tests", "jest", "vitest", "mocha", "pytest", "junit", "tdd", "test-driven"], category: "testing" },
  { name: "End-to-end testing", aliases: ["e2e", "end-to-end testing", "end-to-end tests", "cypress", "playwright", "selenium"], category: "testing" },

  // Tools and practices
  { name: "Git", aliases: ["git", "github", "gitlab", "bitbucket", "version control", "pull requests", "pull request", "feature branches"], category: "tools" },
  { name: "Agile", aliases: ["agile", "scrum", "kanban"], category: "practice" },
  { name: "Jira", aliases: ["jira"], category: "tools" },
  { name: "Figma", aliases: ["figma"], category: "tools" },
  { name: "System design", aliases: ["system design", "software architecture", "scalable systems", "distributed systems"], category: "practice" },
  { name: "Code review", aliases: ["code review", "code reviews", "pull request reviews"], category: "practice" },
  { name: "Performance optimization", aliases: ["performance optimization", "performance tuning", "web performance", "core web vitals"], category: "practice" },
  { name: "Security", aliases: ["application security", "owasp", "secure coding"], category: "practice" },

  // AI
  { name: "LLM APIs", aliases: ["llm", "llms", "openai api", "gpt", "large language models", "prompt engineering", "anthropic api", "claude api"], category: "ai" },
  { name: "Machine learning", aliases: ["machine learning", "ml models", "scikit-learn", "sklearn", "tensorflow", "pytorch"], category: "ai" },
  { name: "RAG", aliases: ["rag", "retrieval augmented generation", "retrieval-augmented generation", "vector database", "embeddings"], category: "ai" },
];

interface Compiled {
  name: string;
  patterns: RegExp[];
}

const BOUNDARY_BEFORE = "(?<![A-Za-z0-9+#])";
const BOUNDARY_AFTER = "(?![A-Za-z0-9+#]|\\.[A-Za-z0-9])";

const COMPILED: Compiled[] = SKILLS.map((s) => ({
  name: s.name,
  patterns: [
    ...(s.aliases ?? []).map(
      (a) => new RegExp(BOUNDARY_BEFORE + escapeRegExp(a).replace(/\\ /g, "[\\s-]+").replace(/ /g, "[\\s-]+") + BOUNDARY_AFTER, "i"),
    ),
    ...(s.exact ?? []).map((a) => new RegExp(BOUNDARY_BEFORE + escapeRegExp(a) + BOUNDARY_AFTER)),
  ],
}));

/**
 * Return canonical skill names found in the text, in dictionary order, without duplicates.
 * Longer matches win over shorter ones that overlap them, so "Tailwind CSS" does not also
 * count as "CSS" and "React Native" does not also count as "React".
 */
export function findSkills(text: string): string[] {
  const spans: { name: string; start: number; end: number }[] = [];
  for (const c of COMPILED) {
    for (const p of c.patterns) {
      const g = new RegExp(p.source, p.flags + "g");
      for (const m of text.matchAll(g)) spans.push({ name: c.name, start: m.index!, end: m.index! + m[0].length });
    }
  }
  spans.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken: { start: number; end: number }[] = [];
  const found = new Set<string>();
  for (const sp of spans) {
    if (taken.some((t) => sp.start < t.end && t.start < sp.end)) continue;
    taken.push(sp);
    found.add(sp.name);
  }
  return COMPILED.map((c) => c.name).filter((n) => found.has(n));
}

export function textHasSkill(text: string, skill: string): boolean {
  return findSkills(text).includes(skill);
}

export function skillCategory(name: string): SkillDef["category"] | undefined {
  return SKILLS.find((s) => s.name === name)?.category;
}

/** The exact strings in `text` that matched a skill (used for the exact-spelling check). */
export function skillSurfaceForms(text: string, skill: string): string[] {
  const c = COMPILED.find((x) => x.name === skill);
  if (!c) return [];
  const forms = new Set<string>();
  for (const p of c.patterns) {
    const g = new RegExp(p.source, p.flags.includes("g") ? p.flags : p.flags + "g");
    for (const m of text.matchAll(g)) forms.add(m[0]);
  }
  return [...forms];
}
