import { useEffect, useRef, useState } from "react";

import { localChartBrief } from "@/lib/chart-brief";
import type {
  ChartBrief,
  ChartBriefInput,
} from "@/lib/types";

export function useChartBrief({
  infoOpen,
  loadBrief,
  cacheKey,
  buildInput,
}: {
  infoOpen: boolean;
  loadBrief?: (input: ChartBriefInput) => Promise<ChartBrief>;
  cacheKey: string;
  buildInput: () => ChartBriefInput;
}) {
  const [brief, setBrief] = useState<ChartBrief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const cacheRef = useRef<{
    key: string;
    at: number;
    brief: ChartBrief;
  } | null>(null);

  useEffect(() => {
    if (!infoOpen || !loadBrief) {
      return;
    }
    const input = buildInput();
    if (input.tokens.length === 0) {
      return;
    }
    const cached = cacheRef.current;
    if (cached && cached.key === cacheKey && Date.now() - cached.at < 60_000) {
      setBrief(cached.brief);
      setLoading(false);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void loadBrief(input)
      .then((result) => {
        if (!active) return;
        cacheRef.current = {
          key: cacheKey,
          at: Date.now(),
          brief: result,
        };
        setBrief(result);
      })
      .catch(() => {
        if (!active) return;
        setBrief(localChartBrief(input));
        setError(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [infoOpen, cacheKey, refreshCount, loadBrief]);

  function refreshBrief() {
    cacheRef.current = null;
    setRefreshCount((value) => value + 1);
  }

  return { brief, loading, error, refreshBrief };
}
