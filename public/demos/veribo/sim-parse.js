// public/sim-parse.js  -  NPDM BOM-simulation parser, shared by the browser
// (file upload) and the server (Run Automation from NPDM).
//
// Input : the JSON of explodeEBOMForSimulationBOM (or any text containing it)
// Output: { model_suffix, plant_code, rows:[...], stats }
//
// Rules:
//   * kept roles: LABEL -> Label page, PRINT -> Manual page, PACK -> Box & Packing
//   * a part without its own role takes the role of its nearest ancestor that
//     HAS a role; kept only if that role is LABEL / PRINT / PACK
//   * ETC = everything under an AAA part (location "AAA"); other roles ignored
//   * Location: level 1 = "LV1", deeper = letter prefix of the level-1 parent
//   * substitutes (dataType "S") are kept as info only (is_sub = true)
//   * Qty = bomQuantity
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SimParse = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const KEEP = { LABEL: 1, PRINT: 1, PACK: 1 };

  function matchBracket(s, start) {
    let depth = 0, inStr = false;
    for (let i = start; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (inStr) { if (c === 92) { i++; continue; } if (c === 34) inStr = false; continue; }
      if (c === 34) { inStr = true; continue; }
      if (c === 91 || c === 123) depth++;
      else if (c === 93 || c === 125) { depth--; if (depth === 0) return i; }
    }
    return -1;
  }
  function extractArrays(text, key) {
    const out = [];
    let from = 0;
    for (;;) {
      const i = text.indexOf(key, from);
      if (i < 0) break;
      from = i + key.length;
      const j = text.indexOf("[", from);
      if (j < 0) break;
      const between = text.slice(from, j);
      if (!/^[\s":\\]*$/.test(between)) continue;
      if (between.indexOf("\\") >= 0) {
        const un = text.slice(j).replace(/\\(["\\\/])/g, "$1");
        const e2 = matchBracket(un, 0);
        if (e2 >= 0) { try { out.push(JSON.parse(un.slice(0, e2 + 1))); } catch (_) { /* not JSON */ } }
        from = j + 1; continue;
      }
      const end = matchBracket(text, j);
      if (end < 0) continue;
      try { out.push(JSON.parse(text.slice(j, end + 1))); } catch (_) { /* not JSON */ }
      from = end + 1;
    }
    return out;
  }
  function deepFind(o, d) {
    d = d || 0;
    if (d > 6 || !o || typeof o !== "object") return null;
    if (Array.isArray(o)) {
      if (o.length && o[0] && typeof o[0] === "object" && "bomLevel" in o[0]) return o;
      for (const x of o) { const f = deepFind(x, d + 1); if (f) return f; }
      return null;
    }
    if (Array.isArray(o.bomExplosionResult)) return o.bomExplosionResult;
    for (const k of Object.keys(o)) { const f = deepFind(o[k], d + 1); if (f) return f; }
    return null;
  }
  function findRowsArray(input) {
    if (input && typeof input === "object") return deepFind(input);
    const text = String(input || "");
    let arrays = extractArrays(text, "bomExplosionResult").filter((a) => Array.isArray(a) && a.length && a[0] && typeof a[0] === "object");
    if (!arrays.length) { try { const f = deepFind(JSON.parse(text)); if (f) arrays = [f]; } catch (_) { /* not plain JSON */ } }
    arrays.sort((a, b) => b.length - a.length);
    return arrays[0] || null;
  }
  function pick(o, paths) {
    for (const p of paths) {
      let v = o;
      for (const k of p.split(".")) v = (v === null || v === undefined) ? v : v[k];
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return null;
  }
  function num(v) { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
  function ownRole(r) {
    let role = String(pick(r, ["outData.role", "objectAttribute.role", "role"]) || "").trim().toUpperCase();
    if (!role) {
      const sim = String(pick(r, ["outData.simulation", "objectAttribute.simulation"]) || "");
      const m = sim.match(/Operation Plan\s+([A-Za-z]+)/);
      if (m) role = m[1].toUpperCase();
    }
    if (role === "PACKING") role = "PACK";
    return role;
  }

  function parse(input) {
    const arr = findRowsArray(input);
    if (!arr) throw new Error("No BOM simulation found. Expected the result of explodeEBOMForSimulationBOM (it contains \"bomExplosionResult\").");
    const stackPath = [], counters = [];
    const recs = arr.filter((r) => r && typeof r === "object").map((r, i) => {
      const lv = Number(pick(r, ["bomLevel", "level"]));
      let uid = String(r.uniqueStr || "").trim();
      if (!uid && Number.isFinite(lv)) {
        counters[lv] = (counters[lv] || 0) + 1; counters.length = lv + 1;
        stackPath[lv] = (lv ? stackPath[lv - 1] + ":" : "") + String(counters[lv]).padStart(5, "0"); stackPath.length = lv + 1;
        uid = stackPath[lv];
      }
      const parent = String(r.uniqueStrParent || "").trim() || uid.split(":").slice(0, -1).join(":");
      return { r, i, lv, uid, parent, own: ownRole(r), isSub: String(r.dataType || "").toUpperCase() === "S",
               name: String(pick(r, ["childNameDisplay", "outData.pp_names", "partNo"]) || "").trim() };
    }).filter((x) => Number.isFinite(x.lv));
    const root = recs.find((x) => x.lv === 0);
    if (!root || !root.name) throw new Error("The model name (level 0) is missing.");
    const model = root.name.split("@")[0].trim();
    const plant = (root.name.split("@")[1] || "").trim();

    const byUid = new Map();
    recs.forEach((x) => { if (!x.isSub && !byUid.has(x.uid)) byUid.set(x.uid, x); });
    const parents = new Set();
    recs.forEach((x) => { if (!x.isSub && x.parent) parents.add(x.parent); });
    const effRole = (x) => {
      if (x.own) return x.own;
      let p = byUid.get(x.parent);
      while (p && p.lv > 0) { if (p.own) return p.own; p = byUid.get(p.parent); }
      return "";
    };
    const level1Of = (x) => {
      let cur = x;
      while (cur && cur.lv > 1) cur = byUid.get(cur.parent);
      return cur && cur.lv === 1 ? cur : null;
    };

    const rows = [];
    const stats = { total: recs.length, kept: 0, LABEL: 0, PRINT: 0, PACK: 0, ETC: 0, substitutes: 0, dup: 0 };
    const seenPn = new Set();
    recs.forEach((x) => {
      if (x.lv < 1 || x.lv > 10) return;
      const role = effRole(x);
      if (!KEEP[role]) return;
      // v3.5: repeated P/N are removed after the loop (see the dedupe below)
      const r = x.r;
      const l1 = level1Of(x);
      const l1pn = l1 ? l1.name.toUpperCase() : "";
      const etc = x.lv > 1 && l1pn.indexOf("AAA") === 0;
      const location = x.lv === 1 ? "LV1" : ((l1pn.match(/^[A-Z]+/) || [""])[0] || "?");
      const simTxt = String(pick(r, ["outData.simulation", "objectAttribute.simulation"]) || "");
      const gm = simTxt.match(/GroupName\s*:\s*(.+)$/);
      rows.push({
        seq: x.i, uid: x.isSub ? x.uid + "#S" : x.uid, level: x.lv, role, etc, part_no: x.name, location,
        qty: num(pick(r, ["bomQuantity", "bomSiteQuantity", "outData.mr_quantity"])),
        supply_type: String(pick(r, ["supplyType", "substituteSupplyType", "outData.mr_supplyType"]) || ""),
        uit: String(pick(r, ["outData.mr_userItemType"]) || ""),
        description: String(pick(r, ["outData.pp_descriptions", "outData.pm_descriptions"]) || ""),
        state: String(pick(r, ["outData.pp_states"]) || ""),
        group_name: gm ? gm[1].trim() : "",
        is_leaf: !x.isSub && !parents.has(x.uid),
        is_sub: x.isSub,
        sub_for: x.isSub ? String(r.substituteFor || "") : "",
        // PM source tags: NPDM record mode (D = shown struck through in NPDM), the auto-generated flag, and the level-1 branch the part sits under
        record_mode: String(r.recordMode || "").trim().slice(0, 8),
        auto_flag: String(pick(r, ["outData.autoFlag", "objectAttribute.autoFlag"]) || "").trim().toUpperCase() === "Y" ? "Y" : "",
        branch: l1 ? l1.name.slice(0, 80) : ""
      });
      stats.kept++;
      if (x.isSub) stats.substitutes++;
      stats[etc ? "ETC" : role]++;
    });
    // v3.5: "*S*" = substitute part (as NPDM shows it). A name that starts with *S* is stored without the
    // prefix and flagged as substitute. One P/N per BOM (substitutes counted separately): when NPDM repeats a
    // P/N, the copy WITH a Supply Type wins over copies without one; otherwise the first copy is kept.
    rows.forEach((x) => {
      if (/^\*S\*/i.test(x.part_no)) { x.part_no = x.part_no.slice(3).trim(); if (!x.is_sub) { x.is_sub = true; x.is_leaf = false; stats.substitutes++; } }
    });
    const groups = new Map();
    rows.forEach((x, i) => {
      const k = x.role + "|" + (x.is_sub ? "S" : "M") + "|" + String(x.part_no).toUpperCase();
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(i);
    });
    const drop = new Set();
    groups.forEach((idx) => {
      if (idx.length < 2) return;
      const keep = idx.find((i) => String(rows[i].supply_type || "").trim() !== "");
      const keepAt = keep === undefined ? idx[0] : keep;
      idx.forEach((i) => { if (i !== keepAt) drop.add(i); });
    });
    const kept = rows.filter((x, i) => {
      if (!drop.has(i)) return true;
      stats.kept--; stats.dup++;
      if (x.is_sub) stats.substitutes--;
      stats[x.etc ? "ETC" : x.role]--;
      return false;
    });
    return { model_suffix: model, plant_code: plant, rows: kept, stats };
  }

  return { parse, findRowsArray, KEEP };
});
