"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ChevronDown, KeyRound, LogOut, Moon, Sun, X } from "lucide-react";
import { AuthGate } from "@/components/AuthGate";
import { authClient } from "@/lib/auth-client";
import { PARTICIPANT_NAMES } from "@/lib/participants";

type Role = "A" | "B";
type AppIdentity = { id: string; name: string; role: Role };
const UserContext = createContext<AppIdentity | null>(null);

export function useCurrentUser() {
  const user = useContext(UserContext);
  if (!user) throw new Error("The current user is available inside the authenticated app shell.");
  return user;
}

type Props = { children: ReactNode };

export function AppShell({ children }: Props) {
  return <AuthGate>{(user) => <Shell user={user}>{children}</Shell>}</AuthGate>;
}

function Shell({ user, children }: { user: AppIdentity; children: ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [changePasscodeOpen, setChangePasscodeOpen] = useState(false);
  const [currentPasscode, setCurrentPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [passcodeBusy, setPasscodeBusy] = useState(false);
  const [passcodeError, setPasscodeError] = useState("");
  const [passcodeSuccess, setPasscodeSuccess] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem("bluffy:theme");
    const nextTheme = saved === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = nextTheme;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(nextTheme);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) setAccountMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setAccountMenuOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("bluffy:theme", nextTheme);
    setTheme(nextTheme);
  }

  async function logOut() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || "Could not log out.");
      window.location.replace("/");
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "Could not log out. Please try again.");
      setLoggingOut(false);
    }
  }

  async function changePasscode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passcodeBusy) return;
    if (newPasscode !== confirmPasscode) {
      setPasscodeError("The new passcodes do not match.");
      return;
    }
    setPasscodeBusy(true);
    setPasscodeError("");
    setPasscodeSuccess(false);
    try {
      const result = await authClient.changePassword({ currentPassword: currentPasscode, newPassword: newPasscode, revokeOtherSessions: true });
      if (result.error) throw new Error(result.error.message || "Could not change your passcode.");
      setCurrentPasscode("");
      setNewPasscode("");
      setConfirmPasscode("");
      setPasscodeSuccess(true);
    } catch (cause) {
      setPasscodeError(cause instanceof Error ? cause.message : "Could not change your passcode. Please try again.");
    } finally {
      setPasscodeBusy(false);
    }
  }

  function openPasscodeDialog() {
    setAccountMenuOpen(false);
    setPasscodeError("");
    setPasscodeSuccess(false);
    setChangePasscodeOpen(true);
  }

  function navIsActive(path: string) {
    return pathname.startsWith(path);
  }

  return (
    <UserContext.Provider value={user}>
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="wordmark" href="/dashboard" aria-label="BLUFFY dashboard"><Image className="wordmark-image" src="/bluffy-wordmark-v2.png" width={147} height={99} alt="" /></Link>
          <div className="topbar-right">
            <nav className="primary-nav" aria-label="Primary navigation">
              <Link className={`nav-link ${navIsActive("/dashboard") ? "active" : ""}`} href="/dashboard" aria-current={navIsActive("/dashboard") ? "page" : undefined}>Dashboard</Link>
              <Link className={`nav-link ${navIsActive("/contracts") ? "active" : ""}`} href="/contracts" aria-current={navIsActive("/contracts") ? "page" : undefined}>Contracts</Link>
              <Link className={`nav-link ${navIsActive("/create") ? "active" : ""}`} href="/create" aria-current={navIsActive("/create") ? "page" : undefined}>Create</Link>
            </nav>
            <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} aria-pressed={theme === "dark"} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <div className="account-menu" ref={accountMenuRef}>
              <button className="user-menu account-menu-trigger" type="button" onClick={() => setAccountMenuOpen((open) => !open)} aria-expanded={accountMenuOpen} aria-haspopup="menu">
                <span className="user-avatar" aria-hidden="true">{user.name.slice(0, 1)}</span>
                <span className="user-name">{PARTICIPANT_NAMES[user.role]}</span>
                <ChevronDown size={13} className={accountMenuOpen ? "account-menu-chevron open" : "account-menu-chevron"} />
              </button>
              {accountMenuOpen && <div className="account-dropdown" role="menu">
                <button type="button" role="menuitem" onClick={openPasscodeDialog}><KeyRound size={14} /> Change passcode</button>
                <button type="button" role="menuitem" onClick={() => void logOut()} disabled={loggingOut}><LogOut size={14} /> {loggingOut ? "Logging out…" : "Log out"}</button>
                {logoutError && <p className="account-menu-error" role="alert">{logoutError}</p>}
              </div>}
            </div>
          </div>
        </div>
      </header>
      {children}
      {changePasscodeOpen && <div className="password-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setChangePasscodeOpen(false); }}>
        <section className="card password-dialog" role="dialog" aria-modal="true" aria-labelledby="change-passcode-title">
          <div className="password-dialog-heading"><div><p className="eyebrow">Account security</p><h2 id="change-passcode-title">Change passcode</h2></div><button className="icon-btn password-dialog-close" type="button" onClick={() => setChangePasscodeOpen(false)} aria-label="Close"><X size={16} /></button></div>
          {passcodeSuccess ? <><p className="notice success" role="status">Your passcode was changed. Other sessions for this account were signed out.</p><button className="btn btn-primary" type="button" onClick={() => setChangePasscodeOpen(false)}>Done</button></> : <form className="form-grid" onSubmit={(event) => void changePasscode(event)}>
            <p className="login-copy">Enter your current passcode, then choose a new one. It takes effect right away.</p>
            <div className="field"><label htmlFor="current-passcode">Current passcode</label><input id="current-passcode" className="control" type="password" autoComplete="current-password" value={currentPasscode} onChange={(event) => setCurrentPasscode(event.target.value)} minLength={8} maxLength={72} required autoFocus /></div>
            <div className="field"><label htmlFor="new-passcode">New passcode</label><input id="new-passcode" className="control" type="password" autoComplete="new-password" value={newPasscode} onChange={(event) => setNewPasscode(event.target.value)} minLength={8} maxLength={72} required /></div>
            <div className="field"><label htmlFor="confirm-new-passcode">Confirm new passcode</label><input id="confirm-new-passcode" className="control" type="password" autoComplete="new-password" value={confirmPasscode} onChange={(event) => setConfirmPasscode(event.target.value)} minLength={8} maxLength={72} required /></div>
            {passcodeError && <p className="form-error" role="alert">{passcodeError}</p>}
            <div className="password-dialog-actions"><button className="btn btn-secondary" type="button" onClick={() => setChangePasscodeOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit" disabled={passcodeBusy || currentPasscode.length < 8 || newPasscode.length < 8 || confirmPasscode.length < 8}>{passcodeBusy ? "Saving…" : "Save passcode"}</button></div>
          </form>}
        </section>
      </div>}
    </div>
    </UserContext.Provider>
  );
}
