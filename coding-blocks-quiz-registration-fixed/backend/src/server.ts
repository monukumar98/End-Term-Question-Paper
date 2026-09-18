import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
const app = express();
const PORT = Number(process.env.PORT || 4000);
const WEB_ORIGIN = process.env.WEB_ORIGIN || "http://localhost:5173";
const JWT_SECRET =
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV === "production" ? "" : "dev-secret-change-me");
const QUESTION_SECONDS = 15;

const allowedOrigins = WEB_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.set("trust proxy", 1);
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: "2mb" }));

// Vercel catch-all functions may pass `/auth/login` while the standalone
// server receives `/api/auth/login`. Normalise both forms to the API routes.
app.use((req, _res, next) => {
  if (process.env.VERCEL && !req.url.startsWith("/api/")) {
    req.url = `/api${req.url.startsWith("/") ? "" : "/"}${req.url}`;
  }
  next();
});

type AuthRequest = Request & { userId?: string };
function jwtSecret() {
  if (!JWT_SECRET) throw new Error("JWT_SECRET must be configured");
  return JWT_SECRET;
}
function routeParam(req: Request, key: string) {
  const value = req.params[key];
  return Array.isArray(value) ? value[0]! : value!;
}
function cookie(req: Request, name: string) {
  const header = req.headers.cookie || "";
  const match = header
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}
function signToken(userId: string) {
  return jwt.sign({ sub: userId }, jwtSecret(), { expiresIn: "7d" });
}
function setAuthCookie(res: Response, token: string) {
  res.cookie("cblive_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true" || process.env.VERCEL === "1",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}
function auth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : undefined;
    const token = cookie(req, "cblive_token") || bearer;
    if (!token)
      return res.status(401).json({ error: "Authentication required" });
    const decoded = jwt.verify(token, jwtSecret()) as jwt.JwtPayload;
    req.userId = String(decoded.sub);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}
async function ownedPresentation(userId: string, id: string) {
  return prisma.presentation.findFirst({
    where: { id, ownerId: userId },
    include: { slides: { orderBy: { order: "asc" } } },
  });
}
function randomCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
async function uniqueCode() {
  for (let i = 0; i < 20; i++) {
    const code = randomCode();
    if (!(await prisma.liveSession.findUnique({ where: { code } })))
      return code;
  }
  throw new Error("Could not allocate join code");
}

app.get("/api/health", (_req, res) =>
  res.json({
    ok: Boolean(process.env.DATABASE_URL && JWT_SECRET),
    service: "Coding Blocks Quiz API",
    configuration: {
      database: Boolean(process.env.DATABASE_URL),
      authentication: Boolean(JWT_SECRET),
    },
  }),
);

function registrationError(error: unknown) {
  console.error("[auth/register] failed", error);
  if (error instanceof z.ZodError)
    return {
      status: 400,
      message: error.issues[0]?.message || "Invalid registration details",
    };
  if (!process.env.DATABASE_URL)
    return {
      status: 503,
      message: "Registration is unavailable: database is not configured",
    };
  if (!JWT_SECRET)
    return {
      status: 503,
      message: "Registration is unavailable: authentication is not configured",
    };
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002")
      return { status: 409, message: "Email already registered" };
    if (error.code === "P2021")
      return {
        status: 503,
        message: "Registration is unavailable: database tables are not ready",
      };
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return {
      status: 503,
      message: "Registration is unavailable: database connection failed",
    };
  }
  return {
    status: 500,
    message: "Could not register. Please try again shortly",
  };
}

const authSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  email: z.string().email(),
  password: z.string().min(8).max(120),
});
app.post("/api/auth/register", async (req, res) => {
  try {
    const data = authSchema
      .extend({ name: z.string().min(2).max(80) })
      .parse(req.body);
    if (
      await prisma.user.findUnique({
        where: { email: data.email.toLowerCase() },
      })
    )
      return res.status(409).json({ error: "Email already registered" });
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash: await bcrypt.hash(data.password, 12),
      },
    });
    setAuthCookie(res, signToken(user.id));
    res
      .status(201)
      .json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (e) {
    const failure = registrationError(e);
    res.status(failure.status).json({ error: failure.message });
  }
});
app.post("/api/auth/login", async (req, res) => {
  try {
    const data = authSchema
      .pick({ email: true, password: true })
      .parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash)))
      return res.status(401).json({ error: "Invalid email or password" });
    setAuthCookie(res, signToken(user.id));
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (e) {
    res.status(400).json({
      error: e instanceof z.ZodError ? e.issues[0]?.message : "Could not login",
    });
  }
});
app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie("cblive_token");
  res.json({ ok: true });
});
app.get("/api/auth/me", auth, async (req: AuthRequest, res) => {
  const u = await prisma.user.findUnique({
    where: { id: req.userId! },
    select: { id: true, name: true, email: true },
  });
  res.json({ user: u });
});

app.get("/api/presentations", auth, async (req: AuthRequest, res) => {
  const data = await prisma.presentation.findMany({
    where: { ownerId: req.userId! },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { slides: true, sessions: true } } },
  });
  res.json(data);
});
app.post("/api/presentations", auth, async (req: AuthRequest, res) => {
  const body = z
    .object({
      title: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
    })
    .parse(req.body);
  const p = await prisma.presentation.create({
    data: {
      ownerId: req.userId!,
      title: body.title,
      description: body.description || "",
      slides: {
        create: {
          order: 0,
          type: "CONTENT",
          title: "Welcome to Coding Blocks Quiz",
          body: "Click a slide to edit it, or add an interactive question.",
        },
      },
    },
    include: { slides: true },
  });
  res.status(201).json(p);
});
app.get("/api/presentations/:id", auth, async (req: AuthRequest, res) => {
  const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
  if (!p) return res.status(404).json({ error: "Not found" });
  res.json(p);
});
app.patch("/api/presentations/:id", auth, async (req: AuthRequest, res) => {
  const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
  if (!p) return res.status(404).json({ error: "Not found" });
  const body = z
    .object({
      title: z.string().min(1).max(120).optional(),
      description: z.string().max(500).optional(),
    })
    .parse(req.body);
  res.json(
    await prisma.presentation.update({ where: { id: p.id }, data: body }),
  );
});
app.delete("/api/presentations/:id", auth, async (req: AuthRequest, res) => {
  const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
  if (!p) return res.status(404).json({ error: "Not found" });
  await prisma.presentation.delete({ where: { id: p.id } });
  res.json({ ok: true });
});

const slideSchema = z.object({
  type: z.enum(["CONTENT", "POLL", "QUIZ", "WORD_CLOUD", "OPEN_ENDED"]),
  title: z.string().min(1).max(300),
  body: z.string().max(2000).optional(),
  options: z.array(z.string().max(300)).max(10).optional(),
  settings: z.record(z.string(), z.any()).optional(),
});
app.post(
  "/api/presentations/:id/slides",
  auth,
  async (req: AuthRequest, res) => {
    const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
    if (!p) return res.status(404).json({ error: "Not found" });
    const b = slideSchema.parse(req.body);
    const max = p.slides.length
      ? Math.max(...p.slides.map((s) => s.order))
      : -1;
    const slide = await prisma.slide.create({
      data: {
        presentationId: p.id,
        order: max + 1,
        type: b.type,
        title: b.title,
        body: b.body || "",
        options: b.options as Prisma.InputJsonValue | undefined,
        settings: b.settings as Prisma.InputJsonValue | undefined,
      },
    });
    res.status(201).json(slide);
  },
);
app.patch(
  "/api/presentations/:id/slides/:slideId",
  auth,
  async (req: AuthRequest, res) => {
    const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
    if (!p || !p.slides.some((s) => s.id === routeParam(req, "slideId")))
      return res.status(404).json({ error: "Not found" });
    const b = slideSchema.partial().parse(req.body);
    const data: any = { ...b };
    if (b.options) data.options = b.options;
    if (b.settings) data.settings = b.settings;
    res.json(
      await prisma.slide.update({
        where: { id: routeParam(req, "slideId") },
        data,
      }),
    );
  },
);
app.delete(
  "/api/presentations/:id/slides/:slideId",
  auth,
  async (req: AuthRequest, res) => {
    const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
    if (!p || !p.slides.some((s) => s.id === routeParam(req, "slideId")))
      return res.status(404).json({ error: "Not found" });
    await prisma.slide.delete({ where: { id: routeParam(req, "slideId") } });
    const remaining = await prisma.slide.findMany({
      where: { presentationId: p.id },
      orderBy: { order: "asc" },
    });
    for (let i = 0; i < remaining.length; i++)
      await prisma.slide.update({
        where: { id: remaining[i].id },
        data: { order: i },
      });
    res.json({ ok: true });
  },
);
app.post(
  "/api/presentations/:id/slides/reorder",
  auth,
  async (req: AuthRequest, res) => {
    const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
    if (!p) return res.status(404).json({ error: "Not found" });
    const { slideIds } = z
      .object({ slideIds: z.array(z.string()) })
      .parse(req.body);
    const own = new Set(p.slides.map((s) => s.id));
    if (
      slideIds.length !== p.slides.length ||
      slideIds.some((id) => !own.has(id))
    )
      return res.status(400).json({ error: "Invalid slide order" });
    await prisma.$transaction(
      slideIds.map((id, i) =>
        prisma.slide.update({ where: { id }, data: { order: 10000 + i } }),
      ),
    );
    await prisma.$transaction(
      slideIds.map((id, i) =>
        prisma.slide.update({ where: { id }, data: { order: i } }),
      ),
    );
    res.json({ ok: true });
  },
);

app.post(
  "/api/presentations/:id/sessions",
  auth,
  async (req: AuthRequest, res) => {
    const p = await ownedPresentation(req.userId!, routeParam(req, "id"));
    if (!p) return res.status(404).json({ error: "Not found" });
    const code = await uniqueCode();
    const s = await prisma.liveSession.create({
      data: {
        presentationId: p.id,
        code,
        currentSlideId: p.slides[0]?.id,
        questionStartedAt: p.slides[0]?.id ? new Date() : null,
      },
      include: { currentSlide: true },
    });
    res.status(201).json(s);
  },
);
app.get("/api/sessions/:id", auth, async (req: AuthRequest, res) => {
  const s = await prisma.liveSession.findFirst({
    where: {
      id: routeParam(req, "id"),
      presentation: { ownerId: req.userId! },
    },
    include: {
      presentation: { include: { slides: { orderBy: { order: "asc" } } } },
      participants: { orderBy: { score: "desc" } },
    },
  });
  if (!s) return res.status(404).json({ error: "Not found" });
  res.json(s);
});
app.patch("/api/sessions/:id/state", auth, async (req: AuthRequest, res) => {
  const s = await prisma.liveSession.findFirst({
    where: {
      id: routeParam(req, "id"),
      presentation: { ownerId: req.userId! },
    },
    include: { presentation: { include: { slides: true } } },
  });
  if (!s) return res.status(404).json({ error: "Not found" });
  const b = z
    .object({
      currentSlideId: z.string().nullable().optional(),
      showResults: z.boolean().optional(),
      locked: z.boolean().optional(),
    })
    .parse(req.body);
  if (
    b.currentSlideId &&
    !s.presentation.slides.some((x) => x.id === b.currentSlideId)
  )
    return res.status(400).json({ error: "Slide not in presentation" });
  const slideChanged =
    b.currentSlideId !== undefined && b.currentSlideId !== s.currentSlideId;
  const updated = await prisma.liveSession.update({
    where: { id: s.id },
    data: {
      ...b,
      ...(slideChanged
        ? {
            questionStartedAt: b.currentSlideId ? new Date() : null,
            locked: false,
          }
        : {}),
    },
    include: { currentSlide: true },
  });
  res.json(updated);
});
app.post("/api/sessions/:id/end", auth, async (req: AuthRequest, res) => {
  const s = await prisma.liveSession.findFirst({
    where: {
      id: routeParam(req, "id"),
      presentation: { ownerId: req.userId! },
    },
  });
  if (!s) return res.status(404).json({ error: "Not found" });
  const u = await prisma.liveSession.update({
    where: { id: s.id },
    data: { status: "ENDED", endedAt: new Date() },
  });
  res.json(u);
});

async function leaderboardPayload(sessionId: string) {
  const participants = await prisma.participant.findMany({
    where: { sessionId },
    orderBy: [{ score: "desc" }, { joinedAt: "asc" }],
    include: {
      responses: {
        orderBy: { createdAt: "asc" },
        include: { slide: { select: { id: true, title: true, type: true } } },
      },
    },
  });
  return participants.map((participant, index) => {
    const quizResponses = participant.responses.filter(
      (response) => response.slide.type === "QUIZ",
    );
    return {
      id: participant.id,
      name: participant.name,
      score: participant.score,
      rank: index + 1,
      correct: quizResponses.filter((response) => response.isCorrect).length,
      answered: quizResponses.length,
      joinedAt: participant.joinedAt,
      responses: participant.responses.map((response) => ({
        id: response.id,
        slideId: response.slideId,
        question: response.slide.title,
        type: response.slide.type,
        answer: response.answer,
        isCorrect: response.isCorrect,
        points: response.points,
        responseTimeMs: response.responseTimeMs,
      })),
    };
  });
}

async function resultPayload(sessionId: string, slideId: string) {
  const slide = await prisma.slide.findUnique({ where: { id: slideId } });
  if (!slide) return null;
  const responses = await prisma.response.findMany({
    where: { sessionId, slideId },
    include: { participant: { select: { name: true } } },
  });
  const options = Array.isArray(slide.options)
    ? (slide.options as string[])
    : [];
  let result: any = { slideId, type: slide.type, total: responses.length };
  if (["POLL", "QUIZ"].includes(slide.type)) {
    const counts = options.map((label, index) => ({
      index,
      label,
      count: responses.filter((r) => Number((r.answer as any)?.index) === index)
        .length,
    }));
    result = { ...result, counts };
  } else if (slide.type === "WORD_CLOUD") {
    const words = new Map<string, number>();
    for (const r of responses) {
      const text = String((r.answer as any)?.text || "").trim();
      for (const w of text.split(/\s+/).filter(Boolean)) {
        const k = w.toLowerCase();
        words.set(k, (words.get(k) || 0) + 1);
      }
    }
    result.words = [...words]
      .map(([text, count]) => ({ text, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 60);
  } else if (slide.type === "OPEN_ENDED") {
    result.answers = responses.map((r) => ({
      name: r.participant.name,
      text: String((r.answer as any)?.text || ""),
    }));
  }
  return result;
}
app.get("/api/sessions/:id/results", auth, async (req: AuthRequest, res) => {
  const s = await prisma.liveSession.findFirst({
    where: {
      id: routeParam(req, "id"),
      presentation: { ownerId: req.userId! },
    },
    include: {
      presentation: { include: { slides: { orderBy: { order: "asc" } } } },
    },
  });
  if (!s) return res.status(404).json({ error: "Not found" });
  const results = [];
  for (const slide of s.presentation.slides)
    results.push(await resultPayload(s.id, slide.id));
  res.json({
    results,
    leaderboard: await leaderboardPayload(s.id),
    status: s.status,
  });
});
app.get("/api/sessions/:id/export.csv", auth, async (req: AuthRequest, res) => {
  const s = await prisma.liveSession.findFirst({
    where: {
      id: routeParam(req, "id"),
      presentation: { ownerId: req.userId! },
    },
    include: { responses: { include: { participant: true, slide: true } } },
  });
  if (!s) return res.status(404).send("Not found");
  const esc = (v: any) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const rows = [
    [
      "Participant",
      "Slide",
      "Type",
      "Answer",
      "Correct",
      "Points",
      "Submitted At",
    ],
    ...s.responses.map((r) => [
      r.participant.name,
      r.slide.title,
      r.slide.type,
      JSON.stringify(r.answer),
      r.isCorrect ?? "",
      r.points,
      r.updatedAt.toISOString(),
    ]),
  ];
  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="coding-blocks-live-${s.code}.csv"`,
  );
  res.send(rows.map((x) => x.map(esc).join(",")).join("\n"));
});

app.get("/api/join/:code", async (req, res) => {
  const s = await prisma.liveSession.findUnique({
    where: { code: routeParam(req, "code") },
    include: {
      presentation: { include: { slides: { orderBy: { order: "asc" } } } },
      currentSlide: true,
      _count: { select: { participants: true } },
    },
  });
  if (!s) return res.status(404).json({ error: "Session not found" });
  res.json({
    id: s.id,
    code: s.code,
    presentation: { title: s.presentation.title },
    currentSlide: s.currentSlide,
    showResults: s.showResults,
    locked: s.locked,
    participantCount: s._count.participants,
    status: s.status,
    questionStartedAt: s.questionStartedAt,
    questionSeconds: QUESTION_SECONDS,
    serverNow: new Date().toISOString(),
  });
});
app.get("/api/join/:code/results", async (req, res) => {
  const s = await prisma.liveSession.findUnique({
    where: { code: routeParam(req, "code") },
  });
  if (!s || s.status !== "LIVE" || !s.currentSlideId)
    return res.status(404).json({ error: "Live results not found" });
  if (!s.showResults)
    return res.status(403).json({ error: "Results are hidden" });
  res.json(await resultPayload(s.id, s.currentSlideId));
});
app.post("/api/join/:code", async (req, res) => {
  const s = await prisma.liveSession.findUnique({
    where: { code: routeParam(req, "code") },
  });
  if (!s || s.status !== "LIVE")
    return res.status(404).json({ error: "Session not found or ended" });
  const { name } = z
    .object({ name: z.string().min(1).max(50) })
    .parse(req.body);
  const p = await prisma.participant.create({
    data: { sessionId: s.id, name },
  });
  res.status(201).json(p);
});
app.get(
  "/api/join/:code/participants/:participantId/status",
  async (req, res) => {
    const s = await prisma.liveSession.findUnique({
      where: { code: routeParam(req, "code") },
    });
    if (!s) return res.status(404).json({ error: "Session not found" });
    const board = await leaderboardPayload(s.id);
    const participant = board.find(
      (entry) => entry.id === routeParam(req, "participantId"),
    );
    if (!participant)
      return res.status(404).json({ error: "Participant not found" });
    const submitted = s.currentSlideId
      ? participant.responses.some(
          (response) => response.slideId === s.currentSlideId,
        )
      : false;
    res.json({
      participant: {
        ...participant,
        responses: s.status === "ENDED" ? participant.responses : undefined,
      },
      submitted,
      status: s.status,
      leaderboard: s.status === "ENDED" ? board : undefined,
    });
  },
);
app.post("/api/join/:code/respond", async (req, res) => {
  const { participantId, slideId, answer } = z
    .object({ participantId: z.string(), slideId: z.string(), answer: z.any() })
    .parse(req.body);
  const s = await prisma.liveSession.findUnique({
    where: { code: routeParam(req, "code") },
    include: { currentSlide: true },
  });
  if (!s || s.status !== "LIVE")
    return res.status(404).json({ error: "Session not found" });
  if (s.locked) return res.status(423).json({ error: "Responses are locked" });
  if (s.currentSlideId !== slideId)
    return res.status(409).json({ error: "This slide is no longer active" });
  const p = await prisma.participant.findFirst({
    where: { id: participantId, sessionId: s.id },
  });
  if (!p) return res.status(401).json({ error: "Participant not found" });
  const slide = s.currentSlide!;
  const startedAt = s.questionStartedAt?.getTime() ?? Date.now();
  const responseTimeMs = Math.max(0, Date.now() - startedAt);
  if (slide.type === "QUIZ" && responseTimeMs > QUESTION_SECONDS * 1000)
    return res.status(408).json({ error: "Time is up for this question" });
  let isCorrect: boolean | null = null;
  let points = 0;
  const settings = (slide.settings || {}) as any;
  if (slide.type === "QUIZ") {
    isCorrect = Number(answer?.index) === Number(settings.correctIndex);
    if (isCorrect) {
      const remainingRatio = Math.max(
        0,
        1 - responseTimeMs / (QUESTION_SECONDS * 1000),
      );
      points = 500 + Math.round(500 * remainingRatio);
    }
  }
  const previous = await prisma.response.findUnique({
    where: { participantId_slideId: { participantId, slideId } },
  });
  if (previous)
    return res
      .status(409)
      .json({ error: "Answer already submitted and locked" });
  try {
    await prisma.$transaction([
      prisma.response.create({
        data: {
          sessionId: s.id,
          participantId,
          slideId,
          answer,
          isCorrect,
          points,
          responseTimeMs,
        },
      }),
      prisma.participant.update({
        where: { id: p.id },
        data: {
          score: { increment: points },
          streak: isCorrect ? { increment: 1 } : 0,
        },
      }),
    ]);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return res
        .status(409)
        .json({ error: "Answer already submitted and locked" });
    throw error;
  }
  const board = await leaderboardPayload(s.id);
  const current = board.find((entry) => entry.id === participantId)!;
  res.json({ submitted: true, score: current.score, rank: current.rank });
});

const quizJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "options", "correctIndex", "explanation"],
        properties: {
          question: { type: "string" },
          options: {
            type: "array",
            minItems: 4,
            maxItems: 4,
            items: { type: "string" },
          },
          correctIndex: { type: "integer", minimum: 0, maximum: 3 },
          explanation: { type: "string" },
        },
      },
    },
  },
};
function quizPrompt(
  topic: string,
  count: number,
  difficulty: string,
  language: string,
) {
  return `Create ${count} high-quality multiple-choice quiz questions for Coding Blocks Quiz. Topic: ${topic}. Difficulty: ${difficulty}. Language: ${language}. Exactly 4 plausible options per question, exactly one correct answer, no ambiguous questions, concise explanation. Return only structured data matching the schema.`;
}
async function openAIQuiz(prompt: string) {
  if (!process.env.OPENAI_API_KEY)
    throw new Error("OPENAI_API_KEY is not configured");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.responses.create({
    model: process.env.OPENAI_MODEL || "gpt-5",
    input: prompt,
    text: {
      format: {
        type: "json_schema",
        name: "coding_blocks_quiz",
        schema: quizJsonSchema,
        strict: true,
      },
    },
  } as any);
  const text = response.output_text;
  if (!text) throw new Error("OpenAI returned no text");
  return JSON.parse(text);
}
async function geminiQuiz(prompt: string) {
  if (!process.env.GEMINI_API_KEY)
    throw new Error("GEMINI_API_KEY is not configured");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: quizJsonSchema as any,
    },
  });
  if (!response.text) throw new Error("Gemini returned no text");
  return JSON.parse(response.text);
}
app.post("/api/ai/generate-quiz", auth, async (req: AuthRequest, res) => {
  try {
    const b = z
      .object({
        provider: z.enum(["openai", "gemini"]),
        presentationId: z.string(),
        topic: z.string().min(2).max(300),
        count: z.number().int().min(1).max(20).default(5),
        difficulty: z
          .enum(["easy", "medium", "hard", "mixed"])
          .default("medium"),
        language: z.string().min(2).max(30).default("English"),
      })
      .parse(req.body);
    const p = await ownedPresentation(req.userId!, b.presentationId);
    if (!p) return res.status(404).json({ error: "Presentation not found" });
    const generated =
      b.provider === "openai"
        ? await openAIQuiz(
            quizPrompt(b.topic, b.count, b.difficulty, b.language),
          )
        : await geminiQuiz(
            quizPrompt(b.topic, b.count, b.difficulty, b.language),
          );
    const questions = z
      .object({
        questions: z
          .array(
            z.object({
              question: z.string(),
              options: z.array(z.string()).length(4),
              correctIndex: z.number().int().min(0).max(3),
              explanation: z.string(),
            }),
          )
          .min(1),
      })
      .parse(generated).questions;
    let order = p.slides.length
      ? Math.max(...p.slides.map((s) => s.order)) + 1
      : 0;
    const created = [];
    for (const q of questions) {
      created.push(
        await prisma.slide.create({
          data: {
            presentationId: p.id,
            order: order++,
            type: "QUIZ",
            title: q.question,
            options: q.options,
            settings: {
              correctIndex: q.correctIndex,
              points: 100,
              explanation: q.explanation,
              generatedBy: b.provider,
              topic: b.topic,
            },
          },
        }),
      );
    }
    res.status(201).json({ slides: created, provider: b.provider });
  } catch (e: any) {
    console.error(e);
    res.status(400).json({ error: e?.message || "AI quiz generation failed" });
  }
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Unexpected server error" });
});

export default app;

if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`Coding Blocks Quiz API on :${PORT}`));
}
