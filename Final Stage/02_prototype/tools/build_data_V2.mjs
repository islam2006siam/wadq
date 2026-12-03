// build_data_V2.mjs — writes app/js/data_V2.js: the squares of the rainfall grid over Jeddah, for the V2 district view.
//
// Nothing is computed here. The squares, their thresholds and the square of each district are copied from
// what analysis/R/14_district.R already wrote:
//   analysis/outputs/district_threshold_grid.csv   one row per CHIRPS cell (0.05 degree), with its threshold
//   analysis/outputs/district_thresholds.csv       the cell each district takes its threshold from
// The script stops if a district's threshold in app/js/data.js differs from the threshold of its square.
//
// Run from Final Stage/02_prototype:   node tools/build_data_V2.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import W from '../engine/wadq_engine.js';

const PROTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(PROTO, '..', '..', 'analysis', 'outputs');
const table = (file) => { const r = W.parseCSV(readFileSync(path.join(OUT, file), 'utf8')); const h = r[0]; return r.slice(1).filter((x) => x.length === h.length).map((x) => Object.fromEntries(h.map((k, j) => [k, x[j]]))); };
const key = (lat, lon) => Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3);

// ---- the squares
const cells = table('district_threshold_grid.csv').map((r) => {
  const land = r.land === 'TRUE';
  return { key: key(r.lat, r.lon), lat: Number(r.lat), lon: Number(r.lon), land, threshold: land ? Number(r.thr_settle) : null };
});
const byKey = Object.fromEntries(cells.map((c) => [c.key, c]));
const lats = [...new Set(cells.map((c) => c.lat))].sort((a, b) => a - b), lons = [...new Set(cells.map((c) => c.lon))].sort((a, b) => a - b);
const step = Math.round((lats[1] - lats[0]) * 1000) / 1000;

// ---- the square of each district, checked three ways
const app = readFileSync(path.join(PROTO, 'app', 'js', 'data.js'), 'utf8');
const shown = JSON.parse(app.slice(app.indexOf('{'), app.lastIndexOf('}') + 1)).districts;
const rows = table('district_thresholds.csv'), home = {}, wrong = [];
for (const r of rows) {
  const k = key(r.cell_lat, r.cell_lon), cell = byKey[k], d = shown.find((x) => x.id === r.district);
  if (!cell || !cell.land) { wrong.push(`${r.district}: its cell ${k} is not a land cell of the grid`); continue; }
  if (!d) { wrong.push(`${r.district}: not among the districts of app/js/data.js`); continue; }
  if (Number(r.thr_settle) !== cell.threshold) wrong.push(`${r.district}: district_thresholds.csv says ${r.thr_settle}, its cell ${k} says ${cell.threshold}`);
  if (d.threshold !== cell.threshold) wrong.push(`${r.district}: app/js/data.js says ${d.threshold}, its cell ${k} says ${cell.threshold}`);
  home[r.district] = k;
}
for (const d of shown) if (!home[d.id]) wrong.push(`${d.id}: in app/js/data.js, with no cell in district_thresholds.csv`);

// ---- the counts the analysis reports for itself
const summary = JSON.parse(readFileSync(path.join(OUT, 'district.json'), 'utf8'));
const land = cells.filter((c) => c.land);
if (cells.length !== summary.cells) wrong.push(`grid has ${cells.length} cells, district.json says ${summary.cells}`);
if (land.length !== summary.land_cells) wrong.push(`grid has ${land.length} land cells, district.json says ${summary.land_cells}`);
if (cells.length !== lats.length * lons.length) wrong.push(`grid is not a full rectangle: ${cells.length} cells for ${lats.length} rows and ${lons.length} columns`);
if (wrong.length) { console.error('data_V2.js not written:\n  ' + wrong.join('\n  ')); process.exit(1); }

const grid = { built: new Date().toISOString().slice(0, 10), source: 'analysis/outputs/district_threshold_grid.csv', step, lats, lons,
               cells: cells.map((c) => ({ key: c.key, lat: c.lat, lon: c.lon, land: c.land, threshold: c.threshold })), home };
const out = '/* data_V2.js — written by tools/build_data_V2.mjs from the analysis outputs. Do not edit by hand. */\nwindow.WADQ_GRID = ' + JSON.stringify(grid) + ';\n';
writeFileSync(path.join(PROTO, 'app', 'js', 'data_V2.js'), out, 'utf8');
const t = land.map((c) => c.threshold);
console.log(`data_V2.js: ${cells.length} squares (${land.length} on land, thresholds ${Math.min(...t)} to ${Math.max(...t)} mm), ${Object.keys(home).length} districts in ${new Set(Object.values(home)).size} squares; ` +
            `every district threshold equals its square's; ${(out.length / 1024).toFixed(1)} KB`);
