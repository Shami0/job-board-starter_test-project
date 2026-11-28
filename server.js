// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { loadJobs, searchJobs, findJob } from "./lib/jobs.js";
import { isValidJobId, joinSaved } from "./lib/saved.js";
import { createSavedStore } from "./lib/savedStore.js";

const PORT = Number(process.env.PORT ?? 3000);
const SAVED_PREFIX = "/api/saved";

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readJsonBody(req, limit = 10_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      if (tooLarge) return; // keep draining so the 413 can be sent
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        return reject(Object.assign(new Error("Body too large"), { status: 413 }));
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) return;
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve(null);
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Invalid JSON body"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function savedIdFromPath(pathname) {
  if (!pathname.startsWith(`${SAVED_PREFIX}/`)) return null;
  const raw = pathname.slice(SAVED_PREFIX.length + 1);
  if (!raw || raw.includes("/")) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function createApp({ savedPath } = {}) {
  const store = createSavedStore(savedPath);

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      // --- existing jobs API ---
      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs();
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      // --- saved jobs collection ---
      if (url.pathname === SAVED_PREFIX) {
        if (req.method === "GET") {
          const [jobs, ids] = await Promise.all([loadJobs(), store.read()]);
          return sendJson(res, 200, joinSaved(ids, jobs));
        }
        if (req.method === "POST") {
          let body;
          try {
            body = await readJsonBody(req);
          } catch (err) {
            return sendJson(res, err.status ?? 400, { error: err.message });
          }
          const jobId = body?.jobId;
          if (!isValidJobId(jobId)) {
            return sendJson(res, 400, { error: "jobId must be a non-empty string" });
          }
          const jobs = await loadJobs();
          if (!findJob(jobs, jobId)) {
            return sendJson(res, 404, { error: `No job with id ${jobId}` });
          }
          const { added } = await store.add(jobId);
          return sendJson(res, added ? 201 : 200, { jobId, saved: true, created: added });
        }
        res.writeHead(405, { allow: "GET, POST" });
        return res.end();
      }

      // --- saved jobs item ---
      const deleteId = savedIdFromPath(url.pathname);
      if (deleteId !== null) {
        if (req.method !== "DELETE") {
          res.writeHead(405, { allow: "DELETE" });
          return res.end();
        }
        const { removed } = await store.remove(deleteId);
        if (!removed) {
          return sendJson(res, 404, { error: `Job ${deleteId} is not saved` });
        }
        res.writeHead(204);
        return res.end(); // 204: no body, so not sendJson
      }

      // --- static files ---
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
