import assert from "node:assert/strict";
import { test } from "node:test";
import { unzipSync } from "fflate";
import { openDeck } from "./integration.ts";

const shop = "01a2a202-8d43-7a49-bd6d-8588e016ad4d";

test("Beacon searches all four catalogs at the server and resets pagination", async (t) => {
  const reads: URL[] = [];
  const page = await openDeck(t, "beacon", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
    p.on("request", (req) => { const u = new URL(req.url()); if (u.pathname.includes("/api/beacon/")) reads.push(u); });
  });
  const base = page.url().split("#")[0];
  const cases = [
    ["beacon", "campaigns", "Campaigns", "campaign-105", "书展活动 105"],
    ["beacon/sources", "channels", "Channels", "合作渠道 105", "合作渠道 105"],
    ["beacon/sources", "placements", "Placements", "placement-105", "展台 105"],
    ["beacon/links", "links", "Short links", "BOOK-105", "书展海报 105"],
  ];
  for (const [path, kind, label, term, name] of cases) {
    await page.goto(base + "#/" + path);
    const section = page.getByRole("region", { name: label, exact: true });
    await section.getByRole("listitem").first().waitFor();
    assert.equal(await section.getByRole("listitem").count(), 20, kind);
    assert.equal(await section.getByText(name, { exact: true }).count(), 0);
    const nextPage = page.waitForRequest(r => { const u = new URL(r.url()); return u.pathname.endsWith("/catalog") && u.searchParams.get("kind") === kind && !!u.searchParams.get("cursor"); });
    await section.getByRole("button", { name: /^Next/ }).click(); await nextPage;
    const input = section.getByRole("searchbox");
    await input.fill(term); await input.press("Enter");
    await section.getByText(name, { exact: true }).first().waitFor();
    assert.equal(await section.getByRole("listitem").count(), 1);
    assert.ok(reads.some(u => u.pathname.endsWith("/catalog") && u.searchParams.get("kind") === kind && u.searchParams.get("q")?.toLowerCase() === term.toLowerCase() && !u.searchParams.get("cursor")), kind);
    await input.fill(""); await input.press("Enter");
    await section.getByText(name, { exact: true }).first().waitFor({state:"hidden"});
  }
  assert.equal(reads.some(u => u.pathname.endsWith("/state")), false, "No full catalog download");
});

test("Beacon exports eligible links beyond the visible page and respects the active search", async (t) => {
  const reads: URL[] = [];
  const page = await openDeck(t, "beacon/links", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
    p.on("request", r => { const u = new URL(r.url()); if (u.pathname.endsWith("/catalog")) reads.push(u); });
  });
  const section = page.getByRole("region", { name: "Short links", exact: true });
  const zip = async (count: number) => {
    const ready = page.waitForEvent("download");
    await section.getByRole("button", { name: "ZIP (" + count + ")", exact: true }).click();
    const file = await ready, stream = await file.createReadStream();
    assert.ok(stream); const chunks: Buffer[] = []; for await (const chunk of stream) chunks.push(chunk);
    return Object.keys(unzipSync(Buffer.concat(chunks)));
  };
  const all = await zip(105);
  assert.equal(all.length, 105);
  assert.ok(all.some(n => n.endsWith("book-105.svg")));
  assert.ok(!all.some(n => n.endsWith("book-104.svg")), "paused links excluded");
  assert.ok(reads.some(u => u.searchParams.get("active") === "true" && u.searchParams.get("cursor")));
  const input = section.getByRole("searchbox"); await input.fill("book-105");await input.press("Enter");
  const filtered = await zip(1);assert.equal(filtered.length, 1);assert.ok(filtered[0].endsWith("book-105.svg"));
});


test("Beacon filters links by a channel beyond the first page and shows its related records", async (t) => {
  const page = await openDeck(t, "beacon/links", async (p) => {
    await p.addInitScript((id) => localStorage.setItem("deck.app", id), shop);
  });
  const section = page.getByRole("region", { name: "Short links", exact: true });
  const channel = section.getByRole("combobox", { name: "Channel", exact: true });
  await channel.click();
  await channel.fill("channel-105");
  const filtered = page.waitForRequest((r) => {
    const u = new URL(r.url());
    return u.pathname.endsWith("/catalog") && u.searchParams.get("kind") === "links" && u.searchParams.get("channel") === "channel-105" && !u.searchParams.has("cursor");
  });
  await page.getByRole("option", { name: "合作渠道 105", exact: true }).click();
  await filtered;
  const row = section.getByRole("listitem").filter({ hasText: "书展海报 105" });
  await row.waitFor();
  assert.equal(await section.getByRole("listitem").count(), 1);
  for (const related of ["合作渠道 105", "展台 105", "书展活动 105"]) assert.ok((await row.innerText()).includes(related));
});
