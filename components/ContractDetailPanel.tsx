"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Pencil, PenLine, Trash2, X } from "lucide-react";
import { useCurrentUser } from "@/components/AppShell";
import { PARTICIPANT_NAMES, participantName } from "@/lib/participants";

type Role = "A" | "B";
type Outcome = "fulfilled" | "not_fulfilled";
type Signature = { userId: string; signedAt: string; signatureText: string; user: { name: string; role: Role } };
type Person = { id: string; name: string; role: Role } | null;
type EventItem = { id: string; type: string; createdAt: string; payloadJson: Record<string, unknown>; actor: { name: string; role: Role } };
type Contract = {
  id: string; title: string; body: string; condition: string; stakes: string; deadline: string | null;
  status: string; createdAt: string; updatedAt: string; createdBy: Person;
  outcomeProposedById: string | null; outcomeProposedBy: Person; outcomeProposedStatus: Outcome | null; outcomeProposedAt: string | null;
  disputedById: string | null; disputedBy: Person; disputeNote: string | null; disputedPosition: Outcome | null;
  resolutionProposedById: string | null; resolutionProposedBy: Person; resolutionProposedStatus: Outcome | null; resolutionApprovedById: string | null;
  winner: Person; loser: Person;
  winnerCommentary: string | null; loserCommentary: string | null;
  signatures: Signature[]; events: EventItem[];
};
const contractCache = new Map<string, Contract>();
const resultBanterCache = new Map<string, { winner: string; loser: string }>();

const claimLabel = (value: string | null | undefined) => value === "fulfilled" ? "won" : value === "not_fulfilled" ? "lost" : "—";
function contractTease(title: string, stakes: string, winner: string, loser: string, index: number) {
  const cleanTitle = title.trim().replace(/[.!?]+$/, "");
  const cleanStakes = stakes.trim().replace(/[.!?]+$/, "");
  const winnerLines = [
    `${winner} ate “${cleanTitle}” and left zero crumbs 😮‍💨 ${cleanStakes ? `Now collect: ${cleanStakes}.` : "Bragging rights secured. No notes."}`,
    `Main-character moment, ${winner} ✨ “${cleanTitle}” is officially yours. ${cleanStakes ? `The deal still says: ${cleanStakes}.` : "Cue the victory music."}`,
    `${cleanTitle}? Handled. ${winner} understood the assignment 🫡 ${cleanStakes ? `And yes, the stakes still count: ${cleanStakes}.` : "Victory lap: approved."}`,
  ];
  const loserLines = [
    `${loser}, ab comeback arc likho 😭 ${winner} gets this episode. Rematch season is yours to produce.`,
    `Oof, ${loser} 😮‍💨 “${cleanTitle}” went to ${winner}. Plot twist tha, character development bhi hai.`,
    `${loser}, thoda sa L, thoda sa lore 😭 ${winner} takes this round. Your redemption episode starts whenever you say so.`,
  ];
  return { winner: winnerLines[index], loser: loserLines[index] };
}
const eventLabel: Record<string, string> = {
  CONTRACT_CREATED: "Agreement created", CONTRACT_EDITED: "Terms updated", CONTRACT_SIGNED: "Signed",
  CONTRACT_ACTIVATED: "Agreement became live", OUTCOME_PROPOSED: "Result claimed", OUTCOME_CONFIRMED: "Result confirmed",
  OUTCOME_DISPUTED: "Result disputed", DISPUTE_RESOLUTION_PROPOSED: "Final result proposed or counterproposed",
  DISPUTE_RESOLUTION_APPROVED: "Final result agreed", CONTRACT_RESOLVED: "Agreement resolved",
};

export function ContractDetailPanel({ id }: { id: string }) {
  const router = useRouter();
  const currentUser = useCurrentUser();
  const [contract, setContract] = useState<Contract | null>(() => contractCache.get(id) ?? null);
  const [aiResultCopy, setAiResultCopy] = useState<{ winner: string; loser: string } | null>(() => resultBanterCache.get(id) ?? null);
  const [loading, setLoading] = useState(() => !contractCache.has(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [disputeNote, setDisputeNote] = useState("");
  const [editFields, setEditFields] = useState({ title: "", condition: "", stakes: "", deadline: "", body: "" });

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/contracts/${id}`, { cache: "no-store" });
      const data = await response.json() as { contract?: Contract; error?: { message?: string } };
      if (!response.ok || !data.contract) throw new Error(data.error?.message || "That contract could not be loaded.");
      contractCache.set(id, data.contract);
      setContract(data.contract);
      setEditFields({ title: data.contract.title, condition: data.contract.condition, stakes: data.contract.stakes, deadline: data.contract.deadline ? data.contract.deadline.slice(0, 10) : "", body: data.contract.body });
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this contract.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  // The request is asynchronous; state updates happen after the response, not during render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!contract || (contract.status !== "fulfilled" && contract.status !== "not_fulfilled") || !contract.winner || !contract.loser) return;
    let active = true;
    if (contract.winnerCommentary && contract.loserCommentary) {
      const saved = { winner: contract.winnerCommentary, loser: contract.loserCommentary };
      resultBanterCache.set(contract.id, saved);
      queueMicrotask(() => { if (active) setAiResultCopy(saved); });
      return () => { active = false; };
    }
    const storageKey = `bluffy:result-commentary:${contract.id}`;
    const cached = resultBanterCache.get(contract.id) ?? (() => {
      try {
        const value = localStorage.getItem(storageKey);
        if (!value) return null;
        const parsed = JSON.parse(value) as { winner?: unknown; loser?: unknown };
        return typeof parsed.winner === "string" && typeof parsed.loser === "string"
          ? { winner: parsed.winner, loser: parsed.loser }
          : null;
      } catch { return null; }
    })();
    if (cached) {
      resultBanterCache.set(contract.id, cached);
      queueMicrotask(() => { if (active) setAiResultCopy(cached); });
    }
    void fetch(`/api/contracts/${contract.id}/commentary`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cached ? { commentary: cached } : {}),
    })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = await response.json() as { commentary?: { winner?: unknown; loser?: unknown } };
        const commentary = data.commentary;
        return typeof commentary?.winner === "string" && typeof commentary.loser === "string"
          ? { winner: commentary.winner, loser: commentary.loser }
          : null;
      })
      .then((commentary) => {
        if (!active || !commentary) return;
        resultBanterCache.set(contract.id, commentary);
        try { localStorage.setItem(storageKey, JSON.stringify(commentary)); } catch { /* Keep the in-memory copy when storage is unavailable. */ }
        setAiResultCopy(commentary);
      })
      .catch(() => { /* Keep the instant local line if the AI service is unavailable. */ });
    return () => { active = false; };
  }, [contract]);
  const signatures = contract?.signatures ?? [];
  const mySignature = signatures.some((signature) => signature.user.role === currentUser.role);
  const otherRole: Role = currentUser.role === "A" ? "B" : "A";
  const resolutionWaitingForMe = contract?.resolutionProposedById && contract.resolutionProposedById !== currentUser.id;

  async function mutate(path: string, body?: unknown, method = "POST") {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? "{}" : JSON.stringify(body) });
      const data = await response.json() as { contract?: Contract; error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message || "That action could not be completed.");
      if (data.contract) {
        contractCache.set(id, data.contract);
        setContract(data.contract);
        window.dispatchEvent(new CustomEvent("ledger:refresh", { detail: { contract: data.contract } }));
      }
      setDisputeNote("");
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That action could not be completed.");
    } finally { setBusy(false); }
  }

  async function saveEdits(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await mutate(`/api/contracts/${id}`, {
      title: editFields.title, condition: editFields.condition, stakes: editFields.stakes,
      deadline: editFields.deadline || null, body: editFields.body,
    }, "PATCH");
  }

  async function deleteCurrentContract() {
    if (busy || !window.confirm(`Delete “${contract?.title}”? This permanently removes the contract, signatures, and history for both participants.`)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/contracts/${id}`, { method: "DELETE" });
      const data = await response.json() as { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message || "That contract could not be deleted.");
      contractCache.delete(id);
      resultBanterCache.delete(id);
      window.dispatchEvent(new CustomEvent("ledger:refresh", { detail: { deletedId: id } }));
      router.push("/contracts");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That contract could not be deleted.");
      setBusy(false);
    }
  }

  if (loading) return <div className="card loading"><span className="spinner" />Opening contract…</div>;
  if (!contract) return <div className="card detail-empty"><div><p className="notice warning">{error || "This agreement is unavailable."}</p><Link className="btn btn-secondary" href="/contracts" style={{ marginTop: 14 }}><ArrowLeft size={14} /> Back to contracts</Link></div></div>;

  const proposerIsCurrent = contract.outcomeProposedById === currentUser.id;
  const resolutionIsCurrent = contract.resolutionProposedById === currentUser.id;
  const proposedClaim = contract.outcomeProposedStatus === "fulfilled" ? "won" : "lost";
  const responseClaim = contract.outcomeProposedStatus === "fulfilled" ? "lost" : "won";
  const resolutionClaim = contract.resolutionProposedStatus === "fulfilled" ? "won" : "lost";
  const resolutionResponseClaim = contract.resolutionProposedStatus === "fulfilled" ? "lost" : "won";
  const captionIndex = [...contract.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 3;
  const resultCopy = contract.winner && contract.loser
    ? contractTease(contract.title, contract.stakes, contract.winner.name, contract.loser.name, captionIndex)
    : null;

  return (
    <article className="card detail-card">
      <Link href="/contracts" className="btn btn-quiet mobile-back" style={{ minHeight: 30, padding: "4px 0", marginBottom: 10 }}><ArrowLeft size={13} /> All contracts</Link>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span className="detail-id">CONTRACT #{contract.id.slice(-10).toUpperCase()}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className={`status ${contract.status}`}>{contract.status.replaceAll("_", " ")}</span>
          <button className="btn btn-danger" type="button" disabled={busy} onClick={() => void deleteCurrentContract()} aria-label="Delete contract"><Trash2 size={14} /> Delete</button>
        </div>
      </div>
      {contract.winner && contract.loser && (contract.status === "fulfilled" || contract.status === "not_fulfilled") && (
        <div className="result-summary" aria-label={`Winner ${contract.winner.name}; loser ${contract.loser.name}`}>
          <div className="result-person winner"><span className="result-person-title"><Check size={13} /> ON THE WINNING SIDE</span><strong className="result-person-name">{contract.winner.name}</strong><div className="result-note"><span className="result-note-label">THE GROUP CHAT HAS SPOKEN</span><p>{aiResultCopy?.winner ?? contract.winnerCommentary ?? resultCopy?.winner}</p></div></div>
          <div className="result-person loser"><span className="result-person-title"><X size={13} /> THE PLOT TWIST</span><strong className="result-person-name">{contract.loser.name}</strong><div className="result-note"><span className="result-note-label">A NOTE FOR THE COMEBACK TOUR</span><p>{aiResultCopy?.loser ?? contract.loserCommentary ?? resultCopy?.loser}</p></div></div>
        </div>
      )}
      {editing ? (
        <form className="contract-edit-grid" onSubmit={saveEdits}>
          <div className="field"><label htmlFor="edit-title">Title</label><input id="edit-title" className="control" maxLength={120} value={editFields.title} onChange={(e) => setEditFields({ ...editFields, title: e.target.value })} required /></div>
          <div className="field"><label htmlFor="edit-condition">Condition</label><textarea id="edit-condition" className="control" value={editFields.condition} onChange={(e) => setEditFields({ ...editFields, condition: e.target.value })} required /></div>
          <div className="term-grid" style={{ padding: 0, border: 0 }}><div className="field"><label htmlFor="edit-stakes">Stakes</label><input id="edit-stakes" className="control" value={editFields.stakes} onChange={(e) => setEditFields({ ...editFields, stakes: e.target.value })} required /></div><div className="field"><label htmlFor="edit-deadline">Deadline</label><input id="edit-deadline" className="control" type="date" value={editFields.deadline} onChange={(e) => setEditFields({ ...editFields, deadline: e.target.value })} /></div></div>
          <div className="field"><label htmlFor="edit-body">Agreement text (120 words max)</label><textarea id="edit-body" className="control" value={editFields.body} onChange={(e) => setEditFields({ ...editFields, body: e.target.value })} required /></div>
          <div style={{ display: "flex", gap: 8 }}><button className="btn btn-primary" type="submit" disabled={busy}>Save changes</button><button className="btn btn-secondary" type="button" onClick={() => setEditing(false)}>Cancel</button></div>
        </form>
      ) : (
        <>
          <h1 className="detail-title">{contract.title}</h1>
          <div className="detail-meta"><span>Created by {participantName(contract.createdBy?.role)}</span><span>{new Date(contract.createdAt).toLocaleDateString()}</span><span>{contract.deadline ? `Deadline ${new Date(contract.deadline).toLocaleDateString()}` : "No deadline"}</span></div>
          <p className="contract-document">{contract.body}</p>
          <div className="term-grid"><div><p className="term-label">Condition</p><p className="term-value">{contract.condition}</p></div><div><p className="term-label">Stakes</p><p className="term-value">{contract.stakes}</p></div></div>
          <div className="signature-block" aria-label="Participant signatures">
            {(["A", "B"] as const).map((role) => {
              const signature = signatures.find((item) => item.user.role === role);
              return <div className="signature-slot" key={role}><p className="signature-role">{PARTICIPANT_NAMES[role].toUpperCase()}</p><div className="signature-line" />{signature ? <><p className="signature-name">{signature.signatureText}</p><p className="signature-time">Signed {new Date(signature.signedAt).toLocaleString()}</p></> : <p className="awaiting">Awaiting signature</p>}</div>;
            })}
          </div>
          {contract.status === "pending" && (
            <div className="action-panel"><p className="action-copy">Both participants must sign independently. Signing records your name and timestamp.</p>
              {!mySignature ? <button className="btn btn-primary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/sign`, { signatureText: currentUser.name })}><PenLine size={14} /> {busy ? "Signing…" : `Sign as ${PARTICIPANT_NAMES[currentUser.role]}`}</button> : <span className="notice success">You have signed.</span>}
              {currentUser.role === "A" && <button className="btn btn-secondary" onClick={() => setEditing((value) => !value)}><Pencil size={13} /> Edit terms</button>}
            </div>
          )}
          {contract.status === "live" && !contract.outcomeProposedStatus && (
            <div className="action-panel"><p className="action-copy">You can record the result before the deadline. The agreement closes when the other person confirms.</p><button className="btn btn-primary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/outcome`, { status: "fulfilled" })}>I won</button><button className="btn btn-secondary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/outcome`, { status: "not_fulfilled" })}>I lost</button></div>
          )}
          {contract.status === "live" && contract.outcomeProposedStatus && (
            <div className="action-panel"><p className="action-copy"><strong>{participantName(contract.outcomeProposedBy?.role)}</strong> says they <strong>{proposedClaim}</strong>{contract.outcomeProposedAt ? ` · ${new Date(contract.outcomeProposedAt).toLocaleDateString()}` : ""}.</p>
              {proposerIsCurrent ? <span className="notice">Waiting for {PARTICIPANT_NAMES[otherRole]} to confirm or disagree.</span> : <><button className="btn btn-primary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/confirm`)}><Check size={14} /> I {responseClaim} · confirm {participantName(contract.outcomeProposedBy?.role)} {proposedClaim}</button><div className="field" style={{ flex: "1 1 100%" }}><label htmlFor="dispute-note">If you disagree, add a note</label><textarea id="dispute-note" className="control dispute-note" placeholder="Why do you disagree?" value={disputeNote} onChange={(e) => setDisputeNote(e.target.value)} /></div><button className="btn btn-danger" disabled={busy || !disputeNote.trim()} onClick={() => void mutate(`/api/contracts/${id}/dispute`, { note: disputeNote, position: contract.outcomeProposedStatus === "fulfilled" ? "not_fulfilled" : "fulfilled" })}><X size={14} /> I {responseClaim} · disagree</button></>}
            </div>
          )}
          {contract.status === "disputed" && (
            <div className="action-panel" style={{ display: "block" }}>
              <p className="action-copy"><strong>Disagreement recorded.</strong> {participantName(contract.outcomeProposedBy?.role)} says they {proposedClaim}; {participantName(contract.disputedBy?.role)} says they {responseClaim}.</p>
              {contract.disputeNote && <p className="notice" style={{ margin: "10px 0" }}><strong>{participantName(contract.disputedBy?.role)}’s note:</strong> {contract.disputeNote}</p>}
              {contract.resolutionProposedStatus ? <p className="notice" style={{ margin: "10px 0" }}>{participantName(contract.resolutionProposedBy?.role)} says they <strong>{resolutionClaim}</strong>.{resolutionIsCurrent ? " Waiting for the other person." : ""}</p> : <p className="action-copy" style={{ marginTop: 12 }}>Either person can propose a final result. The other can agree or make a counterproposal.</p>}
              {resolutionWaitingForMe && <button className="btn btn-primary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/resolve`, { action: "agree" })}><Check size={14} /> I {resolutionResponseClaim} · agree</button>}
              {!resolutionIsCurrent && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}><button className="btn btn-secondary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/resolve`, { action: "propose", outcome: "fulfilled" })}>I won</button><button className="btn btn-secondary" disabled={busy} onClick={() => void mutate(`/api/contracts/${id}/resolve`, { action: "propose", outcome: "not_fulfilled" })}>I lost</button></div>}
              {resolutionIsCurrent && <p className="action-copy" style={{ marginTop: 10 }}>The other participant can agree or make a counterproposal.</p>}
            </div>
          )}
          {error && <p className="form-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}
          <section className="history" aria-labelledby="history-heading"><h2 className="history-title" id="history-heading">History</h2><div className="history-list">{contract.events.map((event) => <div className="history-item" key={event.id}><span className="history-dot" /><p><strong>{participantName(event.actor.role)}</strong> · {eventLabel[event.type] ?? event.type.replaceAll("_", " ").toLowerCase()}{(event.type === "OUTCOME_PROPOSED" || event.type === "DISPUTE_RESOLUTION_PROPOSED") && typeof event.payloadJson.status === "string" ? `: ${claimLabel(event.payloadJson.status)}` : ""}<span className="history-time">{new Date(event.createdAt).toLocaleString()}</span></p></div>)}</div></section>
        </>
      )}
    </article>
  );
}
