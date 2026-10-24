import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const frontend = readFileSync("src/services/http/httpProjectService.ts", "utf8");
const controller = readFileSync("backend/src/main/java/dev/anlyzr/api/project/ProjectController.java", "utf8");

function normalize(path: string): string {
  return path.replace(/\$\{[^}]+\}|\{[^}]+\}/g, "{}").replace(/\?.*$/, "");
}

describe("project HTTP route contract", () => {
  it("has a backend mapping for every frontend project path", () => {
    const paths = [...frontend.matchAll(/[`"](\/api\/projects(?:\/[^`"]*)?)[`"](?=\s*[,)]|\s*\})/g)]
      .map((match) => normalize(match[1]));
    const backendPaths = new Set(
      [...controller.matchAll(/@(?:Get|Post|Patch|Put|Delete)Mapping(?:\("([^"]*)"\))?/g)]
        .map((match) => normalize(`/api/projects${match[1] ?? ""}`)),
    );
    expect(paths.length).toBeGreaterThan(35);
    expect([...new Set(paths)].filter((path) => !backendPaths.has(path))).toEqual([]);
  });
});
