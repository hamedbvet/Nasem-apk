// Builds www/: the app plus every dependency, so the APK needs no internet.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {loadPyodide} from 'pyodide';

process.on('uncaughtException', e => { fs.writeSync(1, 'BUILD ERROR: ' + String(e?.message ?? e).slice(-2000) + '\n'); process.exit(1); });

const CDN = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
const FONT = 'https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/';
const norm = n => n.toLowerCase().replace(/[-_.]+/g, '-');
const get = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return Buffer.from(await r.arrayBuffer());
};

fs.rmSync('www', {recursive: true, force: true});
fs.mkdirSync('www/pyodide', {recursive: true});
fs.mkdirSync('www/font', {recursive: true});
for (const f of ['index.html', 'app.js', 'report.js', 'ui.js', 'risk-bridge.js', 'model.py']) fs.copyFileSync(f, 'www/' + f);

// 1. Install the model the same way the web app does.
const py = await loadPyodide();
await py.loadPackage(['micropip', 'numpy', 'pandas']);
await py.runPythonAsync('import micropip\nawait micropip.install("nasem_dairy==1.0.2", deps=False)');
py.runPython(fs.readFileSync('app.js', 'utf8').match(/const STUB = `([\s\S]*?)`;/)[1]);
const tried = new Set();
for (;;) {
  try { py.runPython('import nasem_dairy'); break; }
  catch (e) {
    const name = /No module named '([^'.]+)/.exec(e.message)?.[1];
    if (!name || tried.has(name)) throw e;
    tried.add(name);
    try { await py.loadPackage(name); } catch {}
    try { py.runPython('import ' + name); }
    catch { await py.pyimport('micropip').install(name); }
  }
}

// 2. Smoke test: run the demo ration once. A broken model stops the build.
py.runPython(fs.readFileSync('model.py', 'utf8'));
const demo = JSON.parse(py.globals.get('defaults')());
const res = JSON.parse(py.globals.get('run')(JSON.stringify(demo.diet), '{}'));
if (!Number.isFinite(res.Mlk_Prod_comp)) throw new Error('Demo ration gave no milk prediction');
console.log('Demo milk (kg/d):', res.Mlk_Prod_comp);
console.log('Demo DMI: entered', demo.diet.reduce((a, r) => a + r.kg_user, 0), '| NASEM animal', res.DMI_Pred_Animal, '| animal+fiber', res.DMI_Pred_Fiber);

const rep = res.Reports;
// A report problem is logged, not fatal: the APK is still wanted for trying out.
if (!rep) console.log('REPORTS failed; see the message above');
else {
  console.log('REPORTS', Object.values(rep).flat().length, 'tables');
  console.log('REPORTS missing:', py.runPython('", ".join(MISSING) or "none"'));
}

// 3. Copy the runtime and every installed package.
for (const f of ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip'])
  fs.copyFileSync('node_modules/pyodide/' + f, 'www/pyodide/' + f);
// Start from Pyodide's own lock file; packages that came from PyPI are added by hand.
// (micropip.freeze() fails here because nasem_dairy is installed without its optional dependencies.)
const lock = JSON.parse(fs.readFileSync('node_modules/pyodide/pyodide-lock.json', 'utf8'));
const installed = JSON.parse(py.runPython('import json, importlib.metadata as m\njson.dumps([[d.metadata["Name"], d.version] for d in m.distributions()])'));
const versions = new Map(installed.map(([n, v]) => [norm(n), v]));
const wanted = new Set([...versions.keys(), ...Object.keys(py.loadedPackages).map(norm)]);
const byName = new Map(Object.entries(lock.packages).map(([k, v]) => [norm(k), [k, v]]));
const packages = {};
for (const n of wanted) {
  if (byName.has(n)) {
    const [key, p] = byName.get(n);
    packages[key] = p;
    for (const d of p.depends) wanted.add(norm(d));
  } else if (versions.has(n)) {
    const version = versions.get(n);
    const info = JSON.parse(await get(`https://pypi.org/pypi/${n}/${version}/json`));
    const wheel = info.urls.find(u => u.filename.endsWith('-none-any.whl'));
    if (!wheel) throw new Error('No pure-Python wheel for ' + n + ' ' + version);
    packages[n] = {name: n, version, file_name: wheel.url, depends: [], imports: [], install_dir: 'site', package_type: 'package'};
  }
}
for (const p of Object.values(packages)) {
  const url = new URL(p.file_name, CDN);
  const data = await get(url);
  p.file_name = decodeURIComponent(path.posix.basename(url.pathname));
  p.sha256 = crypto.createHash('sha256').update(data).digest('hex');
  p.depends = p.depends.filter(d => Object.keys(packages).some(k => norm(k) === norm(d)));
  fs.writeFileSync('www/pyodide/' + p.file_name, data);
}
for (const n of ['numpy', 'pandas', 'nasem-dairy'])
  if (!Object.keys(packages).some(k => norm(k) === n)) throw new Error('Package missing from bundle: ' + n);
fs.writeFileSync('www/pyodide/pyodide-lock.json', JSON.stringify({info: lock.info, packages}));

// The risk checklist stays as its author wrote it; font and bridge are added here.
fs.writeFileSync('www/risk.html', fs.readFileSync('risk.html', 'utf8')
  .replace('<style>', '<link rel="stylesheet" href="font/font.css">\n<style>')
  .replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="risk-bridge.js"></script>\n</body>'));

// 4. Font.
let css = (await get(FONT + 'Vazirmatn-font-face.css')).toString();
for (const [, ref] of [...css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)]) {
  const name = path.posix.basename(new URL(ref, FONT).pathname);
  fs.writeFileSync('www/font/' + name, await get(new URL(ref, FONT)));
  css = css.split(ref).join(name);
}
fs.writeFileSync('www/font/font.css', css);

console.log('Bundled packages:', Object.keys(packages).join(', '));
