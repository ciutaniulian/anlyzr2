import { describe, expect, it } from "vitest";
import { DemoValidationBoardService } from "./validationBoardService";

describe("DemoValidationBoardService", () => {
  it("starts a deterministic board without leaking runs between projects", async () => {
    const service = new DemoValidationBoardService();
    expect(await service.getLatestRun("project-a")).toBeNull();

    const run = await service.startRun("project-a");
    expect(run.provider).toBe("demo");
    expect(run.status).toBe("completed");
    expect(await service.getLatestRun("project-b")).toBeNull();

    const snapshot = await service.getRunSnapshot("project-a", run.id);
    expect(snapshot.tasks).toHaveLength(4);
    expect(snapshot.tasks.every((task) => task.status === "completed")).toBe(true);
    expect(snapshot.arguments.map((argument) => argument.kind)).toEqual([
      "attack", "defense", "unknown", "verdict",
    ]);
    expect(await service.getLatestRun("project-a")).toEqual(snapshot);
    await expect(service.getRunSnapshot("project-b", run.id)).rejects.toThrow("not found");
  });
});
