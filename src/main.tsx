import "./zod";
import { renderConsole } from "@luminyra/console/console";
import { startI18n } from "@luminyra/console/lib/i18n";
import { type ConsoleMutationMeta, createQueryClient } from "@luminyra/console/lib/query";
import { removeLegacyHistory } from "@luminyra/console/lib/recent";
import { startTheme } from "@luminyra/console/theme-provider";

import { App, expireSession } from "./app";
import { i18n } from "./lib/text";
import en from "./locales/en.json";
import zh from "./locales/zh.json";
import { names } from "./places";
import "sonner/dist/styles.css";
import "./styles.css";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: ConsoleMutationMeta;
  }
}

removeLegacyHistory(["deck", ...names]);
startTheme("deck");
// The active language is loaded before the first render, so no raw keys
// show while its chunk arrives.
await startI18n({ name: "deck", i18n, en, zh: async () => ({ default: zh }) });
renderConsole(<App />, {
  product: {
    name: "deck",
    logo: "https://images.luminyra.dev/luminyra/assets/sha256/d9cc8a9294f58186cccb2f5b42473c04b56ea1a350d6fb7d9f4ecac83239def7.webp",
    cover: "https://images.luminyra.dev/luminyra/assets/sha256/cbc0bc7bb9d4354ab32cc2d1dbfba3951aa97a664a87cc99e83c80b106975913.webp?v=1",
  },
  i18n,
  queryClient: createQueryClient({ onExpired: expireSession }),
});
