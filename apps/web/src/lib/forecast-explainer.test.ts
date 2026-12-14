import { beforeEach, describe, expect, it } from "vitest";

import {
  isForecastExplainerDismissed,
  setForecastExplainerDismissed,
} from "@/lib/forecast-explainer";

describe("forecast explainer preference", () => {
  beforeEach(() => window.localStorage.clear());

  it("persists and clears the opt-out", () => {
    expect(isForecastExplainerDismissed()).toBe(false);
    setForecastExplainerDismissed(true);
    expect(isForecastExplainerDismissed()).toBe(true);
    setForecastExplainerDismissed(false);
    expect(isForecastExplainerDismissed()).toBe(false);
  });
});
