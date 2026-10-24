import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { mockProjects } from "../../mocks/mockProjects";
import { DiagnosisView } from "./DiagnosisView";

describe("DiagnosisView positioning iteration", () => {
  it("acknowledges a persisted draft without claiming the experiment launched", async () => {
    const project = mockProjects[0];
    const onLaunchMarketingExperiment = vi.fn().mockResolvedValue(project);
    const onNotice = vi.fn();
    render(
      <DiagnosisView
        project={project}
        isWorking={false}
        onLaunchMarketingExperiment={onLaunchMarketingExperiment}
        onNotice={onNotice}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /New Positioning Test/i }));
    await userEvent.type(screen.getByRole("textbox", { name: /New Headline/i }), "Close books sooner");
    await userEvent.type(screen.getByRole("textbox", { name: /New Positioning Hypothesis/i }), "Finance teams value shorter close time");
    await userEvent.click(screen.getByRole("button", { name: /Create Positioning Draft/i }));

    expect(onLaunchMarketingExperiment).toHaveBeenCalledOnce();
    expect(onNotice).toHaveBeenCalledWith(expect.stringMatching(/draft experiment created.*Set measurement thresholds/i));
    expect(onNotice).not.toHaveBeenCalledWith(expect.stringMatching(/launched/i));
  });
});
