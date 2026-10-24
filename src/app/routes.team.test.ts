import { describe, expect, it } from "vitest";
import { parseRoute } from "./routes";

describe("Team invitation route", () => {
  it("routes the invitation without putting its token in route state", () => {
    expect(parseRoute("/team/invite", "app.anlyzr.dev", "")).toEqual({
      name: "team_invite",
    });
  });
});
