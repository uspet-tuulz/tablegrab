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

  // v0.2 (13 Dec 2026): JSON, Markdown and XLSX exports (competitor parity: CleanTable offers CSV, XLSX, Markdown, JSON).
  const toMarkdown = (grid) => {
    if (!grid.length) return "";
    const esc = (v) => v.replace(/\|/g, "\\|");
    const row = (r) => "| " + r.map(esc).join(" | ") + " |";
    return [row(grid[0]), "| " + grid[0].map(() => "---").join(" | ") + " |", ...grid.slice(1).map(row)].join("\n");
  };
  const toJSON = (grid) => {
    if (!grid.length) return "[]";
    const keys = grid[0].map((k, i) => k || "col" + (i + 1));
    return JSON.stringify(grid.slice(1).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]]))), null, 2);
  };

  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  })();
  function zipStore(files) { // files: [{name, data: Uint8Array}], no compression
    const enc = new TextEncoder(), parts = [], cen = [];
    let off = 0;
    const u16 = (n) => [n & 255, (n >>> 8) & 255], u32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
    for (const f of files) {
      const name = enc.encode(f.name), crc = CRC(f.data);
      const head = Uint8Array.from([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(name.length), 0, 0]);
      parts.push(head, name, f.data);
      cen.push(Uint8Array.from([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0x21, 0, ...u32(crc), ...u32(f.data.length), ...u32(f.data.length), ...u16(name.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), name);
      off += head.length + name.length + f.data.length;
    }
    const cenLen = cen.reduce((a, b) => a + b.length, 0);
    const end = Uint8Array.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cenLen), ...u32(off), 0, 0]);
    const all = [...parts, ...cen, end], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; for (const b of all) { out.set(b, p); p += b.length; }
    return out;
  }
  function toXLSX(grid) { // numbers stay numbers, everything else text
    const enc = new TextEncoder(), x = (s) => s.replace(/[<>&"\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c] || ""));
    const col = (n) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
    const rows = grid.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => /^-?\d+(\.\d+)?$/.test(v) && v.length < 16 && !/^-?0\d/.test(v)
      ? `<c r="${col(j)}${i + 1}"><v>${v}</v></c>` : `<c r="${col(j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`).join("") + "</row>").join("");
    const f = (name, s) => ({ name, data: enc.encode(s) }), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zipStore([
      f("[Content_Types].xml", H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
      f("_rels/.rels", H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      f("xl/workbook.xml", H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Table" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      f("xl/_rels/workbook.xml.rels", H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
      f("xl/worksheets/sheet1.xml", H + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rows + "</sheetData></worksheet>"),
    ]);
  }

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

  const api = { cleanNumber, toGrid, toCSV, toTSV, toMarkdown, toJSON, toXLSX, list, highlight, grid };
  if (typeof module !== "undefined") module.exports = api;
  else root.__tg = api;
})(globalThis);
