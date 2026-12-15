import { isValidMint } from "@/lib/mints";

export type DeepLinkTab = "overview" | "safety";

export const SHARE_VIEWS = [
  "chart",
  "radar",
  "watchlist",
  "signals",
  "strategies",
  "predictions",
] as const;

export type ShareView = (typeof SHARE_VIEWS)[number];

export type DeepLinkResult =
  | { kind: "none" }
  | { kind: "surface"; view: ShareView }
  | { kind: "invalid"; message: string }
  | {
      kind: "ok";
      address: string;
      tab: DeepLinkTab;
      evidenceHash?: string;
    };

const EVIDENCE_HASH = /^[0-9a-f]{64}$/i;

function isShareView(value: string | null): value is ShareView {
  return value !== null && (SHARE_VIEWS as readonly string[]).includes(value);
}

export function parseDeepLink(search: string): DeepLinkResult {
  const params = new URLSearchParams(search);
  const raw = params.get("token");
  if (!raw) {
    const view = params.get("view");
    return isShareView(view) ? { kind: "surface", view } : { kind: "none" };
  }
  const token = raw.trim();
  if (!isValidMint(token)) {
    return {
      kind: "invalid",
      message: "That token link is not a valid Solana mint.",
    };
  }
  const evidence = params.get("evidence")?.trim().toLowerCase();
  return {
    kind: "ok",
    address: token,
    tab: params.get("view") === "safety" ? "safety" : "overview",
    ...(evidence && EVIDENCE_HASH.test(evidence)
      ? { evidenceHash: evidence }
      : {}),
  };
}

export function buildDeepLink(input: {
  view?: ShareView;
  address?: string | null;
  tab?: DeepLinkTab;
  evidenceHash?: string | null;
}): string {
  const params = new URLSearchParams();
  if (input.address) {
    params.set("token", input.address);
    if (input.tab === "safety") {
      params.set("view", "safety");
    }
    if (input.evidenceHash) {
      params.set("evidence", input.evidenceHash);
    }
  } else if (input.view && input.view !== "chart") {
    params.set("view", input.view);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
