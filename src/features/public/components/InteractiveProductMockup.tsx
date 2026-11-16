import { Check, ChevronRight, Copy, DollarSign, Layers, Play, Sparkles, Terminal, TrendingUp, Users, Zap } from "lucide-react";
import React, { useState } from "react";
import type { CampaignVariant } from "../PublicValidationPage";

interface InteractiveProductMockupProps {
  variant: CampaignVariant;
  projectName: string;
  headline: string;
  valueProposition: string;
  pricingSignal?: string;
  category?: string;
}

export const InteractiveProductMockup: React.FC<InteractiveProductMockupProps> = ({
  variant,
  projectName,
  headline,
  pricingSignal,
  category,
}) => {
  // B2B State: ROI Calculator
  const [teamSize, setTeamSize] = useState(15);
  const [hoursPerWeek, setHoursPerWeek] = useState(8);

  // Dev Tool State: Terminal Copy
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"cli" | "api" | "config">("cli");

  // Consumer State: Feature Switcher
  const [activeConsumerTab, setActiveConsumerTab] = useState(0);

  // Service State: Interactive Timeline
  const [selectedPhase, setSelectedPhase] = useState(1);

  const calculatedMonthlySavings = Math.round(teamSize * hoursPerWeek * 4.2 * 45); // $45/hr assumption

  const cliCommand = `npx @${projectName.toLowerCase().replace(/[^a-z0-9]/g, "")}/sdk init`;

  const handleCopyCommand = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(cliCommand).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Render Developer Tool or API Variant
  if (category === "developer_tool" || variant === "b2b" && headline.toLowerCase().includes("api")) {
    return (
      <div className="product-mockup-card product-mockup--terminal" role="region" aria-label="Interactive Developer Preview">
        <div className="mockup-header">
          <div className="mockup-window-controls">
            <span className="control-dot red" />
            <span className="control-dot yellow" />
            <span className="control-dot green" />
          </div>
          <div className="mockup-tab-group">
            <button
              type="button"
              className={`mockup-tab ${activeTab === "cli" ? "active" : ""}`}
              onClick={() => setActiveTab("cli")}
            >
              <Terminal size={12} /> CLI Quickstart
            </button>
            <button
              type="button"
              className={`mockup-tab ${activeTab === "api" ? "active" : ""}`}
              onClick={() => setActiveTab("api")}
            >
              <Zap size={12} /> REST API
            </button>
            <button
              type="button"
              className={`mockup-tab ${activeTab === "config" ? "active" : ""}`}
              onClick={() => setActiveTab("config")}
            >
              <Layers size={12} /> Schema
            </button>
          </div>
          <button
            type="button"
            className="mockup-copy-btn"
            onClick={handleCopyCommand}
            aria-label="Copy installation command"
          >
            {copied ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
          </button>
        </div>

        <div className="mockup-terminal-body">
          {activeTab === "cli" && (
            <pre className="terminal-code">
              <code>
                <span className="terminal-prompt">$</span> {cliCommand}
                {"\n"}
                <span className="terminal-output-success"><Check size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />Initialized {projectName} runtime environment</span>
                {"\n"}
                <span className="terminal-output-info"><Terminal size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />Connecting intelligent automation pipeline...</span>
                {"\n"}
                <span className="terminal-output-accent"><Zap size={12} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} aria-hidden="true" />Status: Ready for autonomous dispatch (latency &lt; 8ms)</span>
              </code>
            </pre>
          )}

          {activeTab === "api" && (
            <pre className="terminal-code">
              <code>
                <span className="code-keyword">const</span> client = <span className="code-keyword">new</span> <span className="code-class">{projectName}Client</span>({`{ apiKey: process.env.KEY }`});{"\n"}
                <span className="code-keyword">const</span> session = <span className="code-keyword">await</span> client.<span className="code-func">evaluate</span>({`{ mode: "instant_sync" }`});{"\n"}
                <span className="code-comment">// Output: {`{ status: 200, latency: "4.2ms", verified: true }`}</span>
              </code>
            </pre>
          )}

          {activeTab === "config" && (
            <pre className="terminal-code">
              <code>
                {`{
  "project": "${projectName.toLowerCase()}",
  "tier": "${pricingSignal || "enterprise"}",
  "concurrency": 100,
  "telemetry": "end-to-end-encrypted"
}`}
              </code>
            </pre>
          )}
        </div>
        <div className="mockup-footer-badge">
          <Sparkles size={13} />
          <span>Interactive Live Sandbox · Zero configuration required</span>
        </div>
      </div>
    );
  }

  // Render B2B SaaS Variant (Interactive ROI & Workflow Simulator)
  if (variant === "b2b") {
    return (
      <div className="product-mockup-card product-mockup--b2b" role="region" aria-label="Interactive Impact Calculator">
        <div className="mockup-header">
          <div className="mockup-title-flex">
            <TrendingUp size={16} className="mockup-icon-glow" />
            <strong>Calculated Impact Simulator</strong>
          </div>
          <span className="mockup-badge">Live Estimate</span>
        </div>

        <div className="mockup-b2b-body">
          <div className="mockup-slider-group">
            <div className="slider-label-row">
              <label htmlFor="team-size-slider">
                <Users size={14} /> Team Size:
              </label>
              <strong>{teamSize} people</strong>
            </div>
            <input
              id="team-size-slider"
              type="range"
              min="2"
              max="150"
              value={teamSize}
              onChange={(e) => setTeamSize(Number(e.target.value))}
              className="mockup-range-slider"
            />
          </div>

          <div className="mockup-slider-group">
            <div className="slider-label-row">
              <label htmlFor="hours-slider">
                <Zap size={14} /> Friction Hours Saved / Person / Week:
              </label>
              <strong>{hoursPerWeek} hrs</strong>
            </div>
            <input
              id="hours-slider"
              type="range"
              min="1"
              max="20"
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="mockup-range-slider"
            />
          </div>

          <div className="mockup-impact-callout">
            <div className="callout-metric">
              <span className="metric-label">Estimated Monthly Savings</span>
              <strong className="metric-value">
                <DollarSign size={20} />
                {calculatedMonthlySavings.toLocaleString()}
                <small>/mo</small>
              </strong>
            </div>
            <div className="callout-metric">
              <span className="metric-label">Productive Time Recovered</span>
              <strong className="metric-value metric-value--green">
                +{Math.round(teamSize * hoursPerWeek * 4.2)} hrs
                <small>/mo</small>
              </strong>
            </div>
          </div>
        </div>

        <div className="mockup-footer-badge">
          <Sparkles size={13} />
          <span>Designed for {projectName} workflows · Replaces manual bottlenecks</span>
        </div>
      </div>
    );
  }

  // Render Service / Agency Variant (Interactive Transformation Roadmap)
  if (variant === "service") {
    const PHASES = [
      { id: 1, title: "1. Diagnostic & Strategy Sprint", duration: "Day 1–3", detail: "Deep-dive analysis into core friction points and opportunity mapping." },
      { id: 2, title: "2. Execution & Tailored Architecture", duration: "Week 1–2", detail: "Custom implementation built specifically for your business operations." },
      { id: 3, title: "3. Calibration & Compounding ROI", duration: "Ongoing", detail: "Continuous performance audits and high-impact iterations." },
    ];

    return (
      <div className="product-mockup-card product-mockup--service" role="region" aria-label="Interactive Engagement Roadmap">
        <div className="mockup-header">
          <div className="mockup-title-flex">
            <Sparkles size={16} className="mockup-icon-glow" />
            <strong>Outcome & Delivery Roadmap</strong>
          </div>
          <span className="mockup-badge">Cohort Sprint</span>
        </div>

        <div className="mockup-service-body">
          <div className="roadmap-stepper">
            {PHASES.map((phase) => (
              <button
                key={phase.id}
                type="button"
                className={`roadmap-step-btn ${selectedPhase === phase.id ? "active" : ""}`}
                onClick={() => setSelectedPhase(phase.id)}
              >
                <div className="step-btn-num">{phase.id}</div>
                <div className="step-btn-info">
                  <strong>{phase.title}</strong>
                  <small>{phase.duration}</small>
                </div>
              </button>
            ))}
          </div>

          <div className="roadmap-detail-card">
            <h4>{PHASES[selectedPhase - 1].title}</h4>
            <p>{PHASES[selectedPhase - 1].detail}</p>
            <div className="roadmap-deliverable-pill">
              <Check size={13} /> Guaranteed High-Priority Deliverable
            </div>
          </div>
        </div>

        <div className="mockup-footer-badge">
          <span>Private discovery sessions open · Strict cohort cap</span>
        </div>
      </div>
    );
  }

  // Render Consumer / Marketplace Variant (Interactive Visual App Mockup)
  const CONSUMER_ITEMS = [
    { label: "Smart Feed", icon: <Play size={13} />, desc: "Algorithmic discovery tailored to your individual preferences in real time." },
    { label: "1-Tap Sync", icon: <Zap size={13} />, desc: "Instant frictionless coordination with your network and favorite services." },
    { label: "Privacy Shield", icon: <Sparkles size={13} />, desc: "End-to-end encrypted signals with zero intrusive data tracking." },
  ];

  return (
    <div className="product-mockup-card product-mockup--consumer" role="region" aria-label="Interactive App Experience">
      <div className="mockup-header">
        <div className="mockup-window-controls">
          <span className="control-dot red" />
          <span className="control-dot yellow" />
          <span className="control-dot green" />
        </div>
        <strong>{projectName} Interactive Experience</strong>
        <span className="mockup-badge">Live Preview</span>
      </div>

      <div className="mockup-consumer-body">
        <div className="consumer-tabs">
          {CONSUMER_ITEMS.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              className={`consumer-tab-btn ${activeConsumerTab === idx ? "active" : ""}`}
              onClick={() => setActiveConsumerTab(idx)}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>

        <div className="consumer-display-card">
          <div className="display-card-glow" />
          <div className="display-card-content">
            <h4>{CONSUMER_ITEMS[activeConsumerTab].label}</h4>
            <p>{CONSUMER_ITEMS[activeConsumerTab].desc}</p>
            <div className="consumer-mini-cta">
              <span>Experience {projectName}</span>
              <ChevronRight size={14} />
            </div>
          </div>
        </div>
      </div>

      <div className="mockup-footer-badge">
        <Sparkles size={13} />
        <span>Designed for modern, fluid mobile and desktop interactions</span>
      </div>
    </div>
  );
};
