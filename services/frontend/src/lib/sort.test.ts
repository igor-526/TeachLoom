import { describe, expect, it } from "vitest";
import { nextSortState } from "./sort";

describe("nextSortState", () => {
  it("циклирует none → asc → desc → none", () => {
    expect(nextSortState("none")).toBe("asc");
    expect(nextSortState("asc")).toBe("desc");
    expect(nextSortState("desc")).toBe("none");
  });
});
