import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InteractiveProductMockup } from "./InteractiveProductMockup";

describe("InteractiveProductMockup", () => {
  it("renders B2B ROI impact calculator and responds to slider changes", () => {
    render(
      <InteractiveProductMockup
        variant="b2b"
        projectName="AutomateFlow"
        headline="Enterprise Automation Pipeline"
        valueProposition="Save 20 hours a week on manual data entry."
        category="b2b_saas"
      />
    );

    expect(screen.getByText("Calculated Impact Simulator")).toBeInTheDocument();
    expect(screen.getByText("Estimated Monthly Savings")).toBeInTheDocument();

    const teamSlider = screen.getByLabelText(/Team Size/i);
    fireEvent.change(teamSlider, { target: { value: "30" } });

    expect(screen.getByText("30 people")).toBeInTheDocument();
  });

  it("renders Developer Tool terminal and switches tabs", () => {
    render(
      <InteractiveProductMockup
        variant="b2b"
        projectName="DevStream"
        headline="Fast API Gateway"
        valueProposition="Stream events in real time."
        category="developer_tool"
      />
    );

    expect(screen.getByRole("region", { name: "Interactive Developer Preview" })).toBeInTheDocument();
    expect(screen.getByText(/npx @devstream\/sdk init/i)).toBeInTheDocument();

    const apiTab = screen.getByRole("button", { name: /REST API/i });
    fireEvent.click(apiTab);

    expect(screen.getByText(/DevStreamClient/i)).toBeInTheDocument();
  });

  it("renders Service roadmap stepper and updates active phase", () => {
    render(
      <InteractiveProductMockup
        variant="service"
        projectName="ScaleAdvisory"
        headline="Fractional CMO Strategy"
        valueProposition="Scale your venture sustainably."
        category="b2b_service"
      />
    );

    expect(screen.getByRole("region", { name: "Interactive Engagement Roadmap" })).toBeInTheDocument();

    const phase2Btn = screen.getByRole("button", { name: /2\. Execution & Tailored Architecture/i });
    fireEvent.click(phase2Btn);

    expect(screen.getByText("Custom implementation built specifically for your business operations.")).toBeInTheDocument();
  });

  it("renders Consumer app preview and toggles tabs", () => {
    render(
      <InteractiveProductMockup
        variant="consumer"
        projectName="PulseSync"
        headline="Your Daily Companion"
        valueProposition="Track your wellness seamlessly."
        category="consumer"
      />
    );

    expect(screen.getByRole("region", { name: "Interactive App Experience" })).toBeInTheDocument();
    expect(screen.getByText(/PulseSync Interactive Experience/i)).toBeInTheDocument();

    const syncTab = screen.getByRole("button", { name: /1-Tap Sync/i });
    fireEvent.click(syncTab);

    expect(screen.getByText(/Instant frictionless coordination/i)).toBeInTheDocument();
  });
});
