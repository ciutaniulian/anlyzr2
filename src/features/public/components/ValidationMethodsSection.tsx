import React from "react";
import {
  MessageSquareText,
  Users,
  MousePointerClick,
  DollarSign,
  Layers,
  Zap,
} from "lucide-react";

export const ValidationMethodsSection: React.FC = () => {
  const methods = [
    {
      title: "Problem Discovery Interviews",
      desc: "Record interview transcripts, rate problem severity, and capture exact customer quotes directly into the evidence ledger.",
      icon: MessageSquareText,
      badge: "Qualitative Depth",
    },
    {
      title: "B2B Prospect Outreach",
      desc: "Generate targeted outreach copy tailored to your ICP, track response rates, and log qualified sales discovery meetings.",
      icon: Users,
      badge: "Direct Access",
    },
    {
      title: "Hosted Validation Pages (/v/:slug)",
      desc: "Instantly publish standalone public conversion pages with headline testing, audience filters, and email waitlists.",
      icon: MousePointerClick,
      badge: "In-the-Wild Demand",
    },
    {
      title: "Pricing Signal Tests",
      desc: "Evaluate price elasticity, deposit commitments, and pilot willingness before building stripe checkout flows.",
      icon: DollarSign,
      badge: "Willingness to Pay",
    },
    {
      title: "Competitor & Market Ledger",
      desc: "Track existing alternative solutions, identify functional gaps, and avoid crowded commoditized spaces.",
      icon: Layers,
      badge: "Landscape Clarity",
    },
    {
      title: "Controlled Experiments",
      desc: "Define sample sizes, test durations, and pass/fail thresholds. Run structured A/B and concierge smoke tests.",
      icon: Zap,
      badge: "Statistical Rigor",
    },
  ];

  return (
    <section
      id="methods"
      style={{
        padding: "clamp(48px, 7vw, 80px) clamp(14px, 3.5vw, 24px)",
        maxWidth: "1200px",
        margin: "0 auto",
      }}
      aria-labelledby="methods-heading"
    >
      <div style={{ textAlign: "center", marginBottom: "48px" }}>
        <span
          style={{
            fontSize: "12px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "#0071e3",
            display: "block",
            marginBottom: "8px",
          }}
        >
          Integrated Tooling
        </span>
        <h2
          id="methods-heading"
          style={{
            fontSize: "clamp(26px, 4vw, 40px)",
            fontWeight: 800,
            color: "#1d1d1f",
            letterSpacing: "-0.02em",
            margin: "0 0 14px 0",
          }}
        >
          Validation Channels Built Directly In
        </h2>
        <p
          style={{
            fontSize: "clamp(15px, 2vw, 16.5px)",
            color: "#6e6e73",
            maxWidth: "640px",
            margin: "0 auto",
            lineHeight: 1.5,
          }}
        >
          No more duct-taping spreadsheets, Typeforms, and Notion docs. Anlyzr unifies the entire
          validation toolkit under one cohesive operating system.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
          gap: "20px",
        }}
      >
        {methods.map((method) => {
          const Icon = method.icon;
          return (
            <div
              key={method.title}
              className="apple-glass-card"
              style={{
                padding: "clamp(18px, 3.5vw, 24px) clamp(16px, 3vw, 22px)",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div
                  style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "10px",
                    background: "rgba(0, 113, 227, 0.08)",
                    color: "#0071e3",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Icon size={18} />
                </div>
                <span className="apple-pill-badge apple-pill-neutral" style={{ fontSize: "11px" }}>
                  {method.badge}
                </span>
              </div>

              <h3
                style={{
                  fontSize: "17px",
                  fontWeight: 700,
                  margin: 0,
                  color: "#1d1d1f",
                  letterSpacing: "-0.01em",
                }}
              >
                {method.title}
              </h3>

              <p
                style={{
                  fontSize: "13.5px",
                  color: "#6e6e73",
                  margin: 0,
                  lineHeight: 1.5,
                }}
              >
                {method.desc}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
