"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { PARTICIPANT_NAMES, participantName } from "@/lib/participants";

type Role = "A" | "B";
type CurrentUser = { id: string; name: string; role: Role };
type Props = { children: (user: CurrentUser) => ReactNode };

async function readUser(): Promise<CurrentUser | null> {
  const response = await fetch("/api/me", { cache: "no-store" });
  if (!response.ok) return null;
  const data = await response.json() as { user: CurrentUser };
  return data.user;
}

export function AuthGate({ children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [mode, setMode] = useState<"loading" | "login" | "setup" | "claim" | "error">("loading");
  const [nextRole, setNextRole] = useState<Role | null>(null);
  const [selectedRole, setSelectedRole] = useState<Role>("A");
  const [passcode, setPasscode] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function refreshIdentity() {
    const current = await readUser();
    if (current) {
      setUser(current);
      setMode("login");
      return;
    }
    const response = await fetch("/api/setup/status", { cache: "no-store" });
    if (!response.ok) throw new Error("BLUFFY is not ready yet. Please try again shortly.");
    const status = await response.json() as { setupComplete: boolean; nextRole: Role | null };
    setNextRole(status.nextRole);
    setSelectedRole(status.nextRole ?? "A");
    setMode(status.setupComplete ? "login" : "setup");
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const current = await readUser();
        if (!alive) return;
        if (current) {
          setUser(current);
          setMode("login");
        } else {
          const response = await fetch("/api/setup/status", { cache: "no-store" });
          if (!response.ok) throw new Error("BLUFFY is not ready yet. Please try again shortly.");
          const status = await response.json() as { setupComplete: boolean; nextRole: Role | null };
          if (!alive) return;
          setNextRole(status.nextRole);
          setSelectedRole(status.nextRole ?? "A");
          setMode(status.setupComplete ? "login" : "setup");
        }
      } catch (cause) {
        if (!alive) return;
        setError(cause instanceof Error ? cause.message : "Could not reach BLUFFY.");
        setMode("error");
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (user && pathname === "/") router.replace("/dashboard");
  }, [user, pathname, router]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (mode === "claim") {
        const response = await fetch("/api/auth/enroll-passcode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: selectedRole, setupCode, passcode, confirmPasscode }),
        });
        const data = await response.json() as { error?: { message?: string } };
        if (!response.ok) throw new Error(data.error?.message || "Could not set your passcode.");
        setPasscode("");
        setSetupCode("");
        setConfirmPasscode("");
        setMode("login");
        setNote(`Your passcode is set. Sign in as ${PARTICIPANT_NAMES[selectedRole]}.`);
      } else if (mode === "setup") {
        if (!nextRole) throw new Error("Both accounts are already set up.");
        const response = await fetch("/api/setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: nextRole, passcode }),
        });
        const data = await response.json() as { error?: { message?: string } };
        if (!response.ok) throw new Error(data.error?.message || "Account setup failed.");
        setPasscode("");
        await refreshIdentity();
        setNote(nextRole === "A" ? `${PARTICIPANT_NAMES.A} is ready. ${PARTICIPANT_NAMES.B} can now set their own passcode.` : "Both accounts are ready. Sign in to open BLUFFY.");
      } else {
        const email = selectedRole === "A" ? "user-a@ledger.local" : "user-b@ledger.local";
        const result = await authClient.signIn.email({ email, password: passcode });
        if (result.error) throw new Error(result.error.message || "That passcode did not match.");
        setPasscode("");
        const current = await readUser();
        if (!current) throw new Error("The session could not be confirmed. Please try signing in again.");
        setUser(current);
        router.replace(pathname === "/" ? "/dashboard" : pathname);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (user) return <>{children(user)}</>;
  if (mode === "loading") return <div className="login-wrap"><div className="loading"><span className="spinner" />Opening BLUFFY…</div></div>;
  if (mode === "error") return <div className="login-wrap"><section className="card login-card"><Link href="/" className="wordmark login-wordmark" aria-label="BLUFFY home"><Image className="wordmark-image" src="/bluffy-wordmark-v2.png" width={147} height={99} alt="" /></Link><p className="notice warning" style={{ marginTop: 22 }}>{error}</p><button className="btn btn-secondary" style={{ marginTop: 14 }} onClick={() => { setMode("loading"); setError(""); void refreshIdentity().catch((cause) => { setError(cause instanceof Error ? cause.message : "Could not reconnect."); setMode("error"); }); }}>Try again</button></section></div>;

  const setup = mode === "setup";
  const claiming = mode === "claim";
  const submitDisabled = busy || (claiming
    ? setupCode.trim().length < 20 || passcode.length < 8 || confirmPasscode.length < 8
    : passcode.length < 8);
  return (
    <main className="login-wrap">
      <section className="card login-card" aria-labelledby="auth-title">
        <Link href="/" className="wordmark login-wordmark" aria-label="BLUFFY home"><Image className="wordmark-image" src="/bluffy-wordmark-v2.png" width={147} height={99} alt="" /></Link>
        <p className="eyebrow" style={{ marginTop: 30 }}>{setup || claiming ? "Private account setup" : "Private agreements for two"}</p>
        <h1 id="auth-title" className="login-heading">{setup ? `Set up ${participantName(nextRole)}` : claiming ? "Set your passcode" : "Sign in"}</h1>
        <p className="login-copy">{setup ? `${participantName(nextRole)} creates a personal passcode. The other participant sets their own when they are ready.` : claiming ? "Enter your private one-time setup code, then choose a passcode only you know." : "Choose your account and enter your passcode to continue."}</p>
        {!setup && (
          <div className="role-switch" role="group" aria-label="Choose account" style={{ marginBottom: 18 }}>
            {(["A", "B"] as const).map((role) => <button key={role} className={`role-option ${selectedRole === role ? "active" : ""}`} type="button" onClick={() => setSelectedRole(role)} aria-pressed={selectedRole === role}>{PARTICIPANT_NAMES[role]}</button>)}
          </div>
        )}
        <form className="form-grid" onSubmit={submit}>
          {claiming && <div className="field"><label htmlFor="setup-code">One-time setup code</label><input id="setup-code" className="control" type="text" autoComplete="one-time-code" value={setupCode} onChange={(event) => setSetupCode(event.target.value)} minLength={20} maxLength={40} required autoFocus /></div>}
          <div className="field">
            <label htmlFor="passcode">{claiming ? "New passcode" : "Passcode"}</label>
            <input id="passcode" className="control" type="password" autoComplete={setup || claiming ? "new-password" : "current-password"} value={passcode} onChange={(event) => setPasscode(event.target.value)} minLength={8} maxLength={72} required autoFocus={!claiming} />
            {(setup || claiming) && <span className="field-hint">At least 8 characters. Choose one only you know.</span>}
          </div>
          {claiming && <div className="field"><label htmlFor="confirm-passcode">Confirm new passcode</label><input id="confirm-passcode" className="control" type="password" autoComplete="new-password" value={confirmPasscode} onChange={(event) => setConfirmPasscode(event.target.value)} minLength={8} maxLength={72} required /></div>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {note && <p className="notice success" role="status">{note}</p>}
          <button className="btn btn-primary" disabled={submitDisabled} type="submit">
            {busy ? <><span className="spinner" style={{ borderColor: "#777", borderTopColor: "#fff" }} />Please wait</> : claiming ? <><KeyRound size={15} /> Set my passcode</> : setup ? <><KeyRound size={15} /> Establish passcode</> : <><LockKeyhole size={15} /> Sign in as {PARTICIPANT_NAMES[selectedRole]}</>}
          </button>
          {mode === "login" && <button className="btn btn-quiet passcode-setup-link" type="button" onClick={() => { setMode("claim"); setError(""); setNote(""); setPasscode(""); }}>First time? Set your personal passcode</button>}
          {claiming && <button className="btn btn-quiet passcode-setup-link" type="button" onClick={() => { setMode("login"); setError(""); setSetupCode(""); setPasscode(""); setConfirmPasscode(""); }}>Back to sign in</button>}
        </form>
        <p className="login-footer"><ShieldCheck size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} /> Only Wrick and Dia can access BLUFFY.</p>
      </section>
    </main>
  );
}
