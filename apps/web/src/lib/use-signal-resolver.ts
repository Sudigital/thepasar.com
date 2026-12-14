import { useRef } from "react";

import { createSignalResolver, type SignalResolver } from "@/lib/token-signal";

export function useSignalResolver(): SignalResolver {
  const resolver = useRef<SignalResolver | null>(null);
  if (resolver.current === null) {
    resolver.current = createSignalResolver();
  }
  return resolver.current;
}
