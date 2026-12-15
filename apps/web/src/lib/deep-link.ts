import { isValidMint } from "@/lib/mints";

export type DeepLinkTab = "overview" | "safety";

export type DeepLinkResult =
  | { kind: "none" }
  | { kind: "invalid"; message: string }
  | { kind: "ok"; address: string; tab: DeepLinkTab };

export function parseDeepLink(search: string): DeepLinkResult {
  const params = new URLSearchParams(search);
  const raw = params.get("token");
  if (!raw) {
    return { kind: "none" };
  }
  const token = raw.trim();
  if (!isValidMint(token)) {
    return {
      kind: "invalid",
      message: "That token link is not a valid Solana mint.",
    };
  }
  return {
    kind: "ok",
    address: token,
    tab: params.get("view") === "safety" ? "safety" : "overview",
  };
}
