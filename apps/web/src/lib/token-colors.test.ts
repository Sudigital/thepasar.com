import { beforeEach, describe, expect, it } from "vitest";

import {
  assignTokenColors,
  readTokenColors,
  saveTokenColors,
} from "@/lib/token-colors";

describe("token colors", () => {
  beforeEach(() => window.localStorage.clear());

  it("assigns a color to each new token", () => {
    const colors = assignTokenColors(["a", "b", "c"], {});
    expect(new Set(Object.values(colors)).size).toBe(3);
  });

  it("keeps existing colors when a token is added to the front", () => {
    const first = assignTokenColors(["a", "b"], {});
    const next = assignTokenColors(["new", "a", "b"], first);
    expect(next.a).toBe(first.a);
    expect(next.b).toBe(first.b);
    expect(next.new).not.toBe(first.a);
    expect(next.new).not.toBe(first.b);
  });

  it("reassigns a reused-color collision", () => {
    const colors = assignTokenColors(["a", "b", "c"], {
      a: 0,
      b: 1,
      c: 0,
    });
    expect(new Set([colors.a, colors.b, colors.c]).size).toBe(3);
  });

  it("persists and reloads the mapping", () => {
    const colors = assignTokenColors(["a", "b"], {});
    saveTokenColors(colors);
    expect(readTokenColors()).toEqual(colors);
  });
});
