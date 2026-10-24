import { AlertCircle, Check, Clock, Copy, ExternalLink, Globe, Loader2, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useState, useEffect } from "react";
import type { CustomDomain } from "../../../types/customDomain";
import type { ICustomDomainService } from "../../../services/contracts";
import { activeCustomDomainService, usesMockServices } from "../../../services/serviceFactory";
import { Button } from "../../../components/ui/Button";

export interface CustomDomainCardProps {
  projectId: string;
  landingPageId?: string;
  customDomain?: CustomDomain;
  customDomains?: CustomDomain[];
  onDomainUpdated?: (domain: CustomDomain | null) => void;
  onNotice?: (msg: string) => void;
  service?: ICustomDomainService;
  allowSimulation?: boolean;
}

// eslint-disable-next-line react-refresh/only-export-components
export function normalizeDomainInput(raw: string): string {
  if (!raw) return "";
  let clean = raw.trim().toLowerCase();
  clean = clean.replace(/^[a-z]+:\/\//i, "");
  if (clean.includes("/")) clean = clean.split("/")[0];
  if (clean.includes(":")) clean = clean.split(":")[0];
  return clean.trim();
}

export function CustomDomainCard({
  projectId,
  landingPageId,
  customDomain: initialDomain,
  customDomains: initialDomainList,
  onDomainUpdated,
  onNotice,
  service = activeCustomDomainService,
  allowSimulation = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ENABLE_DEMO_MODE === "true" || usesMockServices,
}: CustomDomainCardProps) {
  const [domainInput, setDomainInput] = useState("");
  const [currentDomain, setCurrentDomain] = useState<CustomDomain | null>(() => {
    if (initialDomain) return initialDomain;
    if (initialDomainList && initialDomainList.length > 0) return initialDomainList[0];
    return null;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  // Sync state if initialDomain updates
  useEffect(() => {
    if (initialDomain) {
      setCurrentDomain(initialDomain);
    } else if (initialDomainList && initialDomainList.length > 0) {
      setCurrentDomain(initialDomainList[0]);
    }
  }, [initialDomain, initialDomainList]);

  function copyToClipboard(text: string, field: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
      onNotice?.(`Copied ${field} to clipboard.`);
    }
  }

  async function handleAddDomain(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeDomainInput(domainInput);
    if (!normalized) {
      setInputError("Please enter a valid custom domain name.");
      return;
    }
    if (!normalized.includes(".") || normalized.endsWith(".")) {
      setInputError("Domain must be a valid FQDN (e.g. validate.mybrand.com).");
      return;
    }

    setIsSubmitting(true);
    setInputError(null);
    try {
      const created = await service.addDomain(projectId, {
        domain: normalized,
        landingPageId,
      });
      setCurrentDomain(created);
      setDomainInput("");
      onDomainUpdated?.(created);
      onNotice?.(`Domain '${created.domain}' connected. Complete DNS setup to verify.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to connect custom domain.";
      setInputError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyDomain() {
    if (!currentDomain) return;
    setIsVerifying(true);
    try {
      const res = await service.verifyDomain(projectId, currentDomain.id);
      const updated: CustomDomain = {
        ...currentDomain,
        verificationStatus: res.verificationStatus,
        verifiedAt: res.verifiedAt,
        errorMessage: res.errorMessage,
        simulated: res.simulated,
      };
      setCurrentDomain(updated);
      onDomainUpdated?.(updated);
      if (res.verificationStatus === "verified") {
        onNotice?.(`Domain '${currentDomain.domain}' verified successfully!`);
      } else if (res.verificationStatus === "pending_activation") {
        onNotice?.(res.message || "DNS ownership confirmed. HTTPS activation is pending.");
      } else {
        onNotice?.(res.errorMessage || res.message || "DNS verification not yet detected. Check your CNAME record.");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "DNS verification check failed.";
      onNotice?.(message);
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleSimulateVerify() {
    if (!allowSimulation || !currentDomain) return;
    setIsVerifying(true);
    try {
      const res = await service.simulateVerifyDomain(projectId, currentDomain.id);
      if (res.verificationStatus !== "simulated" || !res.simulated) {
        throw new Error("The server did not confirm a simulated verification.");
      }
      const updated: CustomDomain = {
        ...currentDomain,
        verificationStatus: res.verificationStatus,
        verifiedAt: res.verifiedAt,
        errorMessage: res.errorMessage,
        simulated: res.simulated,
      };
      setCurrentDomain(updated);
      onDomainUpdated?.(updated);
      onNotice?.(`Domain '${currentDomain.domain}' marked as simulated for development. DNS ownership has not been verified.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Simulate-verify failed.";
      onNotice?.(message);
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleDeleteDomain() {
    if (!currentDomain) return;
    if (!window.confirm(`Are you sure you want to disconnect ${currentDomain.domain}?`)) {
      return;
    }
    try {
      await service.deleteDomain(projectId, currentDomain.id);
      onNotice?.(`Domain '${currentDomain.domain}' disconnected.`);
      setCurrentDomain(null);
      onDomainUpdated?.(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to disconnect domain.";
      onNotice?.(message);
    }
  }

  const isVerified = currentDomain?.verificationStatus === "verified" || currentDomain?.verificationStatus === "simulated";
  const isFailed = currentDomain?.verificationStatus === "failed";
  const isSimulated = currentDomain?.simulated || currentDomain?.verificationStatus === "simulated";
  const isPendingActivation = currentDomain?.verificationStatus === "pending_activation";
  const isProvisioning = currentDomain?.verificationStatus === "provisioning";
  const busy = isSubmitting || isVerifying;
  const canRemove = !busy;

  // Subdomain calculation for DNS instructions table
  const subdomain = currentDomain?.domain
    ? (currentDomain.domain.split(".").length > 2 ? currentDomain.domain.split(".")[0] : currentDomain.domain)
    : "validate";

  return (
    <div
      className="apple-glass-card custom-domain-card"
      style={{
        marginTop: "16px",
        marginBottom: "16px",
        padding: "20px 24px",
        borderRadius: "14px",
        background: "rgba(255, 255, 255, 0.85)",
        border: "1px solid var(--line)",
        boxShadow: "0 2px 10px rgba(0, 0, 0, 0.03)",
      }}
      data-testid="custom-domain-card"
    >
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              background: isVerified ? "rgba(48, 209, 88, 0.12)" : "rgba(0, 113, 227, 0.08)",
              color: isVerified ? "var(--good)" : "var(--accent)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Globe size={20} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 700 }}>
              Custom CNAME Domain
            </h3>
            <p style={{ margin: 0, fontSize: "12px", color: "var(--muted)" }}>
              Attach a custom hostname to validate hypotheses with real branded traffic.
            </p>
          </div>
        </div>

        {currentDomain && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {isVerified ? (
              <span
                data-testid="domain-status-badge"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: isSimulated ? "rgba(94, 92, 230, 0.1)" : "rgba(48, 209, 88, 0.12)",
                  color: isSimulated ? "#5e5ce6" : "#248a3d",
                }}
              >
                {isSimulated ? <Sparkles size={13} /> : <Check size={13} />}
                {isSimulated ? "Dev Simulated" : "Verified Live"}
              </span>
            ) : isFailed ? (
              <span
                data-testid="domain-status-badge"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: "rgba(255, 69, 58, 0.1)",
                  color: "#d70015",
                }}
              >
                <AlertCircle size={13} />
                Verification Failed
              </span>
            ) : (
              <span
                data-testid="domain-status-badge"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  fontSize: "12px",
                  fontWeight: 600,
                  background: "rgba(255, 159, 10, 0.12)",
                  color: "#b25000",
                }}
              >
                <Clock size={13} />
                {isProvisioning ? "Activating HTTPS" : isPendingActivation ? "Pending HTTPS" : "Pending DNS"}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Body: Not Connected */}
      {!currentDomain ? (
        <form onSubmit={handleAddDomain} style={{ marginTop: "12px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 260px" }}>
              <input
                type="text"
                placeholder="e.g. validate.mybrand.com"
                value={domainInput}
                onChange={(e) => {
                  setDomainInput(e.target.value);
                  setInputError(null);
                }}
                disabled={isSubmitting}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  fontSize: "13px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "#ffffff",
                  outline: "none",
                }}
                data-testid="custom-domain-input"
              />
              {inputError && (
                <p style={{ margin: "6px 0 0 0", fontSize: "12px", color: "#d70015" }}>
                  {inputError}
                </p>
              )}
            </div>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || !domainInput.trim()}
              icon={isSubmitting ? <Loader2 className="spin" size={14} /> : undefined}
              data-testid="connect-domain-button"
            >
              {isSubmitting ? "Connecting…" : "Connect Domain"}
            </Button>
          </div>
          <p style={{ margin: "8px 0 0 0", fontSize: "11px", color: "var(--muted)" }}>
            Tip: Use a subdomain like <code>validate.yourbrand.com</code> or <code>try.yourbrand.com</code> for instant CNAME resolution.
          </p>
        </form>
      ) : (
        /* Body: Connected */
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Domain display banner */}
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              background: "var(--surface-subtle)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <strong style={{ fontSize: "14px" }} data-testid="connected-domain-name">
                {currentDomain.domain}
              </strong>
              {currentDomain.verificationStatus === "verified" && !isSimulated && (
                <a
                  href={`https://${currentDomain.domain}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "12px",
                    color: "var(--accent)",
                    textDecoration: "none",
                  }}
                >
                  <ExternalLink size={12} />
                  Visit
                </a>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              disabled={!canRemove}
              icon={<Trash2 size={13} color="#d70015" />}
              style={{ fontSize: "12px", padding: "4px 8px", color: "#d70015" }}
              onClick={handleDeleteDomain}
              data-testid="remove-domain-button"
            >
              Disconnect
            </Button>
          </div>

          {/* Verification Error Warning if failed */}
          {isFailed && currentDomain.errorMessage && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "8px",
                background: "rgba(255, 69, 58, 0.08)",
                border: "1px solid rgba(255, 69, 58, 0.2)",
                fontSize: "12px",
                color: "#d70015",
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
              }}
              data-testid="domain-error-message"
            >
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: "1px" }} />
              <div>
                <strong>DNS Verification Issue: </strong>
                {currentDomain.errorMessage}
              </div>
            </div>
          )}

          {(isPendingActivation || isProvisioning) && (
            <div
              data-testid="domain-activation-message"
              style={{
                padding: "10px 14px",
                borderRadius: "8px",
                background: "rgba(255, 159, 10, 0.08)",
                border: "1px solid rgba(255, 159, 10, 0.2)",
                fontSize: "12px",
                color: "#7a4a00",
              }}
            >
              {isProvisioning
                ? "HTTPS certificate and routing activation are in progress. This domain cannot be disconnected until activation finishes."
                : currentDomain.errorMessage || "DNS ownership confirmed. HTTPS certificate and routing activation are still pending."}
            </div>
          )}

          {/* DNS Instructions Panel */}
          <div
            style={{
              padding: "14px",
              borderRadius: "10px",
              border: "1px solid var(--line)",
              background: "#ffffff",
            }}
          >
            <h4 style={{ margin: "0 0 10px 0", fontSize: "13px", fontWeight: 600 }}>
              DNS Setup Instructions
            </h4>
            <p style={{ margin: "0 0 10px 0", fontSize: "12px", color: "var(--muted)" }}>
              Add the following CNAME record in your domain registrar’s DNS management console (Cloudflare, Namecheap, GoDaddy, Route53, etc.):
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "80px 1fr 1fr auto",
                gap: "8px",
                alignItems: "center",
                padding: "8px 10px",
                background: "var(--surface-subtle)",
                borderRadius: "6px",
                fontSize: "12px",
                marginBottom: "8px",
              }}
            >
              <div>
                <span style={{ fontSize: "10px", color: "var(--muted)", display: "block" }}>TYPE</span>
                <code style={{ fontWeight: 700 }}>CNAME</code>
              </div>
              <div>
                <span style={{ fontSize: "10px", color: "var(--muted)", display: "block" }}>HOST / NAME</span>
                <code>{subdomain}</code>
              </div>
              <div>
                <span style={{ fontSize: "10px", color: "var(--muted)", display: "block" }}>VALUE / TARGET</span>
                <code>{currentDomain.cnameTarget || "domains.anlyzr.dev"}</code>
              </div>
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  icon={copiedField === "cname" ? <Check size={12} color="var(--good)" /> : <Copy size={12} />}
                  style={{ fontSize: "11px", padding: "4px 8px" }}
                  onClick={() => copyToClipboard(currentDomain.cnameTarget || "domains.anlyzr.dev", "cname")}
                >
                  {copiedField === "cname" ? "Copied" : "Copy Target"}
                </Button>
              </div>
            </div>

            {/* TXT Challenge Record fallback */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "80px 1fr 1fr auto",
                gap: "8px",
                alignItems: "center",
                padding: "8px 10px",
                background: "var(--surface-subtle)",
                borderRadius: "6px",
                fontSize: "12px",
              }}
            >
              <div>
                <span style={{ fontSize: "10px", color: "var(--muted)", display: "block" }}>FALLBACK</span>
                <code style={{ fontWeight: 700 }}>TXT</code>
              </div>
              <div>
                <span style={{ fontSize: "10px", color: "var(--muted)", display: "block" }}>HOST</span>
                <code>_anlyzr-challenge.{subdomain}</code>
              </div>
              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                <span style={{ fontSize: "10px", color: "var(--muted)", display: "block" }}>TOKEN</span>
                <code>{currentDomain.verificationToken}</code>
              </div>
              <div>
                <Button
                  type="button"
                  variant="secondary"
                  icon={copiedField === "token" ? <Check size={12} color="var(--good)" /> : <Copy size={12} />}
                  style={{ fontSize: "11px", padding: "4px 8px" }}
                  onClick={() => copyToClipboard(currentDomain.verificationToken, "token")}
                >
                  {copiedField === "token" ? "Copied" : "Copy Token"}
                </Button>
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <Button
              type="button"
              variant="primary"
              disabled={isVerifying}
              icon={isVerifying ? <Loader2 className="spin" size={13} /> : <RefreshCw size={13} />}
              onClick={handleVerifyDomain}
              data-testid="verify-dns-button"
            >
              {isVerifying ? "Querying DNS…" : "Verify DNS"}
            </Button>

            {allowSimulation && (
              <Button
                type="button"
                variant="secondary"
                disabled={isVerifying}
                icon={<Sparkles size={13} color="#5e5ce6" />}
                onClick={handleSimulateVerify}
                style={{ color: "#5e5ce6" }}
                data-testid="simulate-verify-button"
              >
                Simulate Verify (Dev Mode)
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
