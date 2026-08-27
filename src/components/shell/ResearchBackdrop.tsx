import type { CSSProperties } from "react";

const signals = [
  { label: "Market", value: "78", x: 18, y: 34 },
  { label: "Moat", value: "42", x: 68, y: 18 },
  { label: "Risk", value: "61", x: 82, y: 66 },
  { label: "Sources", value: "3", x: 36, y: 74 },
];

export function ResearchBackdrop() {
  return (
    <div className="research-backdrop" aria-hidden="true">
      <div className="research-orbit research-orbit-one" />
      <div className="research-orbit research-orbit-two" />
      <svg className="research-trace" viewBox="0 0 320 220" role="img">
        <path d="M58 75 C116 18 186 34 232 58 C282 84 285 145 232 166 C168 190 94 158 58 75Z" />
        <path d="M112 168 C132 104 170 71 253 77" />
      </svg>
      {signals.map((signal) => (
        <span
          className="research-node"
          key={signal.label}
          style={{ "--node-x": `${signal.x}%`, "--node-y": `${signal.y}%` } as CSSProperties}
        >
          <strong>{signal.value}</strong>
          <em>{signal.label}</em>
        </span>
      ))}
    </div>
  );
}
