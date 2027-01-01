import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const deckRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = resolve(deckRoot, "..");
const services = [
  "atoll",
  "beacon",
  "bell",
  "berth",
  "coffer",
  "crate",
  "lark",
  "mast",
  "murmur",
  "pier",
  "till",
  "ward",
  "weir",
];

function runPnpm(args, cwd) {
  execFileSync("pnpm", args, {
    cwd,
    stdio: "inherit",
  });
}

function replaceWithLocalLink(service, root) {
  const destination = join(deckRoot, "node_modules", "@luminyra", service);
  mkdirSync(dirname(destination), { recursive: true });
  if (existsSync(destination) || (() => {
    try {
      lstatSync(destination);
      return true;
    } catch {
      return false;
    }
  })()) {
    rmSync(destination, { force: true, recursive: true });
  }
  symlinkSync(relative(dirname(destination), root), destination, "dir");
}

function removeLocalLink(service) {
  const destination = join(deckRoot, "node_modules", "@luminyra", service);
  try {
    if (lstatSync(destination).isSymbolicLink()) {
      unlinkSync(destination);
    }
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
}

function sdkPath(service) {
  return join(workspaceRoot, service, "sdk", "typescript");
}

function packageName(service) {
  return `@luminyra/${service}`;
}

function readSdkPackage(service) {
  const root = sdkPath(service);
  const packageFile = join(root, "package.json");
  if (!existsSync(packageFile)) {
    throw new Error(`找不到 ${service} 的 SDK：${packageFile}`);
  }

  const manifest = JSON.parse(readFileSync(packageFile, "utf8"));
  const expectedName = packageName(service);
  if (manifest.name !== expectedName) {
    throw new Error(`${packageFile} 的包名应为 ${expectedName}，实际为 ${manifest.name ?? "未设置"}`);
  }

  return { manifest, root };
}

function linkLocalSdks() {
  const sdks = services.map((service) => ({ service, ...readSdkPackage(service) }));

  for (const { service, root } of sdks) {
    console.log(`链接本地 SDK：${packageName(service)}`);
    replaceWithLocalLink(service, root);
  }

  const missingBuilds = sdks
    .filter(({ manifest, root }) => manifest.exports?.["."]?.import?.includes("dist/") && !existsSync(join(root, "dist")))
    .map(({ service }) => service);

  console.log(`\n已将 ${sdks.length} 个 SDK 链接到当前 Deck。`);
  if (missingBuilds.length > 0) {
    console.log(`以下 SDK 尚未生成 dist，请先构建后再启动 Deck：${missingBuilds.join(", ")}`);
    console.log("示例：pnpm --dir ../atoll/sdk/typescript build");
  }
  console.log("恢复远程 SDK：pnpm sdk:remote");
}

function restoreRemoteSdks() {
  for (const service of services) {
    removeLocalLink(service);
  }
  console.log("重新安装 npm 上的 SDK…");
  runPnpm(["install", "--force"], deckRoot);
  console.log("已恢复 npm 上发布的 SDK。");
}

const command = process.argv[2];
if (command === "local") {
  linkLocalSdks();
} else if (command === "remote") {
  restoreRemoteSdks();
} else {
  console.error("用法：node scripts/local-platform-sdks.mjs <local|remote>");
  process.exitCode = 1;
}
