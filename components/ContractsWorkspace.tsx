"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ContractDetailPanel } from "@/components/ContractDetailPanel";
import { useCurrentUser } from "@/components/AppShell";
import { PARTICIPANT_NAMES } from "@/lib/participants";

type Role = "A" | "B";
type Signature = { userId: string; signedAt: string; user: { role: Role } };
type Person = { name: string; role: Role } | null;
type ContractSummary = {
  id: string; title: string; body: string; condition: string; stakes: string; deadline: string | null;
  status: string; createdAt: string; updatedAt: string; signatures: Signature[]; winner: Person; loser: Person;
};
let contractsCache: ContractSummary[] | null = null;
type Filter = "all" | "live" | "pending" | "fulfilled" | "not_fulfilled" | "disputed";
const filters: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All" }, { key: "live", label: "Live" },
  { key: "fulfilled", label: "Fulfilled" },
];

export function ContractsWorkspace({ selectedId }: { selectedId?: string }) {
  const user = useCurrentUser();
  const [contracts, setContracts] = useState<ContractSummary[]>(() => contractsCache ?? []);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(() => contractsCache === null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/contracts", { cache: "no-store" });
      const data = await response.json() as { contracts?: ContractSummary[]; error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message || "Could not load contracts.");
      contractsCache = data.contracts ?? [];
      setContracts(contractsCache);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load contracts.");
    } finally {
      setLoading(false);
    }
  }, []);

  // The request is asynchronous; state updates happen after the response, not during render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const refreshContracts = (event: Event) => {
      const detail = (event as CustomEvent<{ contract?: ContractSummary; deletedId?: string }>).detail;
      if (detail?.deletedId) {
        setContracts((current) => {
          const next = current.filter((contract) => contract.id !== detail.deletedId);
          contractsCache = next;
          return next;
        });
        return;
      }
      const updated = detail?.contract;
      if (!updated) {
        void load();
        return;
      }
      setContracts((current) => {
        const next = current.map((contract) => contract.id === updated.id ? { ...contract, ...updated } : contract);
        contractsCache = next;
        return next;
      });
    };
    window.addEventListener("ledger:refresh", refreshContracts);
    return () => window.removeEventListener("ledger:refresh", refreshContracts);
  }, [load]);

  const visible = useMemo(() => filter === "all" ? contracts : contracts.filter((contract) => contract.status === filter), [contracts, filter]);
  return (
    <main className="page-wrap">
      <div className="page-heading">
        <div><p className="eyebrow">Shared record · Wrick and Dia</p><h1>Contracts</h1><p className="page-subtitle">{contracts.length} {contracts.length === 1 ? "agreement" : "agreements"} in BLUFFY</p></div>
        <Link className="btn btn-primary" href="/create"><Plus size={15} /> Create contract</Link>
      </div>
      {error && <p className="notice warning" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
      <div className={`contract-layout ${selectedId ? "selected" : ""}`}>
        <aside className="card contract-index" aria-label="Contract list">
          <div className="index-toolbar">
            <div className="filter-row" role="group" aria-label="Filter contracts">
              {filters.map((item) => <button key={item.key} className={`filter-pill ${filter === item.key ? "active" : ""}`} onClick={() => setFilter(item.key)} type="button" aria-pressed={filter === item.key}>{item.label}</button>)}
            </div>
          </div>
          <div className="contract-list">
            {loading ? <div className="loading"><span className="spinner" />Loading agreements…</div> : visible.length === 0 ? (
              contracts.length === 0 ? <div className="empty-state"><div><p className="eyebrow">The first page is blank</p><h2>No contracts yet.</h2><p>Make the first one together.</p><Link href="/create" className="btn btn-primary">Create contract</Link></div></div> :
              <div className="empty-state" style={{ minHeight: 190 }}><div><h2>Nothing in this view.</h2><p>Try another status filter.</p></div></div>
            ) : visible.map((contract) => (
              <Link key={contract.id} className={`contract-card ${selectedId === contract.id ? "selected" : ""}`} href={`/contracts/${contract.id}`} aria-current={selectedId === contract.id ? "page" : undefined}>
                <div className="contract-card-top"><div><h3>{contract.title}</h3><p className="contract-summary">{contract.condition}</p></div><span className={`status ${contract.status}`}>{contract.status.replaceAll("_", " ")}</span></div>
                <div className="contract-meta"><span>{contract.deadline ? `Due ${new Date(contract.deadline).toLocaleDateString()}` : "No deadline"}</span><span className="signature-mini" aria-label={`${contract.signatures.length} of 2 signatures`}><span className={contract.signatures.some((s) => s.user.role === "A") ? "signed" : ""}>{PARTICIPANT_NAMES.A}</span><span className={contract.signatures.some((s) => s.user.role === "B") ? "signed" : ""}>{PARTICIPANT_NAMES.B}</span></span></div>
                {contract.winner && contract.loser && <div className="contract-result-mini"><span>{contract.winner.name} won</span><span>{contract.loser.name} lost</span></div>}
                <div className="contract-meta" style={{ marginTop: 5 }}><span>{new Date(contract.createdAt).toLocaleDateString()}</span><span>#{contract.id.slice(-7).toUpperCase()}</span></div>
              </Link>
            ))}
          </div>
        </aside>
        <section aria-label="Contract detail">
          {selectedId ? <ContractDetailPanel key={selectedId} id={selectedId} /> : <div className="card detail-empty"><div><p className="eyebrow">The shared record</p><h2>Select an agreement</h2><p>Contract terms, signatures, actions, and history appear here.</p><p className="footer-note">Signed in as {PARTICIPANT_NAMES[user.role]}</p></div></div>}
        </section>
      </div>
    </main>
  );
}
