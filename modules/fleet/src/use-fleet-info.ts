import { useQuery, useQueryClient } from "@tanstack/react-query";
import { takeProbe } from "@/context/services";
import type { Fleet, Info } from "./api";

// All Fleet pages share the same node inventory and reuse the access probe on arrival.
export function useFleetInfo(fleet: Fleet) {
  const deck = useQueryClient();
  return useQuery({ queryKey: ["info"], refetchInterval: 5000,
    queryFn: ({ signal }) => takeProbe<Info>(deck, "fleet", "/api/info") ?? fleet.request<Info>("info", "GET", undefined, signal),
  }, fleet.client);
}
