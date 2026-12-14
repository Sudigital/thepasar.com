const KEY = "pasar.forecast-explainer-dismissed";

export function isForecastExplainerDismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setForecastExplainerDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      window.localStorage.setItem(KEY, "1");
    } else {
      window.localStorage.removeItem(KEY);
    }
  } catch {
    // Storage may be blocked; the dialog still works for this view.
  }
}
