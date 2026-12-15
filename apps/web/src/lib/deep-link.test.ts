import { describe, expect, it } from "vitest";

import { parseDeepLink } from "@/lib/deep-link";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

describe("parseDeepLink", () => {
  it("returns no target without a token param", () => {
    expect(parseDeepLink("")).toEqual({ kind: "none" });
    expect(parseDeepLink("?view=safety")).toEqual({ kind: "none" });
  });

  it("opens the safety tab for a valid token deep link", () => {
    expect(parseDeepLink(`?token=${BONK}&view=safety`)).toEqual({
      kind: "ok",
      address: BONK,
      tab: "safety",
    });
  });

  it("carries a valid alert evidence hash", () => {
    const hash = "a".repeat(64);
    expect(parseDeepLink(`?token=${BONK}&view=safety&evidence=${hash}`)).toEqual(
      {
        kind: "ok",
        address: BONK,
        tab: "safety",
        evidenceHash: hash,
      },
    );
  });

  it("ignores an invalid evidence hash", () => {
    expect(
      parseDeepLink(`?token=${BONK}&view=safety&evidence=<script>`),
    ).toEqual({
      kind: "ok",
      address: BONK,
      tab: "safety",
    });
    expect(
      parseDeepLink(`?token=${BONK}&view=safety&evidence=${"a".repeat(63)}`),
    ).toEqual({
      kind: "ok",
      address: BONK,
      tab: "safety",
    });
  });

  it("defaults to overview for other views", () => {
    expect(parseDeepLink(`?token=${BONK}`)).toEqual({
      kind: "ok",
      address: BONK,
      tab: "overview",
    });
    expect(parseDeepLink(`?token=${BONK}&view=pools`)).toEqual({
      kind: "ok",
      address: BONK,
      tab: "overview",
    });
  });

  it("rejects an invalid mint cleanly", () => {
    expect(parseDeepLink("?token=not-a-mint&view=safety")).toEqual({
      kind: "invalid",
      message: "That token link is not a valid Solana mint.",
    });
    expect(parseDeepLink("?token=0OIlnotbase58&view=safety").kind).toBe(
      "invalid",
    );
  });
});
