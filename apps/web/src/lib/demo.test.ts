import { describe, expect, it } from "vitest";

import { DEMO_FARTCOIN, demoApi } from "@/lib/demo";

describe("demoApi", () => {
  it("returns a preloaded read-only watchlist and workspace", async () => {
    const addresses = await demoApi.addresses(null);
    const signals = await demoApi.signals(null);
    const rules = await demoApi.rules(null);
    const predictions = await demoApi.predictions(null);
    const strategies = await demoApi.strategyConfigs(null);

    expect(addresses.addresses.map((item) => item.address)).toContain(
      DEMO_FARTCOIN,
    );
    expect(signals.signals.length).toBeGreaterThan(0);
    expect(rules.rules.length).toBeGreaterThan(0);
    expect(predictions.predictions.length).toBeGreaterThan(0);
    expect(strategies.configs.length).toBeGreaterThan(0);
  });

  it("rejects mutations in read-only mode", async () => {
    await expect(
      demoApi.addAddress("demo", { address: DEMO_FARTCOIN }),
    ).rejects.toThrow(/read-only/i);
    await expect(demoApi.telegramLink("demo")).rejects.toThrow(/read-only/i);
  });
});
