"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, FileText, LoaderCircle, PenLine, Sparkles } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useCurrentUser } from "@/components/AppShell";
import { PARTICIPANT_NAMES } from "@/lib/participants";

type Draft = { title: string; condition: string; stakes: string; deadline: string | null; body: string; ready: boolean; clarifying_question: string | null };
type Message = { role: "user" | "assistant"; content: string };
const blankDraft: Draft = { title: "", condition: "", stakes: "", deadline: null, body: "", ready: false, clarifying_question: null };
const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export function CreateWorkspace() {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reduceMotion = useReducedMotion();
  const [mode, setMode] = useState<"ai" | "manual">("ai");
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: "Describe what the two of you have agreed to. I’ll help make the condition, stakes, and timing clear without adding terms." }]);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    fetch("/api/agent/status", { cache: "no-store" }).then(async (response) => {
      const data = await response.json() as { mode?: "ai" | "manual" };
      setMode(response.ok && data.mode === "ai" ? "ai" : "manual");
    }).catch(() => setMode("manual"));
  }, []);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault(); inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  const updateField = useCallback((key: keyof Draft, value: string) => setDraft((current) => {
    const next = { ...current, [key]: value, ready: true };
    if (mode === "manual" && key !== "body") {
      const condition = next.condition.trim() || "[TBD: condition]";
      const stakes = next.stakes.trim() || "[TBD: stakes]";
      const deadline = next.deadline ? `Deadline: ${next.deadline}.` : "No deadline was agreed.";
      next.body = `The participants agree that: ${condition}. Stakes: ${stakes}. ${deadline}`;
    }
    return next;
  }), [mode]);

  function useManual() {
    setMode("manual");
    setError("");
    setTouched(false);
  }

  function refreshBody() {
    const condition = draft.condition.trim() || "[TBD: condition]";
    const stakes = draft.stakes.trim() || "[TBD: stakes]";
    const deadline = draft.deadline ? `Deadline: ${draft.deadline}.` : "No deadline was agreed.";
    setDraft((current) => ({ ...current, body: `The participants agree that: ${condition}. Stakes: ${stakes}. ${deadline}`, ready: true }));
  }

  async function sendMessage(event?: React.FormEvent) {
    event?.preventDefault();
    const message = input.trim();
    if (!message || busy || mode !== "ai") return;
    const nextMessages = [...messages, { role: "user" as const, content: message }];
    setMessages(nextMessages); setInput(""); setBusy(true); setError("");
    try {
      const response = await fetch("/api/agent/draft", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages, message }),
      });
      const data = await response.json() as { draft?: Draft; error?: { message?: string; code?: string } };
      if (!response.ok || !data.draft) {
        if (data.error?.code === "AI_NOT_CONFIGURED") setMode("manual");
        throw new Error(data.error?.message || "The draft could not be generated.");
      }
      setDraft(data.draft);
      const reply = data.draft.clarifying_question || (data.draft.ready ? "Here’s a clear draft. Review every field in the preview, edit anything that needs adjustment, then save it as pending." : "I’ve started a draft. Please fill in the remaining details; I’ve marked unknowns as [TBD].");
      setMessages((current) => [...current, { role: "assistant", content: reply }]);
      setTouched(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The draft could not be generated.");
      setMessages((current) => [...current, { role: "assistant", content: "I couldn’t finish that draft. Your message is still here—try again or switch to the manual form." }]);
    } finally { setBusy(false); }
  }

  async function saveContract() {
    if (saving) return;
    setTouched(true); setError("");
    if (!draft.title.trim() || !draft.condition.trim() || !draft.stakes.trim() || !draft.body.trim()) {
      setError("Add a title, condition, stakes, and agreement text before saving.");
      return;
    }
    if (wordCount(draft.body) > 120) {
      setError("Keep the contract body to 120 words or fewer.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/contracts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: draft.title, condition: draft.condition, stakes: draft.stakes, deadline: draft.deadline || null, body: draft.body }),
      });
      const data = await response.json() as { contract?: { id: string }; error?: { message?: string } };
      if (!response.ok || !data.contract) throw new Error(data.error?.message || "The contract could not be saved.");
      router.push(`/contracts/${data.contract.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The contract could not be saved.");
    } finally { setSaving(false); }
  }

  const hasTbd = [draft.title, draft.condition, draft.stakes, draft.body].some((value) => /\[TBD(?:\s*:[^\]]+)?\]/i.test(value));
  return (
    <main className="page-wrap">
      <div className="page-heading"><div><p className="eyebrow">A shared agreement begins here</p><h1>Create contract</h1><p className="page-subtitle">Draft together, review the terms, then save for two independent signatures.</p></div><span className="status pending"><span aria-hidden="true" />Never signed automatically</span></div>
      <div className="create-layout">
        <section className="card composer-card" aria-labelledby="conversation-title">
          <div className="section-head"><div><h2 id="conversation-title">{mode === "ai" ? "Drafting conversation" : "Manual agreement"}</h2><p>{mode === "ai" ? "Plain language in, clear terms out." : "Fill in four fields; the agreement text is generated for you."}</p></div><span className="status">{mode === "ai" ? <><Sparkles size={11} /> AI assisted</> : <><PenLine size={11} /> Manual mode</>}</span></div>
          {mode === "ai" ? <div className="chat-body">
            <div className="chat-messages" aria-live="polite">{messages.map((message, index) => <motion.div key={`${index}-${message.role}`} className={`chat-bubble ${message.role}`} initial={reduceMotion ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }}>{message.content}</motion.div>)}{busy && <div className="chat-bubble" role="status"><LoaderCircle size={13} className="spinner" style={{ display: "inline-block", border: 0 }} /> Thinking…</div>}</div>
            <form className="chat-compose" onSubmit={sendMessage}><textarea ref={inputRef} className="control" placeholder="Describe the bet…" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void sendMessage(); } else if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} aria-label="Describe the agreement" disabled={busy} /><button className="btn btn-primary" type="submit" disabled={busy || !input.trim()} aria-label="Send message"><ArrowUp size={16} /></button></form>
            <p className="chat-hint">Enter to send · Shift+Enter for a new line · / to focus</p>
            <button className="btn btn-quiet" style={{ alignSelf: "flex-start", minHeight: 30, paddingLeft: 0, marginTop: 3 }} type="button" onClick={useManual}>Use manual form instead</button>
          </div> : <div className="preview-content">
            <div className="notice" style={{ marginBottom: 16 }}>Manual fallback is active. No AI credentials are required to create a valid contract.</div>
            <div className="form-grid">
              <div className="field"><label htmlFor="manual-title">1. Title</label><input id="manual-title" className="control" value={draft.title} maxLength={120} placeholder="e.g. Weekend trail challenge" onChange={(e) => updateField("title", e.target.value)} /></div>
              <div className="field"><label htmlFor="manual-condition">2. Condition</label><textarea id="manual-condition" className="control" value={draft.condition} placeholder="What has to happen?" onChange={(e) => updateField("condition", e.target.value)} /></div>
              <div className="field"><label htmlFor="manual-stakes">3. Stakes</label><input id="manual-stakes" className="control" value={draft.stakes} placeholder="What are the agreed stakes?" onChange={(e) => updateField("stakes", e.target.value)} /></div>
              <div className="field"><label htmlFor="manual-deadline">4. Deadline</label><input id="manual-deadline" className="control" type="date" value={draft.deadline ?? ""} onChange={(e) => updateField("deadline", e.target.value)} /><span className="field-hint">Leave blank if the agreement has no deadline.</span></div>
            </div>
            <button className="btn btn-secondary" style={{ marginTop: 17 }} type="button" onClick={refreshBody}><FileText size={14} /> Refresh agreement text</button>
            <button className="btn btn-quiet" style={{ display: "block", marginTop: 5, paddingLeft: 0 }} onClick={() => setMode("ai")} type="button">Back to AI drafting</button>
          </div>}
        </section>
        <section className="card preview-card" aria-labelledby="preview-heading">
          <div className="section-head"><div><h2 id="preview-heading">Live preview</h2><p>Every field is editable before saving.</p></div><span className="status"><FileText size={11} /> Draft · {PARTICIPANT_NAMES[currentUser.role]}</span></div>
          <div className="preview-content">
            <div className="preview-top"><p className="preview-title">Agreement preview</p><p className="detail-id">NOT YET SAVED</p></div>
            <div className="preview-paper">
              <p className="preview-party">{PARTICIPANT_NAMES.A} · {PARTICIPANT_NAMES.B}</p>
              <input className="control" style={{ border: "0", paddingInline: 0, marginTop: 7, font: "500 24px/1.25 Georgia,serif", background: "transparent" }} aria-label="Contract title" placeholder="Contract title" value={draft.title} onChange={(e) => updateField("title", e.target.value)} />
              <div className="preview-edit">
                <div className="field"><label htmlFor="preview-condition">Condition</label><textarea id="preview-condition" className="control" value={draft.condition} placeholder="The condition to be met" onChange={(e) => updateField("condition", e.target.value)} /></div>
                <div className="term-grid" style={{ padding: 0, border: 0 }}><div className="field"><label htmlFor="preview-stakes">Stakes</label><input id="preview-stakes" className="control" value={draft.stakes} placeholder="Agreed stakes" onChange={(e) => updateField("stakes", e.target.value)} /></div><div className="field"><label htmlFor="preview-deadline">Deadline</label><input id="preview-deadline" className="control" type="date" value={draft.deadline ?? ""} onChange={(e) => updateField("deadline", e.target.value)} /></div></div>
                <div className="field"><label htmlFor="preview-body">Agreement text · {wordCount(draft.body)} / 120 words</label><textarea id="preview-body" className="control" style={{ minHeight: 128, font: "15px/1.65 Georgia,serif" }} value={draft.body} placeholder="The written agreement will appear here…" onChange={(e) => updateField("body", e.target.value)} /></div>
              </div>
              <div className="preview-signatures"><div className="preview-signature">{PARTICIPANT_NAMES.A.toUpperCase()} · AWAITING SIGNATURE</div><div className="preview-signature">{PARTICIPANT_NAMES.B.toUpperCase()} · AWAITING SIGNATURE</div></div>
            </div>
            {hasTbd && <p className="notice warning" style={{ marginTop: 14 }}>Review unresolved or empty fields. [TBD] markers remain visible in the saved draft.</p>}
            {error && <p className="form-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
            <div className="save-row"><button className="btn btn-primary" disabled={saving || !draft.title.trim() || !draft.condition.trim() || !draft.stakes.trim() || !draft.body.trim() || wordCount(draft.body) > 120} onClick={saveContract}>{saving ? <><span className="spinner" style={{ borderColor: "#777", borderTopColor: "#fff" }} />Saving…</> : "Review & Save"}</button></div>
            {touched && <p className="footer-note">Saving creates a pending contract; it does not sign for either participant.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
