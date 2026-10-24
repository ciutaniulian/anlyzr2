import { useState } from "react";
import type { ITeamService } from "../../services/teamContracts";
import { httpTeamService } from "../../services/http/httpTeamService";
import { usesMockServices } from "../../services/serviceFactory";

interface TeamInviteViewProps {
  token: string | null;
  service?: ITeamService | null;
  onAccepted: () => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onDecline?: () => void;
}

export function TeamInviteView({ token, service = usesMockServices ? null : httpTeamService, onAccepted, onSwitchAccount, onDecline }: TeamInviteViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    if (!token || !service) return;
    setBusy(true);
    setError(null);
    try {
      await service.acceptInvitation(token);
      await onAccepted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not accept this invitation. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!token || !service) return;
    setBusy(true);
    setError(null);
    try {
      await service.declineInvitation(token);
      onDecline?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not decline this invitation. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--bg)" }}>
      <section className="panel" style={{ width: "100%", maxWidth: 500, padding: 28 }} aria-label="Team invitation">
        <h1>Join a Team workspace</h1>
        <p>The invitation must match the email address of your signed-in account. Accepting it adds shared projects to your Projects list.</p>
        {!service && <p role="alert">Team invitations require a connected production account.</p>}
        {!token && <p role="alert">This invitation link has no token. Ask the workspace owner for a new invitation.</p>}
        {error && <p role="alert" style={{ color: "var(--bad)" }}>{error}</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button type="button" className="primary-action" disabled={!token || !service || busy} onClick={() => void accept()}>
            {busy ? "Accepting…" : "Accept invitation"}
          </button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void onSwitchAccount()}>
            Sign in with invited account
          </button>
          {onDecline && <button type="button" className="btn-secondary" disabled={!token || !service || busy} onClick={() => void decline()}>Decline invitation</button>}
        </div>
      </section>
    </main>
  );
}
