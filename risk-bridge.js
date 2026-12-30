// Connects the risk checklist (risk.html, unchanged) to the ration app around it.
(() => {
  const SYNC = 'nasem_risk_synced';
  const app = window.parent;

  const LIGHT = {'--bg': '#f3f4f7', '--surface': '#ffffff', '--surface2': '#eceef3', '--border': '#d5d9e3', '--accent': '#8a5d00', '--text': '#171c2b', '--text-muted': '#566074', '--text-dim': '#8a93a6'};
  window.setTheme = theme => {
    const root = document.documentElement.style;
    for (const [k, v] of Object.entries(LIGHT)) theme === 'light' ? root.setProperty(k, v) : root.removeProperty(k);
    document.documentElement.style.colorScheme = theme === 'light' ? 'light' : 'dark';
  };
  try { window.setTheme(localStorage.getItem('nasem-theme')); } catch {}

  // Copy ration values in. A field typed by hand stays until the ration value itself changes.
  window.applyDiet = (values, note) => {
    let last = {};
    try { last = JSON.parse(localStorage.getItem(SYNC)) || {}; } catch {}
    for (const k of new Set([...Object.keys(last), ...Object.keys(values)])) {
      if (values[k] === last[k]) continue;
      if (values[k] !== undefined) S.raw[k] = values[k];
      else if (S.raw[k] === last[k]) delete S.raw[k];
    }
    localStorage.setItem(SYNC, JSON.stringify(values));
    syncInputs(); update();
    let box = document.getElementById('fromDiet');
    if (!box) {
      box = document.createElement('div'); box.id = 'fromDiet';
      box.style.cssText = 'font-size:11px;color:var(--text-muted);border:1px solid var(--border);border-radius:9px;padding:8px 12px;margin-bottom:10px;line-height:1.8';
      document.getElementById('shared-panel').before(box);
    }
    box.textContent = note;
  };

  // The WebView has no print dialog or downloads, so both go through the app.
  window.doPrint = () => {
    const t = TOOLS.find(x => x.id === S.tab), r = evalTool(t, S.raw);
    const inputs = [];
    r.gs.forEach(g => g.rows.filter(x => x.entered).forEach(x => inputs.push([x.f.label, x.f.kind === 'cat' ? x.f.options[x.value].label : fmtVal(x.value)])));
    app.riskReport({
      title: t.fa, herd: S.herd, ready: r.ready, missing: r.missing, final: r.final, tier: r.tier,
      tierName: TIER_LABELS[r.tier], completeness: r.completeness, evidence: r.ev && r.ev.norm != null ? r.ev.score10 : null,
      groups: r.gs.map(g => [g.g.label, g.entered ? g.points : null, g.g.cap]),
      drivers: r.drivers.filter(d => d.pts > 0).slice(0, 8), inputs
    });
  };
  window.exportJSON = () => app.saveFile(`dairy-risk-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({v: 2, herd: S.herd, raw: S.raw, saved: new Date().toISOString()}, null, 1));
  // Android greys out .json files under a type filter.
  document.addEventListener('DOMContentLoaded', () => document.getElementById('fileImport').removeAttribute('accept'));
})();
