import { describe, expect, it } from "vitest";

import { parseMints } from "@/lib/mints";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";

describe("parseMints", () => {
  it("splits lines and commas, dedupes, and flags invalid entries", () => {
    const result = parseMints(`${BONK}\n${WIF}, ${BONK}\nnot-a-mint`);

    expect(result.valid).toEqual([BONK, WIF]);
    expect(result.invalid).toEqual(["not-a-mint"]);
  });

  it("rejects non-base58 and short strings", () => {
    expect(parseMints("0OIl short").valid).toEqual([]);
    expect(parseMints("0OIl short").invalid).toEqual(["0OIl", "short"]);
  });
});
