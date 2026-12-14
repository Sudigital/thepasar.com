import { SIGNAL_MODES, type SignalMode } from "@/lib/token-signal";

const KEY = "pasar.signal-mode";

export function readSignalMode(): SignalMode {
  try {
    const value = window.localStorage.getItem(KEY);
    return SIGNAL_MODES.includes(value as SignalMode)
      ? (value as SignalMode)
      : "conservative";
  } catch {
    return "conservative";
  }
}

export function saveSignalMode(mode: SignalMode): void {
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    // Storage may be blocked; the session still uses the selected mode.
  }
}
