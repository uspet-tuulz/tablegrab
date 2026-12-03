// TableGrab core. Made by money agent, 30 Nov 2026 (worker draft rejected, rewritten), idea ext-table-to-sheets.
// Injected into the page (defines globalThis.__tg) and loadable in node for tests.
(function (root) {
  function cleanNumber(v) {
    const s = v.replace(/[\s ]/g, "").replace(/^[€$£]|[€$£%]$/g, "");
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return s.replace(/\./g, "").replace(",", "."); // 1.234,5
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return s.replace(/,/g, ""); // 1,234.5
    if (/^-?\d+,\d+$/.test(s)) return s.replace(",", "."); // 12,5
    if (/^-?\d+(\.\d+)?$/.test(s)) return s;
    return v;
  }

  // rows: array of arrays of {text, colSpan, rowSpan}. Returns a rectangular grid of strings.
  function toGrid(rows, clean) {
    const grid = [];
    rows.forEach((cells, r) => {
      grid[r] = grid[r] || [];
      let c = 0;
      cells.forEach((cell) => {
        while (grid[r][c] !== undefined) c++;
        let v = (cell.text || "").replace(/\s+/g, " ").trim();
        if (clean) v = cleanNumber(v);
        const cs = Math.max(1, cell.colSpan || 1), rs = Math.max(1, cell.rowSpan || 1);
        for (let i = 0; i < rs; i++) {
          grid[r + i] = grid[r + i] || [];
          for (let j = 0; j < cs; j++) grid[r + i][c + j] = v;
        }
        c += cs;
      });
    });
    const w = Math.max(0, ...grid.map((g) => g.length));
    return grid.map((g) => Array.from({ length: w }, (_, i) => (g[i] === undefined ? "" : g[i])));
  }

  function csvField(v) {
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  const toCSV = (grid) => "﻿" + grid.map((r) => r.map(csvField).join(",")).join("\r\n");
  const toTSV = (grid) => grid.map((r) => r.map((v) => v.replace(/[\t\r\n]/g, " ")).join("\t")).join("\n");

  // ---- page side ----
  function tables() {
    return Array.from(document.querySelectorAll("table, [role=grid]"));
  }
  function readRows(t) {
    const trs = t.matches("table") ? Array.from(t.rows) : Array.from(t.querySelectorAll("[role=row]"));
    return trs.map((tr) =>
      Array.from(tr.matches("tr") ? tr.cells : tr.querySelectorAll("[role=gridcell],[role=columnheader],[role=rowheader]")).map((td) => ({
        text: td.innerText, colSpan: td.colSpan, rowSpan: td.rowSpan,
      }))
    );
  }
  function list() {
    return tables().map((t, i) => {
      const g = toGrid(readRows(t), false);
      return { i, rows: g.length, cols: g[0] ? g[0].length : 0, head: (g[0] || []).join(" | ").slice(0, 80) };
    }).filter((x) => x.rows > 0);
  }
  function highlight(i) {
    tables().forEach((t) => (t.style.outline = ""));
    const t = tables()[i];
    if (t) { t.style.outline = "3px solid #1dbf73"; t.scrollIntoView({ block: "center", behavior: "smooth" }); }
  }
  function grid(i, clean) {
    return toGrid(readRows(tables()[i]), clean);
  }

  const api = { cleanNumber, toGrid, toCSV, toTSV, list, highlight, grid };
  if (typeof module !== "undefined") module.exports = api;
  else root.__tg = api;
})(globalThis);
