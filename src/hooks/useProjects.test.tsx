import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BusinessProject } from "../domain/project";
import { mockProjects } from "../mocks/mockProjects";
import { activeProjectService } from "../services/serviceFactory";
import { useProjects } from "./useProjects";

describe("useProjects account isolation", () => {
  afterEach(() => vi.restoreAllMocks());

  it("discards an old account response after logout and loads only the next account", async () => {
    const firstAccount: BusinessProject = { ...mockProjects[0], id: "account-a-project" };
    const secondAccount: BusinessProject = { ...mockProjects[0], id: "account-b-project" };
    let resolveFirst!: (projects: BusinessProject[]) => void;
    const firstRequest = new Promise<BusinessProject[]>((resolve) => { resolveFirst = resolve; });
    const listProjects = vi.spyOn(activeProjectService, "listProjects")
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce([secondAccount]);

    const { result } = renderHook(() => useProjects());
    await waitFor(() => expect(listProjects).toHaveBeenCalledTimes(1));

    // App invokes clear on logout, then refresh after the next sign-in.
    act(() => result.current.clear());
    expect(result.current.projects).toEqual([]);
    expect(result.current.byId.size).toBe(0);

    await act(async () => { await result.current.refresh(); });
    expect(result.current.projects.map((project) => project.id)).toEqual([secondAccount.id]);

    await act(async () => { resolveFirst([firstAccount]); await firstRequest; });
    expect(result.current.projects.map((project) => project.id)).toEqual([secondAccount.id]);
    expect(result.current.byId.has(firstAccount.id)).toBe(false);
  });
});
