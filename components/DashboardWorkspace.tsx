"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleX, Clock3, FileText, RefreshCw, Sparkles, Trophy } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { PARTICIPANT_NAMES } from "@/lib/participants";
import { useCurrentUser } from "@/components/AppShell";

type Role = "A" | "B";
type PersonScore = { role: Role; wins: number; losses: number };
type Summary = { totalContracts: number; people: PersonScore[] };
let summaryCache: Summary | null = null;
type BanterTarget = "Wrick" | "Dia" | "both";
type BanterLanguageMode = "hinglish" | "english";
type CachedBanter = { tagline: string; target: BanterTarget; languageMode: BanterLanguageMode; generationCount: number; recentTaglines: string[]; expiresAt: number };
const BANTER_TTL_MS = 3 * 60 * 1000;
const BANTER_STORAGE_KEY = "bluffy:dashboard-banter:v7";
let banterCache: CachedBanter | null = null;
let pendingBanterRequest: Promise<string | null> | null = null;
let lastFallbackTagline = "";

function indiaClock() {
  const hour = Number(new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hourCycle: "h23",
  }).format(new Date()));
  const greeting = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : hour >= 17 && hour < 21 ? "Good evening" : "Good night";
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h12",
  }).format(new Date());
  return { greeting, time };
}

function fallbackTagline() {
  const lines = [
    "Wrick and Dia: two CEOs of chaos, zero minutes of acting normal 😌",
    "Aaj ka agenda: teamwork, nonsense, and pretending this was the plan ✨",
    "Two besties, one shared brain cell, and somehow it’s booked solid 🤝",
  ];
  const choices = lines.filter((line) => line !== lastFallbackTagline);
  const tagline = choices[Math.floor(Math.random() * choices.length)] ?? lines[0];
  lastFallbackTagline = tagline;
  return tagline;
}

function readCachedBanter(): CachedBanter | null {
  if (banterCache) return banterCache;
  try {
    const raw = localStorage.getItem(BANTER_STORAGE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as Partial<CachedBanter>;
    if (typeof cached.tagline !== "string" || typeof cached.expiresAt !== "number" || (cached.target !== "Wrick" && cached.target !== "Dia" && cached.target !== "both") || (cached.languageMode !== "hinglish" && cached.languageMode !== "english") || typeof cached.generationCount !== "number" || !Array.isArray(cached.recentTaglines)) return null;
    banterCache = { tagline: cached.tagline, target: cached.target, languageMode: cached.languageMode, generationCount: cached.generationCount, recentTaglines: cached.recentTaglines.filter((line): line is string => typeof line === "string").slice(0, 8), expiresAt: cached.expiresAt };
    return banterCache;
  } catch { return null; }
}

function getDashboardBanter(previous?: CachedBanter | null): Promise<string | null> {
  const cached = readCachedBanter();
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.tagline);
  if (pendingBanterRequest) return pendingBanterRequest;
  pendingBanterRequest = fetch("/api/dashboard/banter", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ previousTarget: previous?.target ?? cached?.target, generationCount: previous?.generationCount ?? cached?.generationCount, recentTaglines: previous?.recentTaglines ?? cached?.recentTaglines }),
  })
    .then(async (response) => {
      if (!response.ok) return null;
      const data = await response.json() as { tagline?: unknown; target?: unknown; languageMode?: unknown; generationCount?: unknown; recentTaglines?: unknown; expiresAt?: unknown };
      if (typeof data.tagline !== "string" || (data.target !== "Wrick" && data.target !== "Dia" && data.target !== "both") || (data.languageMode !== "hinglish" && data.languageMode !== "english") || typeof data.generationCount !== "number" || !Array.isArray(data.recentTaglines)) return null;
      const expiresAt = typeof data.expiresAt === "number" ? data.expiresAt : Date.now() + BANTER_TTL_MS;
      banterCache = { tagline: data.tagline, target: data.target, languageMode: data.languageMode, generationCount: data.generationCount, recentTaglines: data.recentTaglines.filter((line): line is string => typeof line === "string").slice(0, 8), expiresAt };
      try { localStorage.setItem(BANTER_STORAGE_KEY, JSON.stringify(banterCache)); } catch { /* The in-memory cache still protects this visit. */ }
      return data.tagline;
    })
    .catch(() => null)
    .finally(() => { pendingBanterRequest = null; });
  return pendingBanterRequest;
}

export function DashboardWorkspace() {
  const currentUser = useCurrentUser();
  const reduceMotion = useReducedMotion();
  const [summary, setSummary] = useState<Summary | null>(() => summaryCache);
  const [loading, setLoading] = useState(() => summaryCache === null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(indiaClock);
  const [tagline, setTagline] = useState("Same team, suspiciously competitive energy. Let’s make a little lore today ✨");
  const otherName = currentUser.role === "A" ? PARTICIPANT_NAMES.B : PARTICIPANT_NAMES.A;

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      const data = await response.json() as Summary & { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message || "Could not load the dashboard.");
      summaryCache = data;
      setSummary(data);
      const savedBanter = readCachedBanter();
      const cachedTagline = savedBanter && savedBanter.expiresAt > Date.now() ? savedBanter.tagline : null;
      setTagline(cachedTagline ?? fallbackTagline());
      if (!cachedTagline) void getDashboardBanter(savedBanter).then((generated) => { if (generated) setTagline(generated); });
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the dashboard.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // The summary loads asynchronously and can refresh after an agreement is updated.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const refresh = () => { void load(true); };
    window.addEventListener("ledger:refresh", refresh);
    return () => window.removeEventListener("ledger:refresh", refresh);
  }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(indiaClock()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <main className="page-wrap dashboard-page">
      <motion.section
        className="welcome-hero"
        aria-label={`Welcome, ${currentUser.name} and ${otherName}`}
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: "easeOut" }}
      >
        <div className="welcome-copy">
          <p className="welcome-title"><span className="welcome-hi">Hi,</span> <span className="welcome-name">{currentUser.name}</span> <span className="welcome-amp">&amp;</span> <span className="welcome-name">{otherName}.</span></p>
          <p className="welcome-message"><span className="welcome-greeting"><Sparkles size={16} /> {clock.greeting}</span><span className="welcome-time"><Clock3 size={15} /><strong>{clock.time}</strong><small>IST</small></span><span className="welcome-tagline">{tagline}</span></p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <span className="welcome-orbit orbit-one" /><span className="welcome-orbit orbit-two" />
          <span className="welcome-planet" />
          <span className="welcome-orbit welcome-orbit-front orbit-one orbit-one-front" />
          <span className="welcome-orbit welcome-orbit-front orbit-two orbit-two-front" />
          <span className="welcome-moon-orbit"><span className="welcome-moon-path"><span className="welcome-art-moon" /></span></span>
        </div>
      </motion.section>
      <div className="page-heading">
        <div><p className="eyebrow">Shared space · Wrick and Dia</p><h1>Dashboard</h1><p className="page-subtitle">A quick look at the agreements and the score.</p></div>
        <button className="btn btn-secondary" type="button" disabled={refreshing} onClick={() => void load(true)}><RefreshCw size={14} className={refreshing ? "refresh-spin" : ""} /> Refresh</button>
      </div>
      {error && <p className="notice warning" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
      <section className="dashboard-grid" aria-label="Shared agreement summary" aria-busy={loading || refreshing}>
        <article className="card dashboard-card total-card">
          <div className="dashboard-card-title"><span className="dashboard-icon total-icon"><FileText size={18} /></span><h2>Total contracts</h2></div>
          <p className="dashboard-number">{loading ? "—" : summary?.totalContracts ?? 0}</p>
          <p className="dashboard-card-note">Every agreement in one shared record.</p>
        </article>
        {(summary?.people ?? (["A", "B"] as const).map((role) => ({ role, wins: 0, losses: 0 }))).map((person) => (
          <article className="card dashboard-card person-card" key={person.role}>
            <div className="dashboard-card-title"><span className="dashboard-avatar">{PARTICIPANT_NAMES[person.role].slice(0, 1)}</span><h2>{PARTICIPANT_NAMES[person.role]}</h2></div>
            <div className="dashboard-score-grid">
              <div className="dashboard-stat dashboard-win"><Trophy size={17} /><div><strong>{loading ? "—" : person.wins}</strong><span>{person.wins === 1 ? "win" : "wins"}</span></div></div>
              <div className="dashboard-stat dashboard-loss"><CircleX size={17} /><div><strong>{loading ? "—" : person.losses}</strong><span>{person.losses === 1 ? "loss" : "losses"}</span></div></div>
            </div>
            <p className="dashboard-card-note">Confirmed results only.</p>
          </article>
        ))}
      </section>
    </main>
  );
}
