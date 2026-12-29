// PDF report drawn on a canvas (so Persian text is shaped by the browser), then wrapped in a PDF. No network, no libraries.
const Report = (() => {
  const W = 1240, H = 1754, M = 70, INNER = W - 2 * M;
  const C = {ink:'#1c2230', mute:'#6b7385', gold:'#c8901c', soft:'#f5f6f9', line:'#dfe2e9', good:'#2f9e5b', bad:'#d9503f', blue:'#3578c6', dark:'#151a24'};
  const PALETTE = ['#c8901c','#3578c6','#2f9e5b','#d9503f','#7b5ea7','#1f9e9a','#d97a2b','#8a9a2e','#c4528a','#5b6b84'];
  const n = (v, d = 2) => Number.isFinite(v) ? v.toLocaleString('en-US', {maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : d}) : '—';
  let pages, g, y;

  function text(s, x, yy, {size = 24, color = C.ink, bold = false, align = 'right', max, ltr = false} = {}) {
    g.save();
    g.font = `${bold ? 700 : 400} ${size}px Vazirmatn, sans-serif`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.direction = ltr ? 'ltr' : 'rtl';
    let t = String(s);
    if (max && g.measureText(t).width > max) {
      while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1);
      t += '…';
    }
    g.fillText(t, x, yy); g.restore();
  }
  function box(x, yy, w, h, color, r = 14) {
    g.fillStyle = color; g.beginPath();
    if (g.roundRect) g.roundRect(x, yy, w, h, r); else g.rect(x, yy, w, h);
    g.fill();
  }
  function newPage() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    pages.push(c); y = M;
  }
  const room = h => { if (y + h > H - 100) newPage(); };
  function heading(s, next = 100) {
    room(80 + next); y += 16;
    box(W - M - 8, y, 8, 38, C.gold, 4);
    text(s, W - M - 22, y + 20, {size: 30, bold: true});
    g.fillStyle = C.line; g.fillRect(M, y + 50, INNER, 2);
    y += 70;
  }
  // Right-to-left table. cols: [{title, w (share of width)}]
  function table(cols, rows) {
    const total = cols.reduce((a, c) => a + c.w, 0);
    const line = (cells, head, shade) => {
      if (head || shade) box(M, y, INNER, 46, head ? C.dark : C.soft, 8);
      let x = W - M;
      cols.forEach((c, i) => {
        const w = c.w / total * INNER;
        const cell = cells[i] && typeof cells[i] === 'object' ? cells[i] : {t: cells[i]};
        text(cell.t, i ? x - w / 2 : x - 14, y + 24, {size: 21, bold: head || !!cell.color, color: head ? '#fff' : cell.color || C.ink, align: i ? 'center' : 'right', max: w - 16, ltr: !head && !!c.ltr});
        x -= w;
      });
      y += 46;
    };
    const header = () => line(cols.map(c => c.title), true);
    room(92); header();
    rows.forEach((r, i) => { if (y + 46 > H - 100) { newPage(); header(); } line(r, false, i % 2); });
    y += 16;
  }
  // Horizontal bars, growing from right to left.
  function bars(items, unit) {
    const top = Math.max(...items.map(i => i.value), 1e-9);
    items.forEach((it, i) => {
      room(56);
      text(it.label, W - M, y + 22, {size: 21, max: 330});
      const full = INNER - 350 - 200, w = Math.max(it.value / top * full, 2), right = W - M - 350;
      box(right - full, y + 8, full, 28, C.soft, 8);
      box(right - w, y + 8, w, 28, it.color || PALETTE[i % PALETTE.length], 8);
      text(`${n(it.value)} ${unit}`, M, y + 22, {size: 21, bold: true, align: 'left'});
      y += 52;
    });
    y += 10;
  }
  function donut(items, centre, caption) {
    const sum = items.reduce((a, i) => a + i.value, 0);
    if (!(sum > 0)) return;
    const h = Math.max(360, items.length * 40 + 30);
    room(h);
    const cx = M + 200, cy = y + 180;
    let a = -Math.PI / 2;
    items.forEach((it, i) => {
      const b = a + it.value / sum * Math.PI * 2;
      g.beginPath(); g.arc(cx, cy, 165, a, b); g.arc(cx, cy, 100, b, a, true); g.closePath();
      g.fillStyle = PALETTE[i % PALETTE.length]; g.fill(); a = b;
      const ly = y + 30 + i * 40;
      box(W - M - 22, ly - 11, 22, 22, PALETTE[i % PALETTE.length], 5);
      text(it.label, W - M - 36, ly, {size: 20, max: 450});
      text((it.value / sum * 100).toFixed(1) + '%', W - M - 560, ly, {size: 20, bold: true, ltr: true});
    });
    text(centre, cx, cy - 12, {size: 32, bold: true, align: 'center'});
    text(caption, cx, cy + 26, {size: 19, color: C.mute, align: 'center'});
    y += h;
  }
  // At most nine slices; the rest are added up.
  const slices = list => {
    const s = list.filter(i => i.value > 0).sort((a, b) => b.value - a.value);
    return s.length <= 10 ? s : [...s.slice(0, 9), {label: 'سایر اقلام', value: s.slice(9).reduce((a, i) => a + i.value, 0)}];
  };

  function draw(d) {
    const {res, base, feeds, animal} = d;
    pages = []; newPage();
    box(M, y, INNER, 150, C.dark, 20);
    text('گزارش جیره‌نویسی گاو شیری', W - M - 36, y + 54, {size: 42, bold: true, color: '#fff'});
    text('بر پایه مدل NASEM 2021', W - M - 36, y + 108, {size: 24, color: '#e8b84a'});
    text(d.date, M + 30, y + 108, {size: 22, color: '#c7ccd8', align: 'left'});
    y += 174;

    const cards = [['شیر پیش‌بینی (kg/d)', n(res.Mlk_Prod_comp, 1)], ['ماده خشک (kg/d)', n(res.Eco_DM, 1)], ['هزینه خوراک (تومان)', n(res.Eco_Cost, 0)], ['درآمد منهای خوراک', n(res.Iofc_Pred, 0)]];
    const cw = (INNER - 48) / 4;
    cards.forEach(([t, v], i) => {
      const x = W - M - (i + 1) * cw - i * 16;
      box(x, y, cw, 120, C.soft);
      text(t, x + cw / 2, y + 36, {size: 20, color: C.mute, align: 'center', max: cw - 16});
      text(v, x + cw / 2, y + 82, {size: 34, bold: true, color: C.gold, align: 'center', max: cw - 16, ltr: true});
    });
    y += 136;

    heading('تأمین در برابر نیاز', 220);
    for (const [title, supply, need, unit] of [['انرژی متابولیسمی (ME)', res.An_MEIn, res.Trg_MEuse, 'Mcal/d'], ['پروتئین متابولیسمی (MP)', res.An_MPIn_g, res.An_MPuse_g_Trg, 'g/d']]) {
      if (!(need > 0) || !Number.isFinite(supply)) continue;
      room(100);
      const pct = supply / need * 100;
      const [word, color] = pct < 97 ? ['کمبود', C.bad] : pct > 103 ? ['مازاد', C.blue] : ['متعادل', C.good];
      text(`${title}: ${pct.toFixed(0)}٪ نیاز هدف، ${word}`, W - M, y + 16, {size: 24, bold: true, color});
      text(`تأمین ${n(supply)} از ${n(need)} ${unit}`, M, y + 16, {size: 20, color: C.mute, align: 'left'});
      box(M, y + 42, INNER, 26, C.soft, 13);
      const w = Math.max(Math.min(pct, 150) / 150 * INNER, 8);
      box(W - M - w, y + 42, w, 26, color, 13);
      g.fillStyle = C.ink; g.fillRect(W - M - INNER / 1.5 - 2, y + 34, 4, 42);
      y += 100;
    }

    heading('مقایسه تولید شیر', 260);
    const milk = [['هدف (ورودی)', res.Trg_MilkProd, '#8b93a5'], ['پیش‌بینی مدل', res.Mlk_Prod_comp, C.gold], ['مجاز بر پایه انرژی', res.Mlk_Prod_NEalow, C.blue], ['مجاز بر پایه MP', res.Mlk_Prod_MPalow, C.good]];
    if (base) milk.push(['پیش‌بینی مدل، شاهد', base.Mlk_Prod_comp, '#b9a06a']);
    bars(milk.filter(m => Number.isFinite(m[1])).map(([label, value, color]) => ({label, value: Math.max(value, 0), color})), 'kg');

    heading('ترکیب جیره', 140);
    table([{title: 'خوراک', w: 40, ltr: true}, {title: 'ماده خشک kg', w: 15}, {title: 'وزن تر kg', w: 15}, {title: 'DM ٪', w: 10}, {title: 'قیمت هر kg', w: 15}],
      feeds.map(f => [f.name + (f.custom ? ' *' : ''), n(f.dry, 3), n(f.wet, 3), n(Number(f.dm), 1), f.price === '' || f.price == null ? '—' : n(Number(f.price), 0)]));
    if (feeds.some(f => f.custom)) { text('* خارج از کتابخانه: در محاسبات تغذیه‌ای مدل نیست.', W - M, y, {size: 19, color: C.mute}); y += 30; }
    heading('سهم اقلام از ماده خشک', 380);
    donut(slices(feeds.map(f => ({label: f.name, value: f.dry}))), n(res.Eco_DM, 1), 'kg ماده خشک');
    if (Number.isFinite(res.Eco_Cost) && res.Eco_Cost > 0) {
      heading('سهم اقلام از هزینه خوراک', 380);
      donut(slices(feeds.map(f => ({label: f.name, value: f.wet * Number(f.price)}))), n(res.Eco_Cost, 0), 'تومان در روز');
    }

    const cols = [{title: 'شاخص', w: 52}, {title: 'فعلی', w: 16}];
    if (base) cols.push({title: 'شاهد', w: 16}, {title: 'تغییر', w: 16});
    const section = (title, keys) => {
      const rows = keys.filter(k => Number.isFinite(res[k])).map(k => {
        const r = [d.labels[k], n(res[k])];
        if (base) r.push(n(base[k]), Number.isFinite(base[k]) ? (res[k] > base[k] ? '+' : '') + n(res[k] - base[k]) : '—');
        return r;
      });
      if (rows.length) { heading(title, 140); table(cols, rows); }
    };
    section('انرژی و پروتئین', ['An_MEIn', 'Trg_MEuse', 'An_MPIn_g', 'An_MPuse_g_Trg', 'An_RDPIn_g', 'An_DCADmeq']);
    const dmi = [['ماده خشک واردشده (kg/d)', res.Eco_DM], ['پیش‌بینی NASEM، دام (kg/d)', res.DMI_Pred_Animal], ['پیش‌بینی NASEM، دام و الیاف (kg/d)', res.DMI_Pred_Fiber]].filter(r => Number.isFinite(r[1]));
    if (dmi.length > 1) { heading('مصرف ماده خشک', 140); table([{title: 'شاخص', w: 65}, {title: 'مقدار', w: 35}], dmi.map(([k, v]) => [k, n(v)])); }
    section('اسیدهای آمینه', ['An_IdMetIn', 'Met_pctMP', 'An_IdLysIn', 'Lys_pctMP', 'Lys_Met']);
    section('اقتصاد و بازده', ['Eco_Fat', 'Eco_FE', 'Eco_Cost', 'Eco_CostDM', 'Eco_CostMilk', 'Eco_Price', 'Inc_Pred', 'Iofc_Pred', 'Inc_NE', 'Iofc_NE', 'Inc_MP', 'Iofc_MP', 'Inc_Trg', 'Iofc_Trg']);
    for (const [key, name] of Object.entries(d.reportNames)) {
      for (const t of res.Reports?.[key] || []) {
        heading(t.title, 140);
        const w = 100 / (t.head.length + 1);
        if (t.head[0] === 'خوراک') { table(t.head.map((title, i) => ({title, w: i ? 60 / (t.head.length - 1) : 40, ltr: !i})), t.rows.map(r => r.map(v => v == null ? '—' : typeof v === 'number' ? n(v, 1) : v))); continue; }
        // Same status colours as on screen.
        const shade = {low: C.bad, ok: C.good, high: C.blue};
        const paint = (row, c, shown) => {
          const colour = (t.title === 'موازنه انرژی و پروتئین' && row[0] === 'درصد تأمین نیاز' && c > 0) ? shade[level(row[c])]
            : key === 'r_min' && c === 3 ? shade[level(parseFloat(row[c]))]
            : key === 'r_min' && c === 1 && toxic(row[0], row[1]) ? C.bad : null;
          return colour ? {t: key === 'r_min' && c === 1 ? '⚠ ' + shown : shown, color: colour} : shown;
        };
        table(t.head.map((title, i) => ({title, w: i ? w : w * 2})), t.rows.map(r => r.map((v, c) => paint(r, c, v == null ? '—' : typeof v === 'number' ? n(v) : v))));
      }
    }
    heading('مشخصات دام', 140);
    table([{title: 'مشخصه', w: 65}, {title: 'مقدار', w: 35, ltr: true}], animal);
    room(60);
    text('این گزارش برآورد مدل است و جای قضاوت متخصص تغذیه را نمی‌گیرد.', W - M, y + 24, {size: 19, color: C.mute});
    pages.forEach((c, i) => { g = c.getContext('2d'); text(`صفحه ${i + 1} از ${pages.length}`, W / 2, H - 50, {size: 19, color: C.mute, align: 'center'}); });
    return pages;
  }

  // Minimal PDF: one full-page JPEG per A4 page. Returns base64.
  function toPDF(canvases) {
    const chunks = [], offsets = [];
    let length = 0;
    const put = s => { chunks.push(s); length += s.length; };
    const obj = (id, body) => { offsets[id] = length; put(`${id} 0 obj\n${body}\nendobj\n`); };
    const stream = (dict, data) => `<<${dict} /Length ${data.length}>>\nstream\n${data}\nendstream`;
    put('%PDF-1.4\n');
    obj(1, '<</Type /Catalog /Pages 2 0 R>>');
    obj(2, `<</Type /Pages /Count ${canvases.length} /Kids [${canvases.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
    canvases.forEach((c, i) => {
      const p = 3 + i * 3;
      obj(p, `<</Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources <</XObject <</I ${p + 2} 0 R>>>> /Contents ${p + 1} 0 R>>`);
      obj(p + 1, stream('', 'q 595 0 0 842 0 0 cm /I Do Q'));
      obj(p + 2, stream(`/Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, atob(c.toDataURL('image/jpeg', 0.92).split(',')[1])));
    });
    const xref = length, count = 3 + canvases.length * 3;
    put(`xref\n0 ${count}\n0000000000 65535 f \n` + offsets.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
    put(`trailer\n<</Size ${count} /Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
    return btoa(chunks.join(''));
  }

  function drawRisk(d) {
    pages = []; newPage();
    const color = [C.good, C.gold, '#d97706', C.bad][d.tier];
    box(M, y, INNER, 150, C.dark, 20);
    text('گزارش ارزیابی ریسک', W - M - 36, y + 54, {size: 40, bold: true, color: '#fff'});
    text(d.title, W - M - 36, y + 108, {size: 24, color: '#e8b84a'});
    text(d.date, M + 30, y + 108, {size: 22, color: '#c7ccd8', align: 'left'});
    y += 174;
    const who = [['مزرعه', d.herd.farm], ['گروه', d.herd.group], ['DIM', d.herd.dim], ['تهیه‌کننده', d.herd.by]].filter(r => r[1]);
    if (who.length) { text(who.map(r => r.join(': ')).join('   |   '), W - M, y + 8, {size: 22, max: INNER}); y += 40; }
    if (d.ready) {
      box(M, y, INNER, 130, C.soft);
      text(`${n(d.final, 0)} از 100`, W - M - 30, y + 65, {size: 56, bold: true, color});
      text(d.tierName, W / 2, y + 65, {size: 34, bold: true, color, align: 'center'});
      text(`تکمیل داده‌ها: ${n(d.completeness, 0)}٪`, M + 30, y + 46, {size: 22, align: 'left'});
      if (d.evidence != null) text(`امتیاز شواهد: ${n(d.evidence, 1)} از 10`, M + 30, y + 90, {size: 22, align: 'left'});
      y += 146;
    } else { text('داده کافی برای امتیاز نیست: ' + d.missing.join('، '), W - M, y + 20, {size: 24, color: C.bad, max: INNER}); y += 56; }
    const groups = d.groups.filter(g => g[1] != null);
    if (groups.length) { heading('امتیاز بخش‌ها'); table([{title: 'بخش', w: 60}, {title: 'امتیاز', w: 20}, {title: 'سقف', w: 20}], groups.map(g => [g[0], n(g[1], 1), n(g[2], 0)])); }
    if (d.ready && d.drivers.length) { heading('عوامل اصلی ریسک'); bars(d.drivers.map(x => ({label: x.label, value: x.pts, color})), ''); }
    if (d.inputs.length) { heading('داده‌های واردشده', 140); table([{title: 'عامل', w: 65}, {title: 'مقدار', w: 35}], d.inputs); }
    room(60);
    text('ابزار غربالگری است و جای تشخیص دامپزشک را نمی‌گیرد.', W - M, y + 24, {size: 19, color: C.mute});
    pages.forEach((c, i) => { g = c.getContext('2d'); text(`صفحه ${i + 1} از ${pages.length}`, W / 2, H - 50, {size: 19, color: C.mute, align: 'center'}); });
    return pages;
  }

  const fonts = () => Promise.all(['400 24px Vazirmatn', '700 24px Vazirmatn'].map(f => document.fonts.load(f, 'جیره NASEM')));
  return {
    async buildRisk(data) { await fonts(); return toPDF(drawRisk(data)); },
    async build(data) {
      await Promise.all(['400 24px Vazirmatn', '700 24px Vazirmatn'].map(f => document.fonts.load(f, 'جیره NASEM')));
      return toPDF(draw(data));
    }
  };
})();
