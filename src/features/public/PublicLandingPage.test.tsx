import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PublicLandingPage } from "./PublicLandingPage";

describe("PublicLandingPage Redesign", () => {
  it("renders the hero value proposition and accessible headline hierarchy", () => {
    const onNavigate = vi.fn();
    render(<PublicLandingPage isAuthenticated={false} onNavigate={onNavigate} />);

    // 1. Hero H1 value proposition
    const heroHeading = screen.getByRole("heading", { level: 1 });
    expect(heroHeading).toHaveTextContent(/Stop building in the dark/i);
    expect(heroHeading).toHaveTextContent(/Validate before you build/i);

    // 2. Subtitle
    expect(
      screen.getByText(/Turn unverified founder intuition into a disciplined, audit-grade evidence ledger/i)
    ).toBeInTheDocument();

    // 3. Skip link for accessibility
    expect(screen.getByRole("link", { name: /Skip to main content/i })).toHaveAttribute("href", "#main-content");
  });

  it("displays credibility band rooted strictly in product methodology", () => {
    render(<PublicLandingPage isAuthenticated={false} onNavigate={vi.fn()} />);

    expect(screen.getByText(/Evidence Scoring Ledger/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Hypothesis Falsification/i)[0]).toBeInTheDocument();
    expect(screen.getByText(/Strict ICP Cohort Isolation/i)).toBeInTheDocument();
    expect(screen.getByText(/Decision Provenance Audit/i)).toBeInTheDocument();
  });

  it("contrasts 'The Builder's Trap' vs 'Evidence-Driven Validation'", () => {
    render(<PublicLandingPage isAuthenticated={false} onNavigate={vi.fn()} />);

    expect(screen.getAllByText("The Builder's Trap")[0]).toBeInTheDocument();
    expect(screen.getByText("Evidence-Driven Validation")).toBeInTheDocument();
    expect(screen.getByText(/48–72 Hours/i)).toBeInTheDocument();
  });

  it("renders the 5-step operating loop and allows clicking through stages", async () => {
    render(<PublicLandingPage isAuthenticated={false} onNavigate={vi.fn()} />);

    // Step indicators
    expect(screen.getByText("The 5-Step Operating Loop")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /STEP 01/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /STEP 02/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /STEP 03/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /STEP 04/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /STEP 05/i })).toBeInTheDocument();

    // Click step 2
    const step2Tab = screen.getByRole("tab", { name: /STEP 02/i });
    await userEvent.click(step2Tab);

    expect(screen.getByText(/Operating Stage 02 of 05/i)).toBeInTheDocument();
    expect(screen.getByText(/Turn assumptions into testable, high-stakes claims/i)).toBeInTheDocument();
  });

  it("allows interactive idea input and immediate hypothesis breakdown synthesis", async () => {
    const onNavigate = vi.fn();
    const onPendingDraftSubmit = vi.fn();

    render(
      <PublicLandingPage
        isAuthenticated={false}
        onNavigate={onNavigate}
        onPendingDraftSubmit={onPendingDraftSubmit}
      />
    );

    // Select preset idea
    const presetBtn = screen.getByRole("button", { name: /AI freight invoice reconciliation/i });
    await userEvent.click(presetBtn);

    // Wait for micro-delay analysis
    await waitFor(() => {
      expect(screen.getByText(/Instant Hypothesis Synthesis/i)).toBeInTheDocument();
      expect(screen.getByText(/Primary Falsifiable Hypothesis/i)).toBeInTheDocument();
      expect(screen.getByText(/Fatal \/ Riskiest Assumption/i)).toBeInTheDocument();
    });

    // Click continue CTA
    const launchBtn = screen.getByRole("button", { name: /Launch Free Workspace With This Idea/i });
    await userEvent.click(launchBtn);

    expect(onPendingDraftSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryHint: "b2b_saas",
      })
    );
    expect(onNavigate).toHaveBeenCalledWith("/register");
  });

  it("creates an authenticated user's idea before entering the workspace", async () => {
    const onCreateProject = vi.fn().mockResolvedValue(undefined);
    const onNavigate = vi.fn();
    render(
      <PublicLandingPage
        isAuthenticated
        onNavigate={onNavigate}
        onCreateProject={onCreateProject}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /AI freight invoice reconciliation/i }));
    await userEvent.click(screen.getByRole("button", { name: /Launch Free Workspace With This Idea/i }));

    await waitFor(() => expect(onCreateProject).toHaveBeenCalledWith(
      expect.objectContaining({ categoryHint: "b2b_saas" })
    ));
    expect(onNavigate).not.toHaveBeenCalledWith("/projects");
  });

  it("powers the live interactive product preview simulator with dynamic confidence score and verdict", async () => {
    const onNavigate = vi.fn();
    render(<PublicLandingPage isAuthenticated={false} onNavigate={onNavigate} />);

    // Live preview section exists
    expect(screen.getByText(/See How Anlyzr Evaluates Real Proof/i)).toBeInTheDocument();
    expect(screen.getByText(/LogiMatch AI — Freight Audit Engine/i)).toBeInTheDocument();

    // Initial score contains default checked items: 34 + 18 + 16 = 68%
    expect(screen.getByText("68%")).toBeInTheDocument();

    // Toggle LOI deposit signal (+22%)
    const loiCheckbox = screen.getByLabelText(/Signed Letter of Intent \/ Pilot Deposit/i);
    await userEvent.click(loiCheckbox);

    // Score is now 68 + 22 = 90%
    await waitFor(() => {
      expect(screen.getByText("90%")).toBeInTheDocument();
      expect(screen.getByText(/BUILD VERDICT RECOMMENDED/i)).toBeInTheDocument();
    });

    // Toggle contradiction signal (-24%)
    const contradictionCheckbox = screen.getByLabelText(/Contradictory Signal: Legacy ERP API blocks webhooks/i);
    await userEvent.click(contradictionCheckbox);

    // Severe contradiction shifts system verdict to Pivot Recommended
    await waitFor(() => {
      expect(screen.getByText(/PIVOT RECOMMENDED/i)).toBeInTheDocument();
    });
  });

  it("renders distinct header actions for authenticated vs unauthenticated visitors", async () => {
    const onNavigate = vi.fn();

    // Unauthenticated
    const { rerender } = render(<PublicLandingPage isAuthenticated={false} onNavigate={onNavigate} />);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Start Validating Free/i })[0]).toBeInTheDocument();

    // Authenticated
    rerender(<PublicLandingPage isAuthenticated={true} onNavigate={onNavigate} />);
    const openWorkspaceBtn = screen.getByRole("button", { name: /Open Workspace/i });
    expect(openWorkspaceBtn).toBeInTheDocument();
    await userEvent.click(openWorkspaceBtn);
    expect(onNavigate).toHaveBeenCalledWith("/projects");
  });

  it("navigates to registration or onboarding from pricing cards", async () => {
    const onNavigate = vi.fn();
    render(<PublicLandingPage isAuthenticated={false} onNavigate={onNavigate} />);

    // Verify economic ROI comparison and zero-risk guarantee banner are displayed
    expect(screen.getByText(/The Economics of Validation/i)).toBeInTheDocument();
    expect(screen.getByText(/Zero-Risk Validation Guarantee/i)).toBeInTheDocument();

    const startFreeBtn = screen.getByRole("button", { name: /Start Free Workspace/i });
    await userEvent.click(startFreeBtn);
    expect(onNavigate).toHaveBeenCalledWith("/register");

    // Click paid plan as guest -> redirects to register with plan preservation
    const selectBuilderBtn = screen.getByRole("button", { name: /Select Builder/i });
    await userEvent.click(selectBuilderBtn);
    expect(onNavigate).toHaveBeenCalledWith("/register?plan=builder&returnTo=/settings?upgrade=builder");
  });

  it("navigates directly to upgrade settings for authenticated visitors selecting paid plan", async () => {
    const onNavigate = vi.fn();
    render(<PublicLandingPage isAuthenticated={true} onNavigate={onNavigate} />);

    const selectProBtn = screen.getByRole("button", { name: /Get Started with Pro/i });
    await userEvent.click(selectProBtn);
    expect(onNavigate).toHaveBeenCalledWith("/settings?upgrade=pro");
  });
});
