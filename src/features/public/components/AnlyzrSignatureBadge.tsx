import React, { useState } from "react";
import { Sparkles, Info, ShieldCheck, CheckCircle2 } from "lucide-react";
import { Modal } from "../../../components/ui/Modal";

interface AnlyzrSignatureBadgeProps {
  projectName?: string;
  stageName?: string;
}

export function AnlyzrSignatureBadge({
  projectName,
  stageName = "Demand Validation",
}: AnlyzrSignatureBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsOpen(true);
          }
        }}
        className="anlyzr-signature-pill"
        title="Hosted with Anlyzr - view validation provenance"
        aria-label="Anlyzr validation provenance information"
      >
        <div className="anlyzr-signature-dot" />
        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
          <Sparkles size={13} color="#0071e3" />
          <span>Validation page by Anlyzr</span>
        </span>
        <span
          style={{
            fontSize: "11px",
            color: "#6e6e73",
            background: "rgba(0,0,0,0.05)",
            padding: "2px 8px",
            borderRadius: "980px",
          }}
        >
          {stageName}
        </span>
        <Info size={13} color="#86868b" style={{ opacity: 0.8 }} />
      </div>

      {isOpen && (
        <Modal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          maxWidth="460px"
          hideHeader
          ariaLabel="Anlyzr Concept Provenance details"
        >
          <div style={{ textAlign: "left", padding: "12px 6px" }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "44px",
                height: "44px",
                borderRadius: "12px",
                background: "rgba(0, 113, 227, 0.1)",
                color: "#0071e3",
                marginBottom: "16px",
              }}
            >
              <ShieldCheck size={24} />
            </div>

            <h2 style={{ fontSize: "19px", fontWeight: 700, margin: "0 0 8px 0", color: "#1d1d1f" }}>
              Anlyzr Validation Provenance
            </h2>

            <p style={{ fontSize: "14px", color: "#6e6e73", lineHeight: 1.55, margin: "0 0 16px 0" }}>
              {projectName ? (
                <>
                  <strong>{projectName}</strong> is collecting an explicit market signal using the{" "}
                  <strong>Anlyzr Validation OS</strong>.
                </>
              ) : (
                <>This concept is collecting an explicit market signal using the <strong>Anlyzr Validation OS</strong>.</>
              )}
            </p>

            <div
              style={{
                background: "#f5f5f7",
                borderRadius: "12px",
                padding: "14px 16px",
                marginBottom: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                fontSize: "13px",
                color: "#333336",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <CheckCircle2 size={15} color="#34c759" style={{ flexShrink: 0, marginTop: "2px" }} />
                <span>
                  <strong>Evidence Over Instinct:</strong> Responses are recorded as demand signals and remain separate from assumptions.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <CheckCircle2 size={15} color="#34c759" style={{ flexShrink: 0, marginTop: "2px" }} />
                <span>
                  <strong>Transparent Intent:</strong> This page describes the commitment it is asking visitors to make.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
                <CheckCircle2 size={15} color="#34c759" style={{ flexShrink: 0, marginTop: "2px" }} />
                <span>
                  <strong>Purpose-limited contact:</strong> Submitted details are intended only for follow-up on this request.
                </span>
              </div>
            </div>

            <button
              type="button"
              className="apple-btn-primary"
              onClick={() => setIsOpen(false)}
              style={{ width: "100%", minHeight: "40px", fontSize: "14px" }}
            >
              Got it
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
