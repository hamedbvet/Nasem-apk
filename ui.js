// Look and layout: theme, text size, bottom navigation, summary strip and status colours. No calculations here.
const ICONS = {diet: '🌾', animal: '🐄', reports: '📊', tools: '🧰'};
const NAV = {
  diet: ['جیره'], animal: ['دام'],
  reports: ['گزارش‌ها', ['results', 'r_diet', 'r_ep', 'r_aa', 'r_fa', 'r_min', 'r_feeds', 'r_env']],
  tools: ['ابزارها', ['risk', 'lib', 'eco', 'about']]
};
// Maximum tolerable levels for cattle, NRC (2005), in the diet dry matter. Sulfur is given there as 0.3–0.5%.
const MINERAL_MAX = {Ca: 1.5, P: 0.7, Mg: 0.6, K: 2, S: 0.4, Na: 1.2, Fe: 500, Mn: 2000, Cu: 40, Zn: 500, I: 50, Se: 5, Co: 25};

const pref = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const setPref = (key, value) => { try { localStorage.setItem(key, value); } catch {} };

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  setPref('nasem-theme', theme);
  const button = document.getElementById('themebtn');
  if (button) button.textContent = theme === 'light' ? '🌙' : '☀️';
  document.getElementById('riskframe')?.contentWindow.setTheme?.(theme);
}
function applySize(size) {
  setPref('nasem-size', size);
  document.documentElement.style.zoom = size;
}

const rationName = () => pref('nasem-name', '');
function setRationName(name) { setPref('nasem-name', name); paintSummary(); }

function paintSummary() {
  const box = document.getElementById('summary');
  if (!box || !py) return;
  let dry = null;
  try { dry = amounts(diet).D; } catch {}
  const show = (v, digits) => Number.isFinite(v) ? v.toLocaleString('en-US', {maximumFractionDigits: digits}) : '—';
  const items = [['ماده خشک kg', show(dry, 1)], ['شیر پیش‌بینی kg', show(current?.Mlk_Prod_comp, 1)], ['هزینه روز (تومان)', show(current?.Eco_Cost, 0)]];
  box.replaceChildren(el('b', rationName() || 'جیره بدون نام'), ...items.map(([label, value]) => {
    const d = el('div'); d.append(el('small', label), el('span', value)); return d;
  }));
}

// Colour for "percent of requirement": short, adequate, or well above.
const level = pct => !Number.isFinite(pct) ? '' : pct < 97 ? 'low' : pct <= 150 ? 'ok' : 'high';
const LEVEL_WORD = {low: 'کمبود', ok: 'کافی', high: 'مازاد زیاد', toxic: 'بالاتر از حد مجاز'};
function toxic(symbol, concentration) {
  return symbol in MINERAL_MAX && parseFloat(concentration) > MINERAL_MAX[symbol];
}
function decorate(key, table, data) {
  if (key === 'r_ep' && data.title === 'موازنه انرژی و پروتئین') {
    data.rows.forEach((row, i) => {
      if (row[0] !== 'درصد تأمین نیاز') return;
      [1, 2].forEach(c => { if (Number.isFinite(row[c])) table.rows[i + 1].cells[c].classList.add(level(row[c])); });
    });
  }
  if (key === 'r_min') {
    data.rows.forEach((row, i) => {
      const cells = table.rows[i + 1].cells, pct = parseFloat(row[4]), over = toxic(row[0], row[1]);
      if (over) { cells[1].classList.add('toxic'); cells[0].append(el('small', '⚠ ' + LEVEL_WORD.toxic)); }
      if (!Number.isFinite(pct)) return;
      const kind = level(pct), meter = el('i');
      meter.className = 'meter ' + kind; meter.style.width = Math.min(pct, 200) / 2 + '%';
      cells[4].classList.add(kind);
      cells[4].append(el('small', LEVEL_WORD[kind]), meter);
    });
  }
}
function legend(key, data) {
  if (data.title.startsWith('NDF مؤثر')) {
    const p = el('p', 'برآورد است و بخشی از مدل NASEM نیست. ضریب هر خوراک را با زدن نام آن در صفحه جیره تغییر دهید.');
    p.className = 'legend'; return p;
  }
  if (key !== 'r_min' || data.title !== 'ویتامین‌ها') return null;
  const p = el('p', 'سبز: ۹۷ تا ۱۵۰٪ نیاز · قرمز: کمبود · آبی: بیش از ۱۵۰٪ · ⚠ غلظت بالاتر از حداکثر قابل تحمل (NRC 2005). رنگ‌ها راهنما هستند.');
  p.className = 'legend'; return p;
}

function setupNavigation() {
  const nav = document.getElementById('nav'), sheet = document.getElementById('menu');
  const close = () => { sheet.hidden = true; };
  for (const [group, [text, tabs]] of Object.entries(NAV)) {
    const b = el('button'); b.type = 'button'; b.dataset.group = group;
    b.append(el('span', ICONS[group]), el('small', text));
    b.onclick = e => {
      e.stopPropagation();
      if (!tabs) { close(); return showTab(group); }
      if (!sheet.hidden && sheet.dataset.group === group) return close();
      sheet.dataset.group = group; sheet.hidden = false;
      sheet.replaceChildren(el('b', text), ...tabs.map(tab => {
        const item = el('button', TABS[tab]); item.type = 'button'; item.dataset.tab = tab;
        if (tab === currentTab) item.setAttribute('aria-current', 'page');
        item.onclick = () => { close(); showTab(tab); };
        return item;
      }));
    };
    nav.append(b);
  }
  document.addEventListener('click', e => { if (!sheet.contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
function markNavigation(tab) {
  for (const b of document.getElementById('nav').children) {
    const [, tabs] = NAV[b.dataset.group];
    b.toggleAttribute('aria-current', tabs ? tabs.includes(tab) : b.dataset.group === tab);
  }
}
function aboutPanel(info) {
  const panel = document.getElementById('about');
  const head = el('div'); head.className = 'brand';
  head.append(document.getElementById('logo').cloneNode(true), el('b', 'جیره‌سنج NASEM'), el('small', 'بر پایه مدل NASEM 2021، بدون نیاز به اینترنت'));
  const size = el('select'); size.id = 'fontsize'; size.setAttribute('aria-label', 'اندازه قلم');
  for (const [v, t] of [['0.9', 'کوچک'], ['1', 'معمولی'], ['1.15', 'بزرگ'], ['1.3', 'خیلی بزرگ']]) { const o = el('option', t); o.value = v; size.append(o); }
  size.value = pref('nasem-size', '1');
  size.onchange = () => applySize(size.value);
  const box = el('div'); box.className = 'panel';
  box.append(head, el('h3', 'اندازه قلم'), size, el('p', info));
  panel.replaceChildren(box);
}
function startUI() {
  applySize(pref('nasem-size', '1'));
  applyTheme(pref('nasem-theme', 'dark'));
  document.getElementById('themebtn').onclick = () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  document.getElementById('rationsbtn').onclick = () => { const p = rationPanel(); p.hidden = !p.hidden; };
}
