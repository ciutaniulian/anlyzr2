import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OnboardingView } from "./OnboardingView";

describe("OnboardingView focused alpha", () => {
  beforeEach(() => {
    localStorage.removeItem("anlyzr_pending_draft");
    sessionStorage.removeItem("anlyzr_pending_draft");
  });

  it("submits a B2B SaaS idea and first buyer as an IDEA draft", async () => {
    const onCreateProject = vi.fn().mockResolvedValue(undefined);
    render(<OnboardingView onCreateProject={onCreateProject} onNavigate={vi.fn()} />);

    await userEvent.type(screen.getByLabelText(/What would the software help a business do/i), "A simpler invoicing tool");
    await userEvent.type(screen.getByLabelText(/Which buyer would you ask first/i), "Finance leads at logistics firms");
    await userEvent.click(screen.getByRole("button", { name: /Review the riskiest hypothesis/i }));

    expect(onCreateProject).toHaveBeenCalledWith(expect.objectContaining({
      idea: "A simpler invoicing tool",
      subjectType: "IDEA",
      targetCustomer: "Finance leads at logistics firms",
      primaryGoal: "VALIDATE_DEMAND",
      categoryHint: "b2b_saas",
    }));
    await waitFor(() => expect(localStorage.getItem("anlyzr_pending_draft")).toContain("Finance leads at logistics firms"));
  });

  it("auto-infers a target buyer when submitted with only the idea", async () => {
    const onCreateProject = vi.fn().mockResolvedValue(undefined);
    render(<OnboardingView onCreateProject={onCreateProject} onNavigate={vi.fn()} />);
    await userEvent.type(
      screen.getByLabelText(/What would the software help a business do/i),
      "Automated invoice reconciliation for mid-market logistics teams"
    );
    await userEvent.click(screen.getByRole("button", { name: /Review the riskiest hypothesis/i }));
    expect(onCreateProject).toHaveBeenCalledWith(expect.objectContaining({
      idea: "Automated invoice reconciliation for mid-market logistics teams",
      targetCustomer: "Mid-market logistics teams",
    }));
  });

  it("restores a saved buyer and idea without duplicating them", async () => {
    localStorage.setItem("anlyzr_pending_draft", JSON.stringify({
      idea: "A saved invoicing idea",
      targetCustomer: "Finance leads at logistics firms",
    }));
    const onCreateProject = vi.fn().mockResolvedValue(undefined);
    render(<OnboardingView onCreateProject={onCreateProject} onNavigate={vi.fn()} />);
    expect(screen.getByLabelText(/What would the software help a business do/i)).toHaveValue("A saved invoicing idea");
    expect(screen.getByLabelText(/Which buyer would you ask first/i)).toHaveValue("Finance leads at logistics firms");
    await userEvent.click(screen.getByRole("button", { name: /Review the riskiest hypothesis/i }));
    expect(onCreateProject).toHaveBeenCalledWith(expect.objectContaining({
      idea: "A saved invoicing idea",
      targetCustomer: "Finance leads at logistics firms",
    }));
  });
});
