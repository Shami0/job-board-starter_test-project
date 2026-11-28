const list = document.getElementById("jobs");
const savedList = document.getElementById("saved");
const search = document.getElementById("search");
const statusEl = document.getElementById("status");

const state = { jobs: [], saved: [], savedIds: new Set() };

async function api(path, options) {
  const res = await fetch(path, options);
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`);
  return body;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}

function jobLine(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function makeRow(job, action) {
  const li = document.createElement("li");
  const span = document.createElement("span");
  span.textContent = jobLine(job);
  const btn = document.createElement("button");
  btn.dataset.jobId = job.id;
  btn.dataset.action = action;
  if (action === "save") {
    const saved = state.savedIds.has(job.id);
    btn.textContent = saved ? "Saved" : "Save";
    btn.disabled = saved;
  } else {
    btn.textContent = "Remove";
  }
  li.append(span, btn);
  return li;
}

function renderJobs() {
  list.replaceChildren(...state.jobs.map((job) => makeRow(job, "save")));
}

function renderSaved() {
  if (state.saved.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No saved jobs yet.";
    savedList.replaceChildren(li);
    return;
  }
  savedList.replaceChildren(...state.saved.map((job) => makeRow(job, "remove")));
}

function render() {
  renderJobs();
  renderSaved();
}

async function loadJobs(query = search.value) {
  state.jobs = await api(`/api/jobs?q=${encodeURIComponent(query)}`);
  renderJobs();
}

async function loadSaved() {
  state.saved = await api("/api/saved");
  state.savedIds = new Set(state.saved.map((j) => j.id));
  render();
}

async function save(jobId, btn) {
  btn.disabled = true;
  try {
    await api("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    await loadSaved();
    setStatus("Saved.");
  } catch (err) {
    setStatus(err.message, true);
    btn.disabled = false;
  }
}

async function remove(jobId) {
  try {
    await api(`/api/saved/${encodeURIComponent(jobId)}`, { method: "DELETE" });
    await loadSaved();
    setStatus("Removed.");
  } catch (err) {
    setStatus(err.message, true);
  }
}

list.addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) return;
  const btn = e.target.closest("button[data-action='save']");
  if (btn && !btn.disabled) save(btn.dataset.jobId, btn);
});

savedList.addEventListener("click", (e) => {
  if (!(e.target instanceof Element)) return;
  const btn = e.target.closest("button[data-action='remove']");
  if (btn) remove(btn.dataset.jobId);
});

let timer;
search.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    loadJobs().catch((err) => setStatus(err.message, true));
  }, 200);
});

Promise.all([loadJobs(""), loadSaved()]).catch((err) => setStatus(err.message, true));