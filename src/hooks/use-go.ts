import { useCallback } from "react";

import { history } from "@/router";

// useGo opens an address of bridge's own or of any console's, from inside any
// router: all of them are on the one history, which asks first where something
// that was typed is not saved.
export function useGo(): (path: string) => void {
  return useCallback((path: string) => history.push(path), []);
}
