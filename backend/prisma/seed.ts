/**
 * DEVNOTES seed — idempotent, safe to run twice.
 *
 * Admin credentials come ONLY from ADMIN_EMAIL / ADMIN_PASSWORD in
 * backend/.env (see .env.example). There is deliberately no fallback
 * credential: missing env vars are a hard error.
 *
 * Run: npm run db:seed   (from repo root: npm run db:seed --workspace=backend)
 */
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { PrismaClient } from "../src/generated/prisma/client";

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const ADMIN_EMAIL = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("Seed failed: DATABASE_URL is not set in backend/.env");
  process.exit(1);
}
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error(
    "Seed failed: ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env " +
      "(see backend/.env.example). No default admin credential exists.",
  );
  process.exit(1);
}
if (ADMIN_PASSWORD.length < 8) {
  console.error("Seed failed: ADMIN_PASSWORD must be at least 8 characters.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: DATABASE_URL }),
});

// --- Tiptap content builders (standard doc JSON, contract node set) ---
const text = (t: string) => ({ type: "text", text: t });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const h = (level: number, t: string) => ({
  type: "heading",
  attrs: { level },
  content: [text(t)],
});
const code = (language: string, t: string) => ({
  type: "codeBlock",
  attrs: { language },
  content: [text(t)],
});
const li = (t: string) => ({ type: "listItem", content: [p(text(t))] });
const ul = (...items: string[]) => ({ type: "bulletList", content: items.map(li) });
const callout = (variant: string, t: string) => ({
  type: "callout",
  attrs: { variant },
  content: [p(text(t))],
});
const doc = (...content: unknown[]) => ({ type: "doc", content });

function plainText(node: unknown): string {
  if (typeof node !== "object" || node === null) return "";
  const n = node as { text?: string; content?: unknown[] };
  const own = typeof n.text === "string" ? n.text : "";
  const kids = Array.isArray(n.content) ? n.content.map(plainText).join(" ") : "";
  return `${own} ${kids}`.replace(/\s+/g, " ").trim();
}

const closuresDoc = doc(
  p(
    text(
      "A closure is what you get when a function remembers the variables from the scope where it was created, even after that scope has finished running. It sounds exotic, but you use closures every day in JavaScript — event handlers, callbacks and React hooks all rely on them.",
    ),
  ),
  h(2, "A counter that remembers"),
  code(
    "javascript",
    "function makeCounter() {\n  let count = 0;\n  return function () {\n    count += 1;\n    return count;\n  };\n}\n\nconst counter = makeCounter();\ncounter(); // 1\ncounter(); // 2",
  ),
  p(
    text(
      "makeCounter has already returned when counter() runs, yet count is still alive. The inner function closed over count, so JavaScript keeps that variable in memory for as long as the inner function exists.",
    ),
  ),
  h(2, "Why it matters in real code"),
  ul(
    "Private state without classes: variables inside the factory function are unreachable from outside.",
    "Callbacks that remember context: a click handler can use the row id from the loop that created it.",
    "React hooks: useState and useEffect callbacks close over the props and state of that render.",
  ),
  callout(
    "tip",
    "Interview answer in one line: a closure is a function bundled together with references to its surrounding state.",
  ),
  h(2, "The classic loop trap"),
  p(
    text(
      "With var, every callback in a loop shares one variable, so they all print the final value. let creates a fresh binding per iteration, which is why modern code rarely hits this bug. Understanding closures explains both behaviours instead of memorising them.",
    ),
  ),
);

const farmworkDoc = doc(
  p(
    text(
      "In many villages, hiring a tractor still means phone calls, guesswork about who is free, and a notebook entry nobody can verify later. FarmWork is my attempt to replace that chaos with a simple booking flow built for farmers, tractor owners and Krishi Seva Kendras.",
    ),
  ),
  h(2, "The problem"),
  ul(
    "Farmers do not know which tractor owners are available nearby, or at what rate.",
    "Owners manage work requests across calls and messages with no single record.",
    "Payments and dues live in paper notebooks, so disputes are hard to settle.",
  ),
  h(2, "How I am building it"),
  p(
    text(
      "The stack is React with Tailwind CSS on the frontend, Node.js and Express for the API, and PostgreSQL for data. Equipment owners publish machines with rate cards, farmers book against them, and a double-entry ledger records what was charged and what was actually paid, with manual payment confirmation instead of automated payouts in the MVP.",
    ),
  ),
  code(
    "javascript",
    '// Booking request shape (simplified)\n{\n  equipmentId,\n  landId,\n  workType: "ploughing",\n  scheduledDate,\n  acres\n}',
  ),
  callout(
    "info",
    "FarmWork also includes FarmMarket for buying and selling equipment, FarmTech for agri inputs from Krishi Kendras, and ChatX, one community space for all roles.",
  ),
  h(2, "What I am learning"),
  p(
    text(
      "Building role-based access for four user types, modelling a ledger that always balances, and keeping the UI usable on low-end phones are teaching me more than any tutorial project. This article will grow as the product does.",
    ),
  ),
);

async function main() {
  // Admin user (upsert by email; password hash refreshed from env).
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD as string, 12);
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    create: { email: ADMIN_EMAIL as string, passwordHash, role: "ADMIN" },
    update: { passwordHash, isActive: true },
  });

  await prisma.profile.upsert({
    where: { userId: admin.id },
    create: {
      userId: admin.id,
      displayName: "Aashutosh Naikvade",
      authorTitle: "Full-Stack Developer",
      bio: "Full-stack developer building FarmWork, a farm work management and rural commerce platform, and writing notes on programming, engineering and real projects.",
      socialLinks: { github: "https://github.com/Aashutosh9333" },
    },
    update: {},
  });

  const categorySeeds = [
    {
      name: "Programming",
      slug: "programming",
      color: "#2563eb",
      icon: "code",
      sortOrder: 1,
      description: "Languages, frameworks and developer craft.",
    },
    {
      name: "Engineering",
      slug: "engineering",
      color: "#059669",
      icon: "wrench",
      sortOrder: 2,
      description: "System design, databases and how software is built.",
    },
    {
      name: "Projects",
      slug: "projects",
      color: "#d97706",
      icon: "folder",
      sortOrder: 3,
      description: "Build logs from real products.",
    },
    {
      name: "Life Lessons",
      slug: "life-lessons",
      color: "#7c3aed",
      icon: "lightbulb",
      sortOrder: 4,
      description: "Notes on learning, careers and habits.",
    },
  ];
  const categories = new Map<string, string>();
  for (const c of categorySeeds) {
    const row = await prisma.category.upsert({
      where: { slug: c.slug },
      create: c,
      update: {},
    });
    categories.set(c.slug, row.id);
  }

  const tagSeeds = ["javascript", "react", "nodejs", "postgresql"];
  const tags = new Map<string, string>();
  for (const slug of tagSeeds) {
    const name = {
      javascript: "JavaScript",
      react: "React",
      nodejs: "Node.js",
      postgresql: "PostgreSQL",
    }[slug] as string;
    const row = await prisma.tag.upsert({
      where: { slug },
      create: { name, slug },
      update: {},
    });
    tags.set(slug, row.id);
  }

  const settings: Record<string, string | boolean> = {
    siteName: "DEVNOTES",
    tagline: "Notes on building software, one article at a time.",
    description: "A single-author knowledge base on programming, engineering and real projects.",
    timezone: "Asia/Kolkata",
    dateFormat: "dd MMM yyyy",
    defaultSeoTitle: "DEVNOTES",
    defaultMetaDescription: "Articles on programming, engineering and building real products.",
    newsletterEnabled: true,
  };
  for (const [key, value] of Object.entries(settings)) {
    await prisma.siteSetting.upsert({
      where: { key },
      create: { key, valueJson: value },
      update: {},
    });
  }

  const projectSeeds = [
    {
      title: "FarmWork",
      slug: "farmwork",
      summary:
        "Farm work management, custom hiring and rural commerce platform connecting farmers, tractor owners and Krishi Seva Kendras.",
      description:
        "FarmWork connects farmers to tractor and equipment owners for booking farm work, tracks land and work records, and keeps a double-entry ledger with manual payment confirmation. FarmMarket covers buying and selling tractors, equipment, animals, grain and silage; FarmTech brings agri inputs from Krishi Seva Kendras; ChatX is one community space for all roles.",
      difficulty: "Advanced",
      techStack: ["React", "Tailwind CSS", "Node.js", "Express", "PostgreSQL"],
      repoUrl: "https://github.com/Aashutosh9333/FarmWork_v1",
      liveUrl: "",
      sortOrder: 1,
      isPublished: true,
    },
    {
      title: "MS MART",
      slug: "ms-mart",
      summary:
        "Offline-first kirana store ERP and POS for billing, stock and customer dues on Android.",
      description:
        "MS MART is an offline-first point-of-sale and store management app for a kirana shop: billing, inventory and customer dues (udhaar) tracking that keeps working without internet, built with React Native and SQLite.",
      difficulty: "Intermediate",
      techStack: ["React Native", "Expo", "TypeScript", "SQLite"],
      repoUrl: "",
      liveUrl: "",
      sortOrder: 2,
      isPublished: true,
    },
    {
      title: "Dairy Smart Register",
      slug: "dairy-smart-register",
      summary:
        "Milk collection register for dairy farmers: daily entries, rates and payment (pagar) calculations.",
      description:
        "Dairy Smart Register digitises the paper milk register: daily morning/evening collection entries, fat/SNF-based rates, and automatic payment-cycle calculations, with backup and restore between phones.",
      difficulty: "Intermediate",
      techStack: ["React Native", "Expo", "TypeScript", "SQLite"],
      repoUrl: "",
      liveUrl: "",
      sortOrder: 3,
      isPublished: true,
    },
  ];
  for (const project of projectSeeds) {
    await prisma.project.upsert({
      where: { slug: project.slug },
      create: project,
      update: {},
    });
  }

  const articleSeeds = [
    {
      title: "JavaScript Closures Explained",
      slug: "javascript-closures-explained",
      excerpt:
        "What closures really are, why counters remember, and how they show up in callbacks and React hooks.",
      contentJson: closuresDoc,
      categorySlugs: ["programming"],
      tagSlugs: ["javascript"],
    },
    {
      title: "Building FarmWork: booking tractors without phone-call chaos",
      slug: "building-farmwork-booking-tractors",
      excerpt:
        "Why I am building FarmWork, the booking and ledger problems it solves, and the stack behind it.",
      contentJson: farmworkDoc,
      categorySlugs: ["projects", "engineering"],
      tagSlugs: ["react", "nodejs", "postgresql"],
    },
  ];
  for (const article of articleSeeds) {
    const existing = await prisma.post.findUnique({ where: { slug: article.slug } });
    if (existing) continue; // never overwrite edits on re-seed
    const contentText = plainText(article.contentJson);
    const words = contentText.split(/\s+/).filter(Boolean).length;
    await prisma.post.create({
      data: {
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        contentJson: JSON.parse(JSON.stringify(article.contentJson)),
        contentText,
        readingTimeMinutes: Math.max(1, Math.ceil(words / 200)),
        status: "draft",
        authorId: admin.id,
        categories: {
          create: article.categorySlugs.map((s) => ({
            categoryId: categories.get(s) as string,
          })),
        },
        tags: {
          create: article.tagSlugs.map((s) => ({ tagId: tags.get(s) as string })),
        },
      },
    });
  }

  console.log(`Seed complete. Admin: ${ADMIN_EMAIL}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
