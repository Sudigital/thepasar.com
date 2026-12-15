import { useEffect } from "react";

import {
  buildDeepLink,
  type DeepLinkTab,
  type ShareView,
} from "@/lib/deep-link";

export interface ShareUrlState {
  view: ShareView;
  address?: string | null;
  tab?: DeepLinkTab;
  evidenceHash?: string | null;
}

/**
 * Keep the address bar in step with the visible surface, once the shared link
 * the app opened with has been applied.
 */
export function useShareUrl(state: ShareUrlState, enabled: boolean): void {
  const { view, address = null, tab = "overview", evidenceHash = null } = state;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const search = address
      ? buildDeepLink({ address, tab, evidenceHash })
      : buildDeepLink({ view });
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${search}`,
    );
  }, [address, enabled, evidenceHash, tab, view]);
}
