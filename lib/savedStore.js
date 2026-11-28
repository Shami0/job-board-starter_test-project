import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { addSaved, removeSaved, normalizeSaved } from "./saved.js";

export const DEFAULT_SAVED_PATH = fileURLToPath(new URL("../data/saved.json", import.meta.url));

/**
 * createSavedStore(path) -> { read, add, remove }
 *
 * Writes go through `rename` (atomic on the same filesystem) and are
 * serialized on `chain` so two overlapping POSTs can't lose an add.
 */
export function createSavedStore(path = DEFAULT_SAVED_PATH) {
  let chain = Promise.resolve();

  async function read() {
    try {
      const raw = await readFile(path, "utf8");
      return normalizeSaved(JSON.parse(raw));
    } catch (err) {
      if (err.code === "ENOENT") return [];
      if (err instanceof SyntaxError) return []; // corrupt file: start clean rather than crash
      throw err;
    }
  }

  async function write(ids) {
    await mkdir(dirname(path), { recursive: true });
    const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify({ jobIds: ids }, null, 2) + "\n", "utf8");
    await rename(tmp, path);
  }

  function mutate(fn) {
    const run = chain.then(async () => {
      const result = fn(await read());
      await write(result.ids);
      return result;
    });
    chain = run.then(() => undefined, () => undefined); // keep the chain alive after a failure
    return run;
  }

  return {
    read,
    add: (jobId) => mutate((ids) => addSaved(ids, jobId)),
    remove: (jobId) => mutate((ids) => removeSaved(ids, jobId)),
  };
}