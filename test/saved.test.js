import { test } from "node:test";
import assert from "node:assert/strict";
import { addSaved, removeSaved, joinSaved, normalizeSaved, isValidJobId } from "../lib/saved.js";

test("isValidJobId accepts only non-empty strings", () => {
  assert.equal(isValidJobId("j1"), true);
  for (const bad of ["", "   ", null, undefined, 5, {}, []]) assert.equal(isValidJobId(bad), false);
});

test("addSaved appends once and never mutates the input", () => {
  const input = ["j1"];
  const first = addSaved(input, "j2");
  assert.deepEqual(first, { ids: ["j1", "j2"], added: true });
  assert.deepEqual(input, ["j1"]);
  assert.deepEqual(addSaved(first.ids, "j2"), { ids: ["j1", "j2"], added: false });
  assert.deepEqual(addSaved(undefined, "j1"), { ids: ["j1"], added: true });
});

test("removeSaved removes, and reports when there was nothing to remove", () => {
  assert.deepEqual(removeSaved(["j1", "j2"], "j1"), { ids: ["j2"], removed: true });
  assert.deepEqual(removeSaved(["j1"], "zz"), { ids: ["j1"], removed: false });
});

test("joinSaved keeps save order and drops ids with no job", () => {
  const jobs = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual(joinSaved(["c", "gone", "a"], jobs).map((j) => j.id), ["c", "a"]);
});

test("normalizeSaved tolerates bad data on disk", () => {
  assert.deepEqual(normalizeSaved({ jobIds: ["a", "a", "", 3, "b"] }), ["a", "b"]);
  assert.deepEqual(normalizeSaved(["a"]), ["a"]);
  for (const bad of [null, 42, "x", {}, { jobIds: "a" }]) assert.deepEqual(normalizeSaved(bad), []);
});
