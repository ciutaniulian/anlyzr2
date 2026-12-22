import { describe, expect, it } from "vitest";
import { getStageForTab, parseRoute } from "./routes";

describe("routes and parseRoute", () => {
  describe("/boards route resolution and aliases", () => {
    it("resolves /boards to { name: 'boards' }", () => {
      expect(parseRoute("/boards")).toEqual({ name: "boards" });
    });

    it("resolves /board alias to { name: 'boards' }", () => {
      expect(parseRoute("/board")).toEqual({ name: "boards" });
    });

    it("resolves /boards/:projectId to project board in validation stage", () => {
      expect(parseRoute("/boards/proj-alpha")).toEqual({
        name: "project",
        projectId: "proj-alpha",
        tab: "board",
        stage: "validation",
      });
    });

    it("resolves /board/:projectId to project board in validation stage", () => {
      expect(parseRoute("/board/proj-beta")).toEqual({
        name: "project",
        projectId: "proj-beta",
        tab: "board",
        stage: "validation",
      });
    });

    it("resolves /projects/:id/boards to project board tab", () => {
      expect(parseRoute("/projects/proj-1/boards")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "board",
        stage: "validation",
      });
    });

    it("resolves /projects/:id/board to project board tab", () => {
      expect(parseRoute("/projects/proj-1/board")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "board",
        stage: "validation",
      });
    });

    it("resolves /projects/:id/validation/boards through lifecycle stage routing", () => {
      expect(parseRoute("/projects/proj-1/validation/boards")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "board",
        stage: "validation",
      });
    });

    it("resolves legacy courtroom alias to board tab", () => {
      expect(parseRoute("/projects/proj-1/courtroom")).toEqual({
        name: "project",
        projectId: "proj-1",
        tab: "board",
        stage: "validation",
      });
    });

    it("resolves /boards case-insensitively", () => {
      expect(parseRoute("/BOARDS")).toEqual({ name: "boards" });
      expect(parseRoute("/Boards/proj-case")).toEqual({
        name: "project",
        projectId: "proj-case",
        tab: "board",
        stage: "validation",
      });
    });

    it("ignores query parameters and hashes when parsing /boards", () => {
      expect(parseRoute("/boards?ref=nav#section")).toEqual({ name: "boards" });
    });
  });

  describe("standard application routes", () => {
    it("resolves root to home when authenticated or unspecified", () => {
      expect(parseRoute("/")).toEqual({ name: "home" });
      expect(parseRoute("", undefined, undefined, true)).toEqual({ name: "home" });
    });

    it("resolves root to landing when unauthenticated", () => {
      expect(parseRoute("/", undefined, undefined, false)).toEqual({ name: "landing" });
    });

    it("resolves projects collection route", () => {
      expect(parseRoute("/projects")).toEqual({ name: "projects" });
    });

    it("resolves auth routes", () => {
      expect(parseRoute("/login")).toEqual({ name: "login" });
      expect(parseRoute("/register")).toEqual({ name: "register" });
      expect(parseRoute("/forgot-password")).toEqual({ name: "forgot_password" });
      expect(parseRoute("/mcp-auth")).toEqual({ name: "mcp_auth" });
      expect(parseRoute("/mcp-auth?code=ABCD-EFGH")).toEqual({ name: "mcp_auth", code: "ABCD-EFGH" });
      expect(parseRoute("/mcp-auth", "localhost", "?code=WXYZ-1234")).toEqual({
        name: "mcp_auth",
        code: "WXYZ-1234",
      });
    });

    it("resolves public validation report", () => {
      expect(parseRoute("/report/proj-99")).toEqual({ name: "report", projectId: "proj-99" });
    });

    it("maps board tab to validation stage in getStageForTab", () => {
      expect(getStageForTab("board")).toBe("validation");
    });
  });
});
