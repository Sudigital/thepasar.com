import { useEffect, useRef, useState } from "react";

import { localChartBrief } from "@/lib/chart-brief";
import type {
  ChartBrief,
  ChartBriefInput,
  ChartBriefMessage,
} from "@/lib/types";

export function useChartBrief({
  infoOpen,
  loadBrief,
  cacheKey,
  timeframe,
  liveDigest,
  buildInput,
}: {
  infoOpen: boolean;
  loadBrief?: (input: ChartBriefInput) => Promise<ChartBrief>;
  cacheKey: string;
  timeframe: string;
  liveDigest: string;
  buildInput: () => ChartBriefInput;
}) {
  const [brief, setBrief] = useState<ChartBrief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [liveMessages, setLiveMessages] = useState<ChartBriefMessage[]>([]);
  const cacheRef = useRef<{
    key: string;
    at: number;
    brief: ChartBrief;
  } | null>(null);
  const digestRef = useRef("");

  useEffect(() => {
    digestRef.current = liveDigest;
  }, [liveDigest]);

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

  useEffect(() => {
    if (!infoOpen) return;
    const timer = setInterval(() => {
      if (!digestRef.current) return;
      setLiveMessages((previous) => [
        ...previous.slice(-4),
        {
          id: `live-${Date.now()}`,
          role: "system",
          stance: "no-action",
          tokenAddress: null,
          title: "Live tick",
          body: digestRef.current,
          actions: [],
        },
      ]);
    }, 20_000);
    return () => clearInterval(timer);
  }, [infoOpen]);

  useEffect(() => {
    setLiveMessages([]);
  }, [timeframe]);

  function refreshBrief() {
    cacheRef.current = null;
    setRefreshCount((value) => value + 1);
  }

  return { brief, loading, error, liveMessages, refreshBrief };
}
