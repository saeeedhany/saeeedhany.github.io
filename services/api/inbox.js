const $ = (id) => document.getElementById(id);
const wide = matchMedia("(min-width: 640px)");
const EMPTY = { waiting: "Nothing waiting.", answered: "Nothing answered yet." };
const BLOG = "https://blog.saeed.cool/";

const state = { tab: "waiting", items: [], key: null, current: null, busy: false, asked: 0, shown: 0, opened: 0 };
const drafts = new Map();
const root = document.documentElement;
root.classList.toggle("alone", window.top === window.self);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

async function get(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status });
  return r.json();
}

async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  return { status: r.status, data };
}

function find(key) {
  return state.items.find((i) => i.key === key) || null;
}

function fillRow(btn, item) {
  btn.replaceChildren();
  btn.dataset.key = item.key;
  if (item.state === "waiting") btn.append(el("span", "dot"));
  const h = el("span", "h");
  const name = el("span", "name", item.name || "someone");
  name.dir = "auto";
  h.append(name);
  h.append(el("span", "kind", item.kind));
  if (item.state === "draft") h.append(el("span", "kind draft", "draft"));
  h.append(el("span", "ago", item.ago));
  const line = el("span", "line", (item.text || "").split("\n")[0]);
  line.dir = item.dir;
  btn.append(h, line);
  btn.setAttribute("aria-current", item.key === state.key ? "true" : "false");
}

function renderList() {
  const rows = $("rows");
  const have = new Map([...rows.children].map((li) => [li.firstChild.dataset.key, li]));
  state.items.forEach((item, i) => {
    let li = have.get(item.key);
    if (!li) {
      li = el("li");
      const btn = el("button", "row");
      btn.type = "button";
      li.append(btn);
    }
    have.delete(item.key);
    fillRow(li.firstChild, item);
    if (rows.children[i] !== li) rows.insertBefore(li, rows.children[i] || null);
  });
  have.forEach((li) => li.remove());
  const empty = state.items.length === 0;
  $("empty").hidden = !empty;
  $("empty").textContent = EMPTY[state.tab];
  $("none").textContent = empty ? EMPTY[state.tab] : "Pick one from the list.";
}

function renderCounts(counts) {
  $("n-waiting").textContent = counts.waiting ? String(counts.waiting) : "";
  $("n-answered").textContent = counts.answered ? String(counts.answered) : "";
  document.title = counts.waiting ? `(${counts.waiting}) inbox` : "inbox";
}

function renderTabs() {
  for (const b of document.querySelectorAll(".tabs button")) {
    b.setAttribute("aria-selected", String(b.dataset.tab === state.tab));
  }
}

function say(text, bad) {
  $("said").textContent = text;
  $("said").classList.toggle("bad", !!bad);
}

function buttons(item) {
  const out = item.state === "published";
  $("go").textContent = out ? "update" : "publish";
  $("save").hidden = out;
  $("down").hidden = !out;
  $("go").disabled = item.kind === "ask" && !$("r").value.trim();
}

async function thread(item, opened) {
  const conv = $("conv");
  conv.replaceChildren();
  $("divider").hidden = true;
  if (item.kind !== "comment") return;
  let rows = [];
  try {
    rows = await get(`/inbox/thread.json?key=${item.key}`);
  } catch {
    return;
  }
  if (opened !== state.opened) return;
  for (const r of rows) {
    const li = el("li");
    const who = el("p", "who");
    const nm = el("b", null, r.name || "someone");
    nm.dir = "auto";
    who.append(nm, ` ${r.at}`);
    const body = el("p", null, r.body);
    body.dir = "auto";
    li.append(who, body);
    if (r.reply) {
      const rep = el("div", "rep");
      const rw = el("p", "who");
      rw.append(el("b", null, "Saeed"));
      const rb = el("p", null, r.reply);
      rb.dir = "auto";
      rep.append(rw, rb);
      li.append(rep);
    }
    conv.append(li);
  }
  $("divider").hidden = rows.length === 0;
  if (rows.length) {
    const s = $("scroll");
    s.scrollTop += $("divider").getBoundingClientRect().top - s.getBoundingClientRect().top - 12;
  }
}

function grow() {
  const r = $("r");
  if (CSS.supports("field-sizing", "content")) return;
  r.style.height = "auto";
  r.style.height = `${r.scrollHeight + 2}px`;
}

function showNone() {
  state.key = null;
  state.current = null;
  state.opened++;
  $("out").setAttribute("href", "/");
  $("open").hidden = true;
  $("none").hidden = false;
  $("inbox").classList.remove("reading");
  for (const b of document.querySelectorAll("#rows .row")) b.setAttribute("aria-current", "false");
  if (location.hash) history.replaceState(null, "", location.pathname);
}

function open(key, opts = {}) {
  const item = find(key);
  if (!item) return showNone();
  state.key = key;
  state.current = item;
  const opened = ++state.opened;
  $("out").setAttribute("href", `/#${key}`);
  for (const b of document.querySelectorAll("#rows .row")) b.setAttribute("aria-current", String(b.dataset.key === key));
  $("none").hidden = true;
  $("open").hidden = false;
  $("inbox").classList.add("reading");
  const src = $("src");
  src.replaceChildren();
  if (item.post) {
    const a = el("a", null, item.title || item.post);
    a.href = `${BLOG}${item.post}/`;
    a.target = "_blank";
    a.rel = "noopener";
    src.append(item.kind === "ask" ? "asked on " : "on ", a, `, ${item.ago}`);
  } else {
    src.append(`asked on saeed.cool, ${item.ago}`);
  }
  $("quote").hidden = !item.quote;
  $("quote").textContent = item.quote || "";
  $("who").textContent = item.name || "someone";
  $("who").dir = "auto";
  $("when").textContent = item.at ? item.at.slice(0, 10) : "";
  $("text").textContent = item.text;
  $("text").dir = item.dir;
  $("text").dataset.key = key;
  $("r").value = drafts.has(key) ? drafts.get(key) : item.reply || "";
  grow();
  $("r").placeholder = item.kind === "ask" ? "Write an answer" : "Write a reply, or publish as it is";
  say("");
  buttons(item);
  $("scroll").scrollTop = 0;
  thread(item, opened);
  if (location.hash !== `#${key}`) history.replaceState(null, "", `#${key}`);
  if (opts.focus) $("r").focus({ preventScroll: true });
}

async function load(tab, quiet) {
  const asked = ++state.asked;
  const data = await get(`/inbox.json?tab=${tab}`);
  if (tab !== state.tab || asked < state.shown) return data;
  state.shown = asked;
  renderCounts(data.counts);
  const keys = (list) => list.map((i) => i.key).join();
  if (quiet && $("list").matches(":hover") && keys(data.items) !== keys(state.items)) {
    state.held = data.items;
    return data;
  }
  state.held = null;
  state.items = data.items;
  renderList();
  return data;
}

function nextAfter(key, before) {
  const i = before.findIndex((x) => x.key === key);
  const rest = state.items;
  if (!rest.length) return null;
  return (rest[Math.min(Math.max(i, 0), rest.length - 1)] || rest[0]).key;
}

async function leave(key) {
  const before = state.items.slice();
  await load(state.tab);
  const next = nextAfter(key, before);
  if (next) open(next);
  else showNone();
}

async function act(action) {
  const item = state.current;
  if (!item || state.busy) return;
  if (action === "delete" && !confirm(`Delete this ${item.kind === "ask" ? "question" : "comment"} for good?`)) return;
  state.busy = true;
  const here = () => state.key === item.key;
  try {
    const res = action === "delete"
      ? await post("/inbox/delete", { key: item.key })
      : await post("/inbox/reply", { key: item.key, reply: $("r").value, action });
    if (res.status === 200 || res.status === 404) drafts.delete(item.key);
    if (!here()) {
      if (res.status === 200 || res.status === 404) await load(state.tab);
      return;
    }
    if (res.status === 404) return await leave(item.key);
    if (res.status !== 200) return say("that did not go through, try again", true);
    if (action === "save") {
      Object.assign(find(item.key) || item, res.data);
      renderList();
      if (here()) {
        buttons(find(item.key) || item);
        say("saved");
      }
      return;
    }
    const stays = action === "publish" && item.state === "published" && state.tab === "answered";
    if (stays || (action === "publish" && res.data.state !== "published")) {
      await load(state.tab);
      if (!here()) return;
      buttons(find(item.key) || Object.assign(item, res.data));
      return say(stays ? "updated" : "it needs an answer first", !stays);
    }
    const before = state.items.slice();
    await load(state.tab);
    if (!here()) return;
    const next = nextAfter(item.key, before);
    if (next) open(next);
    else showNone();
    say({ publish: "published", unpublish: "taken down", delete: "deleted" }[action]);
  } catch {
    if (here()) say("could not reach the inbox, try again", true);
  } finally {
    state.busy = false;
  }
}

async function switchTab(tab, key) {
  state.tab = tab;
  renderTabs();
  await load(tab);
  if (key && find(key)) open(key);
  else if (wide.matches && state.items.length) open(state.items[0].key);
  else showNone();
}

async function fromHash() {
  const key = location.hash.slice(1);
  if (!/^[qc]\d+$/.test(key)) return false;
  if (!find(key)) await load(state.tab);
  if (find(key)) {
    open(key);
    return true;
  }
  const other = state.tab === "waiting" ? "answered" : "waiting";
  const data = await get(`/inbox.json?tab=${other}`);
  if (!data.items.some((i) => i.key === key)) return false;
  await switchTab(other, key);
  return true;
}

async function refresh() {
  if (document.visibilityState !== "visible" || state.busy) return;
  try {
    await load(state.tab, true);
    const item = find(state.key);
    if (item) buttons(item);
  } catch {}
}

document.querySelector(".tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-tab]");
  if (b && b.dataset.tab !== state.tab) switchTab(b.dataset.tab);
});
$("rows").addEventListener("click", (e) => {
  const b = e.target.closest(".row");
  if (b) open(b.dataset.key, { focus: wide.matches });
});
$("list").addEventListener("mouseleave", () => {
  if (!state.held) return;
  state.items = state.held;
  state.held = null;
  renderList();
});
$("back").addEventListener("click", () => {
  const key = state.key;
  $("inbox").classList.remove("reading");
  state.key = null;
  state.current = null;
  history.replaceState(null, "", location.pathname);
  for (const b of document.querySelectorAll("#rows .row")) b.setAttribute("aria-current", "false");
  document.querySelector(`#rows .row[data-key="${key}"]`)?.focus({ preventScroll: true });
});
$("reply").addEventListener("submit", (e) => {
  e.preventDefault();
  act("publish");
});
for (const id of ["save", "down", "del"]) $(id).addEventListener("click", (e) => act(e.currentTarget.dataset.act));
$("r").addEventListener("input", () => {
  if (state.key) drafts.set(state.key, $("r").value);
  grow();
  if (state.current) buttons(state.current);
});
$("r").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    if (!$("go").disabled) act("publish");
  }
});
addEventListener("hashchange", () => fromHash());
document.addEventListener("visibilitychange", refresh);
setInterval(refresh, 10000);

(async () => {
  try {
    await load(state.tab);
  } catch {
    $("empty").hidden = false;
    $("empty").textContent = "The inbox did not answer. It tries again in a moment.";
    return;
  }
  if (!(await fromHash().catch(() => false))) {
    if (wide.matches && state.items.length) open(state.items[0].key);
    else showNone();
  }
})();
