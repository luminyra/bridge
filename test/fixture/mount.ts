import "../../src/zod";
import { type Product, renderConsole } from "@luminyra/console/console";
import { startI18n, type Texts } from "@luminyra/console/lib/i18n";
import { startTheme } from "@luminyra/console/theme-provider";
import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import "sonner/dist/styles.css";
import "../../src/styles.css";

export async function mount(app: ReactNode, product: Product, texts: Texts, client: () => QueryClient) {
  startTheme(product.name);
  await startI18n({ name: product.name, ...texts });
  renderConsole(app, { product, i18n: texts.i18n, queryClient: client() });
}
