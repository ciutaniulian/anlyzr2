import { describe, it, expect, beforeEach } from "vitest";
import {
  SyntheticResearchProvider,
} from "./researchProvider";
import type { BusinessProject } from "../../domain/project";
import { createMockProject } from "../../mocks/mockProjects";

describe("Adversarial Stress Testing — Research Providers", () => {
  let mockProject: BusinessProject;

  beforeEach(() => {
    mockProject = createMockProject({
      idea: "Adversarial Venture: Enterprise SecOps",
      targetCustomer: "Enterprise SecOps <script>alert(1)</script>",
    });
  });

  it("SyntheticResearchProvider strictly enforces url: undefined across all outputs", async () => {
    const provider = new SyntheticResearchProvider();
    const result = await provider.executeResearch(mockProject, { focus: "enterprise procurement" });

    expect(result.isSynthetic).toBe(true);
    expect(result.status).toBe("synthetic");
    expect(result.sources.length).toBeGreaterThan(0);

    for (const src of result.sources) {
      expect(src.url).toBeUndefined(); // Strictly no fake URLs!
      expect(src.status).toBe("synthetic");
      expect(src.publisher).toBe("Anlyzr Synthetic Research Engine");
    }

    for (const clm of result.claims) {
      expect(clm.status).toBe("synthetic");
    }

    for (const ev of result.evidence) {
      expect(ev.status).toBe("synthetic");
    }
  });
});
