import { AlertTriangle, CheckSquare, Target, X } from "lucide-react";
import { useState } from "react";
import type { Analysis, WorkshopToolType } from "../../types/analysis";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface WorkshopModalProps {
  toolType: WorkshopToolType | null;
  analysis: Analysis | null;
  onClose: () => void;
}

export function WorkshopModal({ toolType, analysis, onClose }: WorkshopModalProps) {
  if (!toolType || !analysis) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-workshop-title" onClick={onClose}>
      <div className="modal-content workshop-modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <Badge tone="blue">Idea Workshop</Badge>
            <h2 id="modal-workshop-title">
              {toolType === "positioning" && "Positioning Wedge & Differentiator Builder"}
              {toolType === "risks" && "Devil's Advocate & Risk Stress-Test"}
              {toolType === "roadmap" && "7-Day Evidence & Validation Action Plan"}
            </h2>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <div className="modal-body">
          {toolType === "positioning" && <PositioningTool analysis={analysis} />}
          {toolType === "risks" && <RiskTool analysis={analysis} />}
          {toolType === "roadmap" && <RoadmapTool analysis={analysis} />}
        </div>

        <footer className="modal-footer">
          <Button variant="secondary" onClick={onClose}>Close Workshop</Button>
        </footer>
      </div>
    </div>
  );
}

function PositioningTool({ analysis }: { analysis: Analysis }) {
  return (
    <div className="workshop-tool-content">
      <p className="tool-lead">Synthesizing strategic wedge for: <strong>{analysis.title}</strong></p>
      
      <div className="positioning-card">
        <div className="card-row">
          <Target size={16} className="text-blue" />
          <div>
            <span>Target Wedge Persona</span>
            <strong>{analysis.market}</strong>
          </div>
        </div>
        <div className="card-row">
          <span>Primary Differentiator</span>
          <p>Automated workflow readiness & verification trails vs generic manual consulting services.</p>
        </div>
        <div className="card-row">
          <span>Synthesized Value Proposition</span>
          <blockquote className="positioning-quote">
            "For {analysis.market} who struggle with audit compliance overhead, {analysis.title} provides immediate policy readiness without expensive advisory retainers."
          </blockquote>
        </div>
      </div>
    </div>
  );
}

function RiskTool({ analysis }: { analysis: Analysis }) {
  const threats = analysis.swot.filter((i) => i.category === "threats" || i.category === "weaknesses");

  return (
    <div className="workshop-tool-content">
      <p className="tool-lead">Stress-testing top vulnerability vectors before capital commitment:</p>

      <div className="risk-list">
        {threats.length > 0 ? (
          threats.slice(0, 3).map((threat, idx) => (
            <div className="risk-item" key={threat.id}>
              <div className="risk-header">
                <AlertTriangle size={15} className="text-amber" />
                <strong>Risk #{idx + 1}: {threat.title}</strong>
                <Badge tone={threat.evidenceLevel === "high" ? "red" : "amber"}>{threat.evidenceLevel} risk</Badge>
              </div>
              <p>{threat.detail}</p>
              <div className="mitigation-box">
                <span>Recommended Pre-Mortem Mitigation:</span>
                <p>Run a 10-clinic interview sprint with explicit liability disclaimers and test pilot willingness-to-pay before full software build.</p>
              </div>
            </div>
          ))
        ) : (
          <div className="risk-item">
            <div className="risk-header">
              <AlertTriangle size={15} className="text-amber" />
              <strong>Core Execution Risk: Integrations & Distribution</strong>
            </div>
            <p>Ensure API access and vendor partner distribution channels are validated upfront.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function RoadmapTool({ analysis }: { analysis: Analysis }) {
  const [tasks, setTasks] = useState([
    { id: "t1", day: "Day 1-2", task: "Conduct 5 problem-discovery calls with target operators", metric: "3+ confirm weekly pain", done: true },
    { id: "t2", day: "Day 3-4", task: "Publish lightweight landing page with prototype mock screens", metric: "20% email conversion rate", done: false },
    { id: "t3", day: "Day 5-6", task: "Present interactive sample report to 3 prospective buyers", metric: "1 LOI / verbal pilot agreement", done: false },
    { id: "t4", day: "Day 7", task: "Synthesize findings & update validation score in Analyzr", metric: "Go / No-Go decision brief", done: false },
  ]);

  function toggleTask(id: string) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }

  return (
    <div className="workshop-tool-content">
      <p className="tool-lead">7-Day Empirical Evidence Roadmap for <strong>{analysis.title}</strong>:</p>

      <div className="checklist-container">
        {tasks.map((task) => (
          <div className={`checklist-row ${task.done ? "is-completed" : ""}`} key={task.id} onClick={() => toggleTask(task.id)}>
            <div className="check-box">
              <CheckSquare size={16} />
            </div>
            <div className="task-info">
              <div className="task-header">
                <span className="day-tag">{task.day}</span>
                <strong>{task.task}</strong>
              </div>
              <span className="metric-tag">Metric: {task.metric}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
