import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";
import { createSavedStore } from "../lib/savedStore.js";

let dir, savedPath, server, base;

async function start() {
  server = createApp({ savedPath });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
}
async function stop() {
  server.closeAllConnections?.();
  await new Promise((r) => server.close(r));
}
const post = (body, raw) =>
  fetch(`${base}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "saved-"));
  savedPath = join(dir, "data", "saved.json");
  await start();
});
afterEach(async () => {
  await stop();
  await rm(dir, { recursive: true, force: true });
});

test("GET /api/saved starts empty", async () => {
  const res = await fetch(`${base}/api/saved`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
});

test("POST saves a job and GET lists it with full details", async () => {
  const res = await post({ jobId: "j2" });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { jobId: "j2", saved: true, created: true });
  const list = await (await fetch(`${base}/api/saved`)).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].company, "Kite Learning");
});

test("saving the same job twice keeps one copy", async () => {
  assert.equal((await post({ jobId: "j1" })).status, 201);
  const again = await post({ jobId: "j1" });
  assert.equal(again.status, 200);
  assert.equal((await again.json()).created, false);
  assert.equal((await (await fetch(`${base}/api/saved`)).json()).length, 1);
});

test("saved jobs keep the order they were saved in", async () => {
  for (const id of ["j6", "j1", "j3"]) await post({ jobId: id });
  const ids = (await (await fetch(`${base}/api/saved`)).json()).map((j) => j.id);
  assert.deepEqual(ids, ["j6", "j1", "j3"]);
});

test("an unknown job id gets a 404 with a message, and saves nothing", async () => {
  const res = await post({ jobId: "nope" });
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /nope/);
  assert.deepEqual(await (await fetch(`${base}/api/saved`)).json(), []);
});

test("bad POST bodies get a 400, not a crash", async () => {
  for (const body of [{}, { jobId: "" }, { jobId: 7 }, { jobId: null }, null]) {
    const res = await post(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok((await res.json()).error);
  }
  const bad = await post(null, "{not json");
  assert.equal(bad.status, 400);
  const empty = await post(null, "");
  assert.equal(empty.status, 400);
});

test("an oversized body gets a 413", async () => {
  const res = await post(null, JSON.stringify({ jobId: "x".repeat(20_000) }));
  assert.equal(res.status, 413);
});

test("DELETE removes a saved job; deleting again is a 404", async () => {
  await post({ jobId: "j1" });
  await post({ jobId: "j2" });
  const del = await fetch(`${base}/api/saved/j1`, { method: "DELETE" });
  assert.equal(del.status, 204);
  const ids = (await (await fetch(`${base}/api/saved`)).json()).map((j) => j.id);
  assert.deepEqual(ids, ["j2"]);
  const again = await fetch(`${base}/api/saved/j1`, { method: "DELETE" });
  assert.equal(again.status, 404);
  assert.match((await again.json()).error, /j1/);
});

test("wrong methods get 405", async () => {
  assert.equal((await fetch(`${base}/api/saved`, { method: "PUT" })).status, 405);
  assert.equal((await fetch(`${base}/api/saved/j1`, { method: "GET" })).status, 405);
});

test("saved jobs survive a server restart", async () => {
  await post({ jobId: "j4" });
  await stop();
  await start();
  const list = await (await fetch(`${base}/api/saved`)).json();
  assert.deepEqual(list.map((j) => j.id), ["j4"]);
});

test("a saved id whose job was later deleted is left out of the list", async () => {
  await post({ jobId: "j1" });
  const file = JSON.parse(await readFile(savedPath, "utf8"));
  file.jobIds.push("ghost");
  await writeFile(savedPath, JSON.stringify(file));
  const ids = (await (await fetch(`${base}/api/saved`)).json()).map((j) => j.id);
  assert.deepEqual(ids, ["j1"]);
});

test("a corrupt saved file does not crash the API", async () => {
  await post({ jobId: "j1" });
  await writeFile(savedPath, "{{{ broken");
  const res = await fetch(`${base}/api/saved`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
  assert.equal((await post({ jobId: "j2" })).status, 201);
});

test("the page and script are served, and the page has the saved list", async () => {
  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /id="saved"/);
  assert.match(html, /id="status"/);
  assert.equal((await fetch(`${base}/app.js`)).status, 200);
});

test("unknown routes still return JSON 404", async () => {
  const res = await fetch(`${base}/nope`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "Not found" });
});

test("overlapping saves do not lose any", async () => {
  const store = createSavedStore(join(dir, "race.json"));
  await Promise.all(["a", "b", "c", "d", "e", "f"].map((id) => store.add(id)));
  assert.deepEqual((await store.read()).sort(), ["a", "b", "c", "d", "e", "f"]);
});
