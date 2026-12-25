import type { ServerResponse } from "node:http";
import type { Connect } from "vite";

// ward's admin API, as much of it as bridge asks for itself, with made-up
// apps and people. It gives way to the mock of ward's console once bridge has
// that console.

const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
export const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";
export const notes = "01a2a202-8d51-76f5-a2d8-edf9261bb394";
export const studio = "01a2a202-8d5b-7f81-9894-74224bdb64fe";
const app = (appId: string, name: string, days: number, poolId = appId) => ({ appId, name, createTime: at(days), poolId, iconUrl: "" });
const apps = [app(shop, "山隅书店", 212), app(notes, "Fieldnotes", 198, shop), app(studio, "拾光影像工作室", 164)];

const uid = (n: number) => `01a2a202-8db2-72e1-b280-${(0x2527dc3780 + n * 7919).toString(16).padStart(12, "0")}`;
// buyer is the one whom till's made-up books are about.
export const buyer = uid(0);
const people = [
  ["周砚秋", "yanqiu.zhou@example.com", "zhouyanqiu", "+8613800138001", 288, false, true],
  ["Marguerite Delacroix-Fontaine", "marguerite.delacroix-fontaine@research.example.org", "marguerite", "", 253, false, true],
  ["Oluwaseun Adebayo", "seun.adebayo@example.com", "seun", "", 190, true, false],
  ["", "", "night_reader_42", "", 91, false, false],
] as const;
const users = people.map(([displayName, email, username, phone, days, disabled, emailVerified], i) => ({ userId: uid(i), displayName, email, emailVerified, username, phone, phoneVerified: !!phone, disabled, createTime: at(days) }));

// open is what ward tells anyone: the names and the icons of apps.
const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0f766e"/><path d="M12 20l18 5v24l-18-5zM52 20l-18 5v24l18-5z" fill="#fff"/></svg>';
export const open: Connect.NextHandleFunction = (req, res, next) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (url.pathname === "/oauth2/apps") return json(res, { apps: apps.filter((a) => url.searchParams.getAll("app_id").includes(a.appId)).map((a) => ({ app_id: a.appId, name: a.name, icon_url: a.appId === shop ? `${url.origin}/oauth2/apps/${shop}/icon/look/128.png` : "" })) });
  if (url.pathname.startsWith(`/oauth2/apps/${shop}/icon/`)) return void res.writeHead(200, { "Content-Type": "image/svg+xml" }).end(icon);
  next();
};

const json = (res: ServerResponse, v: unknown, status = 200) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(v));
};

export const api: Connect.NextHandleFunction = (req, res, next) => {
  const url = new URL(req.url ?? "/", "http://look");
  const [, state, path] = /^(?:\/look-(\w+))?(\/v1\/.*)$/.exec(decodeURIComponent(url.pathname)) ?? [];
  if (!path) return next();
  if (state === "denied") return json(res, { message: "no role" }, 403);
  if (path === "/v1/me") return json(res, users[0]);
  if (state === "slow") return;
  if (state === "error") return json(res, { message: "internal" }, 500);
  if (path === "/v1/apps") return json(res, { apps: apps.map((a) => (a.appId === shop ? { ...a, iconUrl: `http://${req.headers.host}/oauth2/apps/${shop}/icon/look/128.png` } : a)) });
  const [, of, id] = /^\/v1\/apps\/([^/]+)\/users(?:\/(.+))?$/.exec(path) ?? [];
  const here = of === studio ? [] : users;
  const asked = (url.searchParams.get("identifier") ?? "").toLowerCase();
  if (id) {
    const u = here.find((u) => u.userId === id);
    return u ? json(res, u) : json(res, { message: "not found" }, 404);
  }
  if (of) return json(res, { users: here.filter((u) => [u.email, u.username, u.phone].some((x) => x && x.toLowerCase() === asked)) });
  json(res, { message: "not found" }, 404);
};
