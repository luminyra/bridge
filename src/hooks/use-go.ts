import { useCallback } from "react";

// useGo opens an address of bridge's own or of any console's, from inside any
// router: all of them follow the hash.
export function useGo(): (path: string) => void {
  return useCallback((path: string) => {
    window.location.hash = path;
  }, []);
}
