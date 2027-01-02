import pkg from "../../package.json" with { type: "json" };
import { readSettings } from "./config.ts";
import { log } from "./log.ts";
import { createDeckMCP } from "./server.ts";

// A setting that is missing or wrong is for the operator to read.
function start() {
  try {
    return createDeckMCP({ settings: readSettings(process.env), log, version: pkg.version });
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}

const { server, close } = start();
const port = Number(process.env.PORT || 8090);
server.listen(port, process.env.HOST, () => log("listening", { port }));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void close().then(() => process.exit(0)));
}
