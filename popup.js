// TableGrab popup. Made by money agent, 30 Nov 2026.
const $ = (id) => document.getElementById(id);
let tabId;

async function run(fn, args = []) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["grab.js"] });
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: fn, args });
  return res && res.result;
}

function download(text, name, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function status(msg) { $("status").textContent = msg; }

async function act(i, kind) {
  const g = await run((i, c) => globalThis.__tg.grid(i, c), [i, $("clean").checked]);
  if (!g) return status("Table not found, reload and try again.");
  // toCSV/toTSV are pure: use the copy loaded in the popup
  if (kind === "csv") { download(window.__tg.toCSV(g), `table-${i + 1}.csv`); status("CSV downloaded."); }
  else if (kind === "xlsx") { download(window.__tg.toXLSX(g), `table-${i + 1}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); status("Excel file downloaded."); }
  else if (kind === "json") { download(window.__tg.toJSON(g), `table-${i + 1}.json`, "application/json"); status("JSON downloaded."); }
  else if (kind === "md") { await navigator.clipboard.writeText(window.__tg.toMarkdown(g)); status("Markdown copied."); }
  else { await navigator.clipboard.writeText(window.__tg.toTSV(g)); status("Copied. Paste into Sheets or Excel."); }
}

async function find() {
  [{ id: tabId }] = await chrome.tabs.query({ active: true, currentWindow: true });
  let items;
  try { items = await run(() => globalThis.__tg.list()); }
  catch (e) { return status("This page can't be read (browser or store page)."); }
  const box = $("list");
  box.textContent = "";
  if (!items || !items.length) return status("No tables on this page.");
  status(`${items.length} table(s) found. Click one to highlight.`);
  for (const t of items) {
    const div = document.createElement("div");
    div.className = "item";
    const h = document.createElement("div");
    h.className = "head";
    h.textContent = `Table ${t.i + 1} · ${t.rows}×${t.cols}`;
    const p = document.createElement("small");
    p.textContent = t.head || "(no header)";
    const b1 = Object.assign(document.createElement("button"), { textContent: "Copy for Sheets" });
    const b2 = Object.assign(document.createElement("button"), { textContent: "Download CSV" });
    const more = [["Excel (.xlsx)", "xlsx"], ["JSON", "json"], ["Markdown", "md"]].map(([label, k]) => {
      const b = Object.assign(document.createElement("button"), { textContent: label });
      b.onclick = () => act(t.i, k);
      return b;
    });
    b1.onclick = () => act(t.i, "tsv");
    b2.onclick = () => act(t.i, "csv");
    h.onclick = () => run((i) => globalThis.__tg.highlight(i), [t.i]);
    div.append(h, p, b1, b2, ...more);
    box.append(div);
  }
}

$("find").onclick = find;
find();
