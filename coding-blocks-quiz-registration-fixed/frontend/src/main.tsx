import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Plus,
  Play,
  Trash2,
  LogOut,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Users,
  Download,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  GripVertical,
  Trophy,
  Timer,
  CheckCircle2,
  X,
} from "lucide-react";
import "./styles.css";

const API = import.meta.env.VITE_API_URL || "/api";
async function api(path: string, options: RequestInit = {}) {
  const r = await fetch(API + path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const text = await r.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = text;
  }
  if (!r.ok) throw new Error(data?.error || `Request failed (${r.status})`);
  return data;
}

type Slide = {
  id: string;
  order: number;
  type: string;
  title: string;
  body: string;
  options?: string[];
  settings?: any;
};
type Presentation = {
  id: string;
  title: string;
  description: string;
  slides: Slide[];
};
const slideLabels: any = {
  CONTENT: "Content",
  POLL: "Poll",
  QUIZ: "Quiz",
  WORD_CLOUD: "Word cloud",
  OPEN_ENDED: "Open ended",
};
function Logo() {
  return (
    <div className="logo">
      <div className="logoMark">CB</div>
      <div>
        <b>Coding Blocks</b>
        <span>QUIZ</span>
      </div>
    </div>
  );
}
function Shell({
  children,
  onLogout,
}: {
  children: React.ReactNode;
  onLogout?: () => void;
}) {
  return (
    <>
      <header className="topbar">
        <Link to="/dashboard">
          <Logo />
        </Link>
        {onLogout && (
          <button className="ghost" onClick={onLogout}>
            <LogOut size={17} /> Logout
          </button>
        )}
      </header>
      {children}
    </>
  );
}

function AuthPage() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await api(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(form),
      });
      nav("/dashboard");
    } catch (e: any) {
      setErr(e.message);
    }
  }
  return (
    <Shell>
      <main className="authPage">
        <section className="authHero">
          <div className="pill">Coding Blocks Interactive Learning</div>
          <h1>
            Turn every class into a <em>live experience.</em>
          </h1>
          <p>
            Present, poll, quiz, collect questions and see student responses in
            real time.
          </p>
          <div className="featureGrid">
            <div>⚡ Live responses</div>
            <div>🏆 Quiz leaderboard</div>
            <div>☁️ Word clouds</div>
            <div>✨ AI quiz generator</div>
          </div>
        </section>
        <form className="card authCard" onSubmit={submit}>
          <Logo />
          <h2>
            {mode === "login" ? "Welcome back" : "Create presenter account"}
          </h2>
          {mode === "register" && (
            <label>
              Name
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </label>
          {err && <div className="error">{err}</div>}
          <button className="primary wide">
            {mode === "login" ? "Log in" : "Create account"}
          </button>
          <button
            type="button"
            className="linkBtn"
            onClick={() => setMode(mode === "login" ? "register" : "login")}
          >
            {mode === "login"
              ? "New here? Create an account"
              : "Already have an account? Log in"}
          </button>
        </form>
      </main>
    </Shell>
  );
}

function Dashboard() {
  const nav = useNavigate();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  async function load() {
    try {
      const me = await api("/auth/me");
      setName(me.user.name);
      setItems(await api("/presentations"));
      setLoading(false);
    } catch {
      nav("/");
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function create() {
    const p = await api("/presentations", {
      method: "POST",
      body: JSON.stringify({ title: "Untitled quiz" }),
    });
    nav(`/presentations/${p.id}`);
  }
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    nav("/");
  }
  return (
    <Shell onLogout={logout}>
      <main className="dashboard">
        <div className="pageHead">
          <div>
            <p className="muted">Welcome, {name}</p>
            <h1>Your quizzes</h1>
          </div>
          <button className="primary" onClick={create}>
            <Plus size={18} /> New quiz
          </button>
        </div>
        {loading ? (
          <div className="empty">Loading…</div>
        ) : items.length === 0 ? (
          <div className="empty">No quizzes yet.</div>
        ) : (
          <div className="presentationGrid">
            {items.map((p) => (
              <div
                className="presentationCard"
                key={p.id}
                onClick={() => nav(`/presentations/${p.id}`)}
              >
                <div className="thumb">
                  <Logo />
                </div>
                <h3>{p.title}</h3>
                <p>
                  {p._count.slides} slides · {p._count.sessions} sessions
                </p>
                <span>
                  Updated {new Date(p.updatedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </main>
    </Shell>
  );
}

function Editor() {
  const { id } = useParams();
  const nav = useNavigate();
  const [p, setP] = useState<Presentation | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [ai, setAi] = useState({
    provider: "openai",
    topic: "",
    count: 5,
    difficulty: "medium",
    language: "English",
  });
  const [aiBusy, setAiBusy] = useState(false);
  const [err, setErr] = useState("");
  async function load() {
    try {
      const x = await api(`/presentations/${id}`);
      setP(x);
      setSelected((s) => s || x.slides[0]?.id || "");
    } catch {
      nav("/dashboard");
    }
  }
  useEffect(() => {
    load();
  }, [id]);
  const slide = p?.slides.find((s) => s.id === selected);
  async function patchSlide(changes: any) {
    if (!p || !slide) return;
    setP({
      ...p,
      slides: p.slides.map((s) =>
        s.id === slide.id ? { ...s, ...changes } : s,
      ),
    });
    setSaving(true);
    try {
      await api(`/presentations/${p.id}/slides/${slide.id}`, {
        method: "PATCH",
        body: JSON.stringify(changes),
      });
    } finally {
      setSaving(false);
    }
  }
  async function add(type: string) {
    if (!p) return;
    const defaults: any = {
      CONTENT: { title: "New content slide", body: "Add your content here." },
      POLL: {
        title: "What do you think?",
        options: ["Option 1", "Option 2", "Option 3"],
      },
      QUIZ: {
        title: "Quiz question",
        options: ["Answer A", "Answer B", "Answer C", "Answer D"],
        settings: { correctIndex: 0, points: 100, explanation: "" },
      },
      WORD_CLOUD: { title: "Type one or more words" },
      OPEN_ENDED: { title: "Share your answer" },
    };
    const s = await api(`/presentations/${p.id}/slides`, {
      method: "POST",
      body: JSON.stringify({ type, ...defaults[type] }),
    });
    setP({ ...p, slides: [...p.slides, s] });
    setSelected(s.id);
  }
  async function del() {
    if (!p || !slide || p.slides.length === 1) return;
    await api(`/presentations/${p.id}/slides/${slide.id}`, {
      method: "DELETE",
    });
    await load();
    setSelected(p.slides.find((x) => x.id !== slide.id)?.id || "");
  }
  async function start() {
    if (!p) return;
    const s = await api(`/presentations/${p.id}/sessions`, { method: "POST" });
    nav(`/present/${s.id}`);
  }
  async function generate() {
    if (!p) return;
    setAiBusy(true);
    setErr("");
    try {
      await api("/ai/generate-quiz", {
        method: "POST",
        body: JSON.stringify({
          ...ai,
          count: Number(ai.count),
          presentationId: p.id,
        }),
      });
      setAiOpen(false);
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setAiBusy(false);
    }
  }
  if (!p || !slide) return <div className="empty">Loading editor…</div>;
  return (
    <div className="editor">
      <header className="editorTop">
        <Link to="/dashboard">
          <Logo />
        </Link>
        <input
          className="titleInput"
          value={p.title}
          onChange={(e) => setP({ ...p, title: e.target.value })}
          onBlur={(e) =>
            api(`/presentations/${p.id}`, {
              method: "PATCH",
              body: JSON.stringify({ title: e.target.value }),
            })
          }
        />
        <span className="saveState">{saving ? "Saving…" : "Saved"}</span>
        <button className="aiBtn" onClick={() => setAiOpen(true)}>
          <Sparkles size={17} /> AI Quiz
        </button>
        <button className="primary" onClick={start}>
          <Play size={17} /> Present Live
        </button>
      </header>
      <aside className="slideRail">
        <div className="railActions">
          <button onClick={() => add("CONTENT")}>+ Content</button>
          <button onClick={() => add("POLL")}>+ Poll</button>
          <button onClick={() => add("QUIZ")}>+ Quiz</button>
          <button onClick={() => add("WORD_CLOUD")}>+ Word Cloud</button>
          <button onClick={() => add("OPEN_ENDED")}>+ Open Ended</button>
        </div>
        {p.slides.map((s, i) => (
          <button
            className={"slideMini " + (s.id === selected ? "active" : "")}
            key={s.id}
            onClick={() => setSelected(s.id)}
          >
            <GripVertical size={14} />
            <span>{i + 1}</span>
            <div>
              <b>{slideLabels[s.type]}</b>
              <small>{s.title}</small>
            </div>
          </button>
        ))}
      </aside>
      <main className="canvasWrap">
        <div className="canvas">
          <div className="cbBadge">CODING BLOCKS LIVE</div>
          <h1>{slide.title}</h1>
          {slide.type === "CONTENT" && <p>{slide.body}</p>}
          {["POLL", "QUIZ"].includes(slide.type) && (
            <div className="optionPreview">
              {(slide.options || []).map((o, i) => (
                <div key={i}>
                  <span>{String.fromCharCode(65 + i)}</span>
                  {o}
                </div>
              ))}
            </div>
          )}
          {slide.type === "WORD_CLOUD" && (
            <div className="cloudPreview">
              <span>DSA</span>
              <b>AI</b>
              <em>Java</em>
              <strong>Web</strong>
            </div>
          )}
          {slide.type === "OPEN_ENDED" && (
            <div className="openPreview">Audience answers will appear here</div>
          )}
        </div>
      </main>
      <aside className="settings">
        <div className="settingHead">
          <div>
            <b>{slideLabels[slide.type]}</b>
            <span>Slide {slide.order + 1}</span>
          </div>
          <button
            className="icon danger"
            onClick={del}
            disabled={p.slides.length === 1}
          >
            <Trash2 size={18} />
          </button>
        </div>
        <label>
          Question / title
          <textarea
            value={slide.title}
            onChange={(e) => patchSlide({ title: e.target.value })}
          />
        </label>
        {slide.type === "CONTENT" && (
          <label>
            Body
            <textarea
              rows={8}
              value={slide.body}
              onChange={(e) => patchSlide({ body: e.target.value })}
            />
          </label>
        )}
        {["POLL", "QUIZ"].includes(slide.type) && (
          <>
            <label>Options</label>
            {(slide.options || []).map((o, i) => (
              <div className="optionEdit" key={i}>
                <span>{String.fromCharCode(65 + i)}</span>
                <input
                  value={o}
                  onChange={(e) => {
                    const x = [...(slide.options || [])];
                    x[i] = e.target.value;
                    patchSlide({ options: x });
                  }}
                />
                {slide.type === "QUIZ" && (
                  <input
                    type="radio"
                    name="correct"
                    checked={Number(slide.settings?.correctIndex || 0) === i}
                    onChange={() =>
                      patchSlide({
                        settings: {
                          ...(slide.settings || {}),
                          correctIndex: i,
                        },
                      })
                    }
                  />
                )}
              </div>
            ))}
            <button
              className="secondary wide"
              onClick={() =>
                patchSlide({
                  options: [...(slide.options || []), "New option"],
                })
              }
              disabled={(slide.options || []).length >= 6}
            >
              + Add option
            </button>
          </>
        )}
        {slide.type === "QUIZ" && (
          <>
            <label>
              Points
              <input
                type="number"
                value={slide.settings?.points || 100}
                onChange={(e) =>
                  patchSlide({
                    settings: {
                      ...(slide.settings || {}),
                      points: Number(e.target.value),
                    },
                  })
                }
              />
            </label>
            <label>
              Explanation
              <textarea
                value={slide.settings?.explanation || ""}
                onChange={(e) =>
                  patchSlide({
                    settings: {
                      ...(slide.settings || {}),
                      explanation: e.target.value,
                    },
                  })
                }
              />
            </label>
          </>
        )}
      </aside>
      {aiOpen && (
        <div className="modalBackdrop">
          <div className="modal">
            <div className="modalHead">
              <div>
                <Sparkles /> <h2>Generate quiz with AI</h2>
              </div>
              <button className="icon" onClick={() => setAiOpen(false)}>
                ×
              </button>
            </div>
            <div className="providerToggle">
              <button
                className={ai.provider === "openai" ? "active" : ""}
                onClick={() => setAi({ ...ai, provider: "openai" })}
              >
                ChatGPT
              </button>
              <button
                className={ai.provider === "gemini" ? "active" : ""}
                onClick={() => setAi({ ...ai, provider: "gemini" })}
              >
                Gemini
              </button>
            </div>
            <label>
              Topic
              <textarea
                placeholder="e.g. C++ arrays and time complexity"
                value={ai.topic}
                onChange={(e) => setAi({ ...ai, topic: e.target.value })}
              />
            </label>
            <div className="twoCols">
              <label>
                Questions
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={ai.count}
                  onChange={(e) =>
                    setAi({ ...ai, count: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Difficulty
                <select
                  value={ai.difficulty}
                  onChange={(e) => setAi({ ...ai, difficulty: e.target.value })}
                >
                  <option>easy</option>
                  <option>medium</option>
                  <option>hard</option>
                  <option>mixed</option>
                </select>
              </label>
            </div>
            <label>
              Language
              <input
                value={ai.language}
                onChange={(e) => setAi({ ...ai, language: e.target.value })}
              />
            </label>
            {err && <div className="error">{err}</div>}
            <button
              className="primary wide"
              disabled={aiBusy || !ai.topic.trim()}
              onClick={generate}
            >
              {aiBusy
                ? "Generating…"
                : `Generate with ${ai.provider === "openai" ? "ChatGPT" : "Gemini"}`}
            </button>
            <p className="fine">
              Generated questions are inserted directly as editable quiz slides.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function ResultView({ slide, result }: { slide: Slide; result: any }) {
  if (!result) return <div className="resultEmpty">Waiting for responses…</div>;
  if (["POLL", "QUIZ"].includes(slide.type))
    return (
      <div className="chart">
        <ResponsiveContainer width="100%" height={360}>
          <BarChart data={result.counts || []}>
            <XAxis dataKey="label" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" fill="#f97316" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  if (slide.type === "WORD_CLOUD")
    return (
      <div className="wordCloud">
        {(result.words || []).map((w: any, i: number) => (
          <span key={i} style={{ fontSize: Math.min(54, 18 + w.count * 5) }}>
            {w.text}
          </span>
        ))}
      </div>
    );
  if (slide.type === "OPEN_ENDED")
    return (
      <div className="answerWall">
        {(result.answers || []).map((a: any, i: number) => (
          <div key={i}>
            <b>{a.name}</b>
            <p>{a.text}</p>
          </div>
        ))}
      </div>
    );
  return null;
}
function StudentDetails({
  student,
  onClose,
}: {
  student: any;
  onClose: () => void;
}) {
  return (
    <div className="studentDrawer">
      <div className="studentDrawerHead">
        <div>
          <span>Rank #{student.rank}</span>
          <h2>{student.name}</h2>
        </div>
        <button className="icon" onClick={onClose} aria-label="Close details">
          <X />
        </button>
      </div>
      <div className="studentStats">
        <strong>
          {student.score}
          <small>points</small>
        </strong>
        <strong>
          {student.correct}/{student.answered}
          <small>correct</small>
        </strong>
      </div>
      <div className="responseList">
        {student.responses.map((response: any, index: number) => (
          <div
            key={response.id}
            className={response.isCorrect ? "responseCorrect" : "responseWrong"}
          >
            <span>Q{index + 1}</span>
            <div>
              <b>{response.question}</b>
              <small>
                {response.isCorrect ? "Correct" : "Incorrect"} ·{" "}
                {response.points} pts ·{" "}
                {Math.round((response.responseTimeMs || 0) / 100) / 10}s
                {response.answer?.index !== undefined
                  ? ` · Answer ${String.fromCharCode(65 + response.answer.index)}`
                  : ""}
              </small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FinalDashboard({
  leaderboard,
  onSelect,
}: {
  leaderboard: any[];
  onSelect: (student: any) => void;
}) {
  return (
    <main className="finalDashboard">
      <div className="finalHero">
        <Trophy size={44} />
        <span>QUIZ COMPLETE</span>
        <h1>Final Leaderboard</h1>
        <p>Click any student to view question-wise performance.</p>
      </div>
      <div className="finalBoard">
        {leaderboard.map((student) => (
          <button key={student.id} onClick={() => onSelect(student)}>
            <span className="rankMedal">#{student.rank}</span>
            <b>{student.name}</b>
            <small>
              {student.correct}/{student.answered} correct
            </small>
            <strong>{student.score} pts</strong>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
    </main>
  );
}

function Presenter() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const [s, setS] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [leader, setLeader] = useState<any[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [remaining, setRemaining] = useState(15);
  async function load() {
    try {
      const [session, results] = await Promise.all([
        api(`/sessions/${sessionId}`),
        api(`/sessions/${sessionId}/results`),
      ]);
      setS(session);
      setLeader(results.leaderboard);
      setResult(
        results.results.find(
          (item: any) => item?.slideId === session.currentSlideId,
        ),
      );
    } catch {
      nav("/dashboard");
    }
  }
  useEffect(() => {
    load();
    const poll = window.setInterval(load, 2000);
    return () => window.clearInterval(poll);
  }, [sessionId]);
  useEffect(() => {
    if (!s?.questionStartedAt || s.status === "ENDED") return;
    const tick = () =>
      setRemaining(
        Math.max(
          0,
          15 -
            Math.floor(
              (Date.now() - new Date(s.questionStartedAt).getTime()) / 1000,
            ),
        ),
      );
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [s?.questionStartedAt, s?.status]);
  if (!s) return <div className="empty">Starting live session…</div>;
  if (s.status === "ENDED")
    return (
      <div className="presenter">
        <header className="presentTop">
          <Logo />
        </header>
        <FinalDashboard leaderboard={leader} onSelect={setSelectedStudent} />
        {selectedStudent && (
          <StudentDetails
            student={selectedStudent}
            onClose={() => setSelectedStudent(null)}
          />
        )}
      </div>
    );
  const slides = s.presentation.slides;
  const idx = Math.max(
    0,
    slides.findIndex((item: Slide) => item.id === s.currentSlideId),
  );
  const slide = slides[idx];
  async function state(data: any) {
    const updated = await api(`/sessions/${s.id}/state`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
    setS((current: any) => ({ ...current, ...updated }));
  }
  function go(offset: number) {
    const next = slides[Math.max(0, Math.min(slides.length - 1, idx + offset))];
    state({ currentSlideId: next.id, showResults: false });
  }
  async function endQuiz() {
    if (!window.confirm("End quiz and show the final leaderboard?")) return;
    await api(`/sessions/${s.id}/end`, { method: "POST" });
    await load();
  }
  const joinUrl = `${location.origin}/join/${s.code}`;
  return (
    <div className="presenter kbcStage">
      <header className="presentTop">
        <Logo />
        <div className="joinCode">
          <span>
            Join at <b>{location.host}/join</b>
          </span>
          <strong>{s.code}</strong>
        </div>
        <div className="presentTools">
          <span>
            <Users size={18} /> {s.participants?.length || 0}
          </span>
          <button
            className="ghost"
            onClick={() => state({ locked: !s.locked })}
          >
            {s.locked ? <Lock size={17} /> : <Unlock size={17} />}{" "}
            {s.locked ? "Locked" : "Open"}
          </button>
          <a
            className="ghost"
            href={`${API}/sessions/${s.id}/export.csv`}
            target="_blank"
          >
            <Download size={17} /> CSV
          </a>
          <button className="endQuiz" onClick={endQuiz}>
            End Quiz
          </button>
        </div>
      </header>
      <main className="presentStage">
        <section className="liveSlide kbcQuestion">
          <div className="questionMeta">
            <div className="cbBadge">
              CODING BLOCKS LIVE · {slideLabels[slide.type]}
            </div>
            {slide.type === "QUIZ" && (
              <div className={`timerBadge ${remaining <= 5 ? "urgent" : ""}`}>
                <Timer size={20} /> {remaining}s
              </div>
            )}
          </div>
          <h1>{slide.title}</h1>
          {!s.showResults ? (
            <>
              {slide.type === "CONTENT" && <p>{slide.body}</p>}
              {["POLL", "QUIZ"].includes(slide.type) && (
                <div className="optionPreview large">
                  {(slide.options || []).map(
                    (option: string, index: number) => (
                      <div key={index}>
                        <span>{String.fromCharCode(65 + index)}</span>
                        {option}
                      </div>
                    ),
                  )}
                </div>
              )}
              {["WORD_CLOUD", "OPEN_ENDED"].includes(slide.type) && (
                <div className="waiting">Waiting for audience responses…</div>
              )}
            </>
          ) : (
            <ResultView slide={slide} result={result} />
          )}
        </section>
        <aside className="presentSide">
          <QRCodeSVG value={joinUrl} size={180} />
          <h3>{s.code}</h3>
          <p>Scan to join</p>
          <hr />
          <h4>Live Leaderboard</h4>
          <div className="leaderboard">
            {leader.slice(0, 8).map((student: any) => (
              <button
                key={student.id}
                onClick={() => setSelectedStudent(student)}
              >
                <span>{student.rank}</span>
                <b>{student.name}</b>
                <strong>{student.score}</strong>
              </button>
            ))}
          </div>
        </aside>
      </main>
      <footer className="presentNav">
        <button className="round" onClick={() => go(-1)} disabled={idx === 0}>
          <ChevronLeft />
        </button>
        <span>
          {idx + 1} / {slides.length}
        </span>
        {slide.type !== "CONTENT" && (
          <button
            className="secondary"
            onClick={() => state({ showResults: !s.showResults })}
          >
            {s.showResults ? (
              <>
                <EyeOff size={17} /> Hide results
              </>
            ) : (
              <>
                <Eye size={17} /> Show results
              </>
            )}
          </button>
        )}
        <button
          className="round"
          onClick={() => go(1)}
          disabled={idx === slides.length - 1}
        >
          <ChevronRight />
        </button>
      </footer>
      {selectedStudent && (
        <StudentDetails
          student={selectedStudent}
          onClose={() => setSelectedStudent(null)}
        />
      )}
    </div>
  );
}

function Join() {
  const { code } = useParams();
  const [session, setSession] = useState<any>(null);
  const [name, setName] = useState("");
  const [participant, setParticipant] = useState<any>(null);
  const [answer, setAnswer] = useState<any>(null);
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [remaining, setRemaining] = useState(15);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const lastBeep = useRef<number | null>(null);
  async function load() {
    try {
      const next = await api(`/join/${code}`);
      setSession((old: any) => {
        if (old?.currentSlide?.id !== next.currentSlide?.id) {
          setAnswer(null);
          setSubmitted(false);
          setResult(null);
          setMsg("");
          lastBeep.current = null;
        }
        return next;
      });
      if (participant) {
        const current = await api(
          `/join/${code}/participants/${participant.id}/status`,
        );
        setStatus(current);
        setSubmitted(current.submitted);
      }
      if (next.showResults && next.currentSlide && next.status === "LIVE")
        setResult(await api(`/join/${code}/results`));
    } catch (error: any) {
      setMsg(error.message);
    }
  }
  useEffect(() => {
    load();
    const poll = window.setInterval(load, 1500);
    return () => window.clearInterval(poll);
  }, [code, participant?.id]);
  useEffect(() => {
    if (!session?.questionStartedAt || session.status === "ENDED") return;
    const tick = () => {
      const seconds = Math.max(
        0,
        (session.questionSeconds || 15) -
          Math.floor(
            (Date.now() - new Date(session.questionStartedAt).getTime()) / 1000,
          ),
      );
      setRemaining(seconds);
      if (seconds > 0 && seconds <= 5 && lastBeep.current !== seconds) {
        lastBeep.current = seconds;
        const AudioContextClass =
          window.AudioContext || (window as any).webkitAudioContext;
        const context = new AudioContextClass();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = seconds === 1 ? 880 : 620;
        gain.gain.setValueAtTime(0.12, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          context.currentTime + 0.14,
        );
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.15);
      }
    };
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [session?.questionStartedAt, session?.status]);
  async function join(event: React.FormEvent) {
    event.preventDefault();
    try {
      const next = await api(`/join/${code}`, {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setParticipant(next);
    } catch (error: any) {
      setMsg(error.message);
    }
  }
  async function submitAnswer(payload = answer) {
    if (
      !participant ||
      !session.currentSlide ||
      !payload ||
      submitted ||
      remaining === 0
    )
      return;
    try {
      const response = await api(`/join/${code}/respond`, {
        method: "POST",
        body: JSON.stringify({
          participantId: participant.id,
          slideId: session.currentSlide.id,
          answer: payload,
        }),
      });
      setSubmitted(true);
      setStatus((current: any) => ({
        ...current,
        participant: {
          ...(current?.participant || participant),
          score: response.score,
          rank: response.rank,
        },
      }));
      setMsg("Answer locked. Correct answer will be shown later.");
    } catch (error: any) {
      setMsg(error.message);
    }
  }
  if (!session)
    return (
      <div className="joinPage">
        <Logo />
        <div className="card joinCard">
          <h2>{msg || "Connecting…"}</h2>
        </div>
      </div>
    );
  if (!participant)
    return (
      <div className="joinPage">
        <Logo />
        <form className="card joinCard" onSubmit={join}>
          <div className="pill">Session {code}</div>
          <h1>{session.presentation.title}</h1>
          <p>Enter your name to join. No account needed.</p>
          <input
            placeholder="Your name"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <button className="primary wide">Join session</button>
          {msg && <div className="error">{msg}</div>}
        </form>
      </div>
    );
  if (session.status === "ENDED")
    return (
      <div className="audience kbcAudience">
        <header>
          <Logo />
          <span>Hi, {participant.name}</span>
        </header>
        <FinalDashboard
          leaderboard={status?.leaderboard || []}
          onSelect={setSelectedStudent}
        />
        <div className="myFinal">
          <Trophy />
          <b>Your Rank #{status?.participant?.rank || "–"}</b>
          <strong>{status?.participant?.score || 0} points</strong>
        </div>
        {selectedStudent && (
          <StudentDetails
            student={selectedStudent}
            onClose={() => setSelectedStudent(null)}
          />
        )}
      </div>
    );
  const slide = session.currentSlide as Slide | null;
  const locked =
    submitted || session.locked || (slide?.type === "QUIZ" && remaining === 0);
  return (
    <div className="audience kbcAudience">
      <header>
        <Logo />
        <div className="playerMini">
          <span>#{status?.participant?.rank || "–"} Rank</span>
          <strong>{status?.participant?.score || 0} pts</strong>
        </div>
      </header>
      <main>
        {!slide ? (
          <div className="card joinCard">
            <h2>Waiting for presenter…</h2>
          </div>
        ) : (
          <div className="audienceCard kbcCard">
            <div className="questionMeta">
              <div className="pill">{slideLabels[slide.type]}</div>
              {slide.type === "QUIZ" && (
                <div className={`timerBadge ${remaining <= 5 ? "urgent" : ""}`}>
                  <Timer size={20} /> {remaining}s
                </div>
              )}
            </div>
            <h1>{slide.title}</h1>
            {slide.type === "CONTENT" && <p>{slide.body}</p>}
            {["POLL", "QUIZ"].includes(slide.type) && (
              <>
                <div className="audienceOptions">
                  {(slide.options || []).map((option, index) => (
                    <button
                      key={index}
                      disabled={locked}
                      className={answer?.index === index ? "chosen" : ""}
                      onClick={() => setAnswer({ index })}
                    >
                      <span>{String.fromCharCode(65 + index)}</span>
                      {option}
                    </button>
                  ))}
                </div>
                <button
                  className="primary wide submitAnswer"
                  disabled={!answer || locked}
                  onClick={() => submitAnswer()}
                >
                  {submitted ? (
                    <>
                      <CheckCircle2 size={19} /> Answer Locked
                    </>
                  ) : remaining === 0 ? (
                    "Time Up"
                  ) : (
                    "Submit Answer"
                  )}
                </button>
              </>
            )}
            {["WORD_CLOUD", "OPEN_ENDED"].includes(slide.type) &&
              !submitted && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    submitAnswer({ text: form.get("text") });
                  }}
                >
                  <textarea
                    name="text"
                    placeholder={
                      slide.type === "WORD_CLOUD"
                        ? "Type words…"
                        : "Type your answer…"
                    }
                    required
                  />
                  <button className="primary wide" disabled={session.locked}>
                    Submit
                  </button>
                </form>
              )}
            {session.showResults && result && (
              <ResultView slide={slide} result={result} />
            )}
            {msg && <div className="successMsg">{msg}</div>}
            <div className="liveRank">
              <span>
                Current Rank <b>#{status?.participant?.rank || "–"}</b>
              </span>
              <span>
                Score <b>{status?.participant?.score || 0}</b>
              </span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<AuthPage />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/presentations/:id" element={<Editor />} />
      <Route path="/present/:sessionId" element={<Presenter />} />
      <Route path="/join/:code" element={<Join />} />
      <Route path="/join" element={<JoinLanding />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}
function JoinLanding() {
  const nav = useNavigate();
  const [code, setCode] = useState("");
  return (
    <div className="joinPage">
      <Logo />
      <form
        className="card joinCard"
        onSubmit={(e) => {
          e.preventDefault();
          nav(`/join/${code}`);
        }}
      >
        <h1>Join Coding Blocks Live</h1>
        <p>Enter the 6-digit code shown by your presenter.</p>
        <input
          className="codeInput"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
        />
        <button className="primary wide" disabled={code.length !== 6}>
          Join
        </button>
      </form>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
