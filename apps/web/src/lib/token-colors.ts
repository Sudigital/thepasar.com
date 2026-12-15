import type { CSSProperties } from "react";

const KEY = "pasar.token-colors";
export const TOKEN_COLOR_COUNT = 6;

export type TokenColors = Record<string, number>;

export function chartColorVar(index: number): string {
  return `var(--chart-${(index % TOKEN_COLOR_COUNT) + 1})`;
}

export function tokenTint(color?: string | null): CSSProperties | undefined {
  return color ? ({ "--token-color": color } as CSSProperties) : undefined;
}

function validIndex(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < TOKEN_COLOR_COUNT
  );
}

function hashIndex(address: string): number {
  let hash = 0;
  for (let index = 0; index < address.length; index += 1) {
    hash = (hash * 31 + address.charCodeAt(index)) >>> 0;
  }
  return hash % TOKEN_COLOR_COUNT;
}

export function readTokenColors(): TokenColors {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(KEY) ?? "{}",
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([address, value]) => address.length > 0 && validIndex(value),
      ),
    );
  } catch {
    return {};
  }
}

export function saveTokenColors(colors: TokenColors): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(colors));
  } catch {
    // Storage may be blocked; colors still hold for this session.
  }
}

export function assignTokenColors(
  addresses: string[],
  existing: TokenColors,
): TokenColors {
  const next = { ...existing };
  const used = new Set<number>();
  for (const address of addresses) {
    if (validIndex(next[address])) {
      if (used.has(next[address])) {
        delete next[address];
      } else {
        used.add(next[address]);
      }
    }
  }
  for (const address of addresses) {
    if (validIndex(next[address])) {
      continue;
    }
    let index = 0;
    while (index < TOKEN_COLOR_COUNT && used.has(index)) {
      index += 1;
    }
    if (index >= TOKEN_COLOR_COUNT) {
      index = hashIndex(address);
    }
    next[address] = index;
    used.add(index);
  }
  return next;
}
