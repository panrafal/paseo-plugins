import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { Allowances } from "../shared/allowance";
import { listAllowances } from "../shared/contracts";

/** Paseo caches provider allowances for five minutes. */
export function allowanceQuery(hostId: string, read: (input: { refresh: boolean }) => Promise<Allowances>) {
  return { queryKey: ["session-usage-allowances", hostId], queryFn: () => read({ refresh: false }), refetchInterval: 5 * 60_000, staleTime: 60_000 };
}
export function useAllowances(hostId: string) {
  return useQuery(allowanceQuery(hostId, useRpc(listAllowances)));
}

export function useMinuteClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
