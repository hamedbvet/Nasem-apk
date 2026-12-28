const $ = id => document.getElementById(id);
const LABELS = {Mlk_Prod_comp:'تولید شیر پیش‌بینی‌شده (kg)',Mlk_Prod_MPalow:'شیر مجاز بر پایه MP (kg)',Mlk_Prod_NEalow:'شیر مجاز بر پایه انرژی (kg)',An_MEIn:'ME دریافتی (Mcal/d)',Trg_MEuse:'ME مورد نیاز هدف (Mcal/d)',An_MPIn_g:'MP دریافتی (g/d)',An_MPuse_g_Trg:'MP مورد نیاز هدف (g/d)',An_RDPIn_g:'RDP دریافتی (g/d)',An_DCADmeq:'DCAD (meq)'};
for (const [aa, fa] of [['Met', 'متیونین'], ['Lys', 'لیزین']]) Object.assign(LABELS, {
  [`Dt_${aa}In`]: `کل ${fa} خورده‌شده (g/d)`,
  [`Dt_${aa}RUPIn`]: `${fa} همراه RUP (g/d)`,
  [`Dt_Id${aa}RUPIn`]: `${fa} قابل‌هضم از RUP (g/d)`,
  [`An_Id${aa}In`]: `کل ${fa} قابل‌هضم (g/d)`,
  [`${aa}_pctMP`]: `${fa} قابل‌هضم (درصد از MP)`
});
LABELS.Lys_Met = 'نسبت لیزین به متیونین قابل‌هضم';
const VARS = {...LABELS, DtMetRUP_DtMet: 'سهم متیونین RUP از کل متیونین خوراک', DtLysRUP_DtLys: 'سهم لیزین RUP از کل لیزین خوراک', Body_Met_TP: 'درصد متیونین در پروتئین بدن', Body_Lys_TP: 'درصد لیزین در پروتئین بدن', EndMetProf: 'درصد متیونین در پروتئین اندوژنوس', EndLysProf: 'درصد لیزین در پروتئین اندوژنوس'};
const pretty = v => v === 'pd.Series' ? 'به تفکیک خوراک' : (v.trim() !== '' && !isNaN(v) ? String(Math.round(Number(v) * 1000) / 1000) : v);
// Persian names for model variables. Exact names first, otherwise built from the parts of the code.
const ANIMAL_FA = {An_Parity_rl:'شکم زایش گله (۱ = همه اول‌زا، ۲ = همه چندزا)', Trg_MilkProd:'تولید شیر هدف (kg/d)', An_BW:'وزن بدن (kg)', An_BCS:'نمره وضعیت بدنی', An_LactDay:'روز شیردهی', Trg_MilkFatp:'چربی شیر (٪)', Trg_MilkTPp:'پروتئین حقیقی شیر (٪)', Trg_MilkLacp:'لاکتوز شیر (٪)', DMI:'ماده خشک مصرفی (kg/d)', An_BW_mature:'وزن بلوغ (kg)', Trg_FrmGain:'رشد اسکلتی هدف (kg/d)', An_GestDay:'روز آبستنی', An_GestLength:'طول آبستنی (روز)', Trg_RsrvGain:'تغییر ذخایر بدن هدف (kg/d)', Fet_BWbrth:'وزن تولد گوساله (kg)', An_AgeDay:'سن (روز)', An_305RHA_MlkTP:'پروتئین شیر ۳۰۵ روزه گله (kg)', An_StatePhys:'وضعیت فیزیولوژیک', An_Breed:'نژاد', An_AgeDryFdStart:'سن شروع خوراک خشک (روز)', Env_TempCurr:'دمای محیط (°C)', Env_DistParlor:'فاصله تا شیردوشی (m)', Env_TripsParlor:'دفعات رفتن به شیردوشی', Env_Topo:'پستی‌وبلندی مسیر'};
const PARTS = {
  An:'دام', Dt:'جیره', Fd:'هر خوراک', Trg:'هدف', Rum:'شکمبه', Du:'دوازدهه', SI:'روده باریک', Fe:'مدفوع', Ur:'ادرار', Body:'بدن', Gest:'آبستنی', Mlk:'شیر', Milk:'شیر', Scrf:'پوست و مو', Inf:'تزریق', Env:'محیط', Mm:'نگهداری', Frm:'اسکلت', Rsrv:'ذخایر بدن', Uter:'رحم',
  Arg:'آرژنین', His:'هیستیدین', Ile:'ایزولوسین', Leu:'لوسین', Lys:'لیزین', Met:'متیونین', Phe:'فنیل‌آلانین', Thr:'ترئونین', Trp:'تریپتوفان', Val:'والین', EAA:'اسیدهای آمینه ضروری', NEAA:'اسیدهای آمینه غیرضروری', AA:'اسید آمینه',
  RUP:'RUP (پروتئین عبوری)', RDP:'RDP (پروتئین قابل‌تجزیه)', MiCP:'پروتئین خام میکروبی', MiTP:'پروتئین حقیقی میکروبی', Mi:'میکروبی', CP:'پروتئین خام', TP:'پروتئین حقیقی', NPN:'ازت غیرپروتئینی', MP:'پروتئین متابولیسمی', NDF:'NDF', ADF:'ADF', St:'نشاسته', FA:'اسید چرب', CFat:'چربی خام', Ash:'خاکستر', DM:'ماده خشک', OM:'ماده آلی',
  DE:'انرژی قابل‌هضم', ME:'انرژی متابولیسمی', NE:'انرژی خالص', GE:'انرژی خام', DCAD:'تعادل کاتیون–آنیون', Ca:'کلسیم', Mg:'منیزیم', Na:'سدیم', Cl:'کلر', Id:'قابل‌هضم', dc:'ضریب هضم', Abs:'جذب‌شده', In:'دریافتی', Use:'مصرف (نیاز)', use:'مصرف (نیاز)', Out:'خروجی', Gain:'افزایش', Prod:'تولید', Prot:'پروتئین', Fat:'چربی', Lac:'لاکتوز', Prof:'نیمرخ', End:'اندوژنوس', Eff:'بازده', eff:'بازده', NEalow:'مجاز بر پایه انرژی', MPalow:'مجاز بر پایه MP', AAMet:'متابولیک اسید آمینه', Metab:'متابولیک'};
const PART_RE = new RegExp(Object.keys(PARTS).sort((a, b) => b.length - a.length).join('|') + '|[A-Z]?[a-z]+|[A-Z]+|[0-9]+', 'g');
function faName(code, exact) {
  if (exact[code]) return exact[code];
  if (ANIMAL_FA[code]) return ANIMAL_FA[code];
  return (code.match(PART_RE) || [code]).map(p => PARTS[p] || p).join(' · ');
}
function bilingual(tag, code, exact) {
  const box = document.createElement(tag), small = document.createElement('small');
  box.textContent = faName(code, exact);
  small.textContent = code; small.dir = 'ltr';
  small.style.cssText = 'display:block;color:var(--mute);text-align:right';
  box.append(small);
  return box;
}
LABELS.Trg_MilkProd = 'تولید شیر هدف، ورودی شما (kg)';
// ---- amounts and economics (pure functions) ----
const MODES = {dm:'ماده خشک (kg/d)', wet:'وزن تر (kg/d)', ton_wet:'kg در تن خوراک تر', ton_dm:'kg در تن ماده خشک'};
// Returns wet (as-fed) and DM kg/d per row. A per-ton rate counts the product itself inside the ton.
function amounts(rows) {
  let baseW = 0, baseD = 0, rw = 0, rwd = 0, rd = 0, rdd = 0;
  for (const r of rows) {
    const v = Number(r.value) || 0, f = r.dm / 100;
    if (v < 0) throw new Error('مقدار خوراک نمی‌تواند منفی باشد: ' + r.name);
    if (!(f > 0 && f <= 1)) throw new Error('درصد ماده خشک باید بین ۰ و ۱۰۰ باشد: ' + r.name);
    if (r.mode === 'wet') { baseW += v; baseD += v * f; }
    else if (r.mode === 'dm') { baseW += v / f; baseD += v; }
    else if (r.mode === 'ton_wet') { rw += v / 1000; rwd += v / 1000 * f; }
    else { rd += v / 1000; rdd += v / 1000 * f; }
  }
  // Per-ton rates need at least one fixed amount to scale from.
  if ((rw > 0 || rd > 0) && !(baseD > 0)) throw new Error('مقدار «kg در تن» بیش از حد است. دست‌کم یک قلم باید بر حسب kg در روز باشد.');
  // wet T = baseW + rw*T + rd*D ; dry D = baseD + rwd*T + rdd*D
  const det = (1 - rw) * (1 - rdd) - rd * rwd;
  if (!(det > 0 && rw < 1 && rdd < 1)) throw new Error('مقدار «kg در تن» بیش از حد است. دست‌کم یک قلم باید بر حسب kg در روز باشد.');
  const T = (baseW * (1 - rdd) + rd * baseD) / det, D = ((1 - rw) * baseD + rwd * baseW) / det;
  const list = rows.map(r => {
    const v = Number(r.value) || 0, f = r.dm / 100;
    const wet = r.mode === 'wet' ? v : r.mode === 'dm' ? v / f : r.mode === 'ton_wet' ? v / 1000 * T : v / 1000 * D;
    return {wet, dry: wet * f};
  });
  return {list, T, D};
}
function economics(rows, a, prices, res, targetFat) {
  const out = {Eco_DM: a.D, Eco_Wet: a.T}, missing = [];
  let cost = 0, priced = false;
  rows.forEach((r, i) => {
    if (!(a.list[i].wet > 0)) return;
    if (r.price !== '' && r.price != null && Number(r.price) >= 0) { cost += a.list[i].wet * r.price; priced = true; } else missing.push(r.name);
  });
  const complete = priced && !missing.length;
  if (complete) { out.Eco_Cost = cost; out.Eco_CostDM = cost / a.D; }
  const fat = res.Pred_Fat || targetFat;
  if (res.Pred_Fat) out.Eco_Fat = res.Pred_Fat;
  if (res.Mlk_Prod_comp > 0 && a.D > 0) out.Eco_FE = res.Mlk_Prod_comp / a.D;
  if (complete && res.Mlk_Prod_comp > 0) out.Eco_CostMilk = cost / res.Mlk_Prod_comp;
  if (Number(prices.milk) > 0) {
    const price = f => Number(prices.milk) + (prices.ref && prices.adj && f ? (f - prices.ref) / 0.1 * prices.adj : 0);
    out.Eco_Price = price(fat);
    for (const [k, milk, f] of [['Pred', res.Mlk_Prod_comp, fat], ['NE', res.Mlk_Prod_NEalow, fat], ['MP', res.Mlk_Prod_MPalow, fat], ['Trg', res.Trg_MilkProd, targetFat]]) {
      if (!(milk > 0)) continue;
      out['Inc_' + k] = milk * price(f);
      if (complete) out['Iofc_' + k] = milk * price(f) - cost;
    }
  }
  return {out, missing};
}
// ---- end economics ----
Object.assign(LABELS, {Eco_DM:'کل ماده خشک (kg/d)', Eco_Wet:'کل وزن تر (kg/d)', Eco_Cost:'هزینه خوراک (تومان/رأس/روز)', Eco_CostDM:'هزینه هر کیلو ماده خشک (تومان)', Eco_Fat:'چربی شیر پیش‌بینی مدل (٪)', Eco_FE:'بازده خوراک (شیر/ماده خشک)', Eco_CostMilk:'هزینه خوراک هر کیلو شیر (تومان)', Eco_Price:'قیمت هر کیلو شیر با تعدیل چربی (تومان)'});
for (const [k, fa] of [['Pred', 'پیش‌بینی مدل'], ['NE', 'مجاز انرژی'], ['MP', 'مجاز MP'], ['Trg', 'هدف']]) Object.assign(LABELS, {['Inc_' + k]: `درآمد شیر، ${fa} (تومان)`, ['Iofc_' + k]: `درآمد منهای خوراک، ${fa} (تومان)`});
// ---- numbered help notes ----
const HELP = {
  Trg_MilkProd:'عددی که خودتان به‌عنوان تولید مورد انتظار وارد کرده‌اید. مبنای محاسبه نیاز انرژی و پروتئین است و خروجی مدل نیست.',
  Mlk_Prod_comp:'برآورد مدل از تولید شیر با این دام و جیره، بر پایه تولید پیش‌بینی‌شده اجزای شیر. با شیر هدف و شیر مجاز فرق دارد.',
  Mlk_Prod_MPalow:'شیری که MP موجود، پس از کسر سایر نیازها، می‌تواند پشتیبانی کند.',
  Mlk_Prod_NEalow:'شیری که انرژی موجود، پس از نگهداری، آبستنی و رشد، می‌تواند پشتیبانی کند. اگر از شیر مجاز MP کمتر باشد، انرژی محدودکننده‌تر است.',
  An_MEIn:'انرژی متابولیسمی که دام از جیره دریافت می‌کند (مگاکالری در روز).',
  Trg_MEuse:'انرژی متابولیسمی لازم برای نگهداری، تولید هدف، آبستنی و رشد یا تغییر ذخایر بدن. با «دریافتی» مقایسه شود.',
  An_MPIn_g:'پروتئین متابولیسمی: پروتئین حقیقی قابل‌هضم رسیده به روده از منبع میکروبی و RUP، به‌علاوه تزریق احتمالی.',
  An_MPuse_g_Trg:'MP لازم برای رسیدن به هدف. با «MP دریافتی» مقایسه شود.',
  An_RDPIn_g:'پروتئین قابل‌تجزیه در شکمبه؛ منبع ازت میکروب‌ها.',
  An_DCADmeq:'تعادل کاتیون و آنیون: (Na+K) منهای (Cl+S). از اندازه عدد برمی‌آید که واحدش meq در کیلو ماده خشک است؛ این را در مستندات تأیید نکرده‌ام.',
  An_IdMetIn:'متیونین قابل‌هضم در روده از مجموع منبع میکروبی و RUP (گرم در روز).',
  Met_pctMP:'محاسبه اپ: متیونین قابل‌هضم تقسیم بر MP ضربدر ۱۰۰. مرجع رایج NRC 2001 حدود ۲٫۴٪ است، ولی مبنای محاسبه آن با NASEM 2021 فرق دارد و مستقیم قابل مقایسه نیست.',
  An_IdLysIn:'لیزین قابل‌هضم در روده از مجموع منبع میکروبی و RUP (گرم در روز).',
  Lys_pctMP:'محاسبه اپ: لیزین قابل‌هضم تقسیم بر MP ضربدر ۱۰۰. مرجع رایج NRC 2001 حدود ۷٫۲٪ است و مستقیم با NASEM 2021 قابل مقایسه نیست.',
  Lys_Met:'لیزین قابل‌هضم تقسیم بر متیونین قابل‌هضم. مرجع رایج NRC 2001 حدود ۳ به ۱ است؛ آن را راهنمای تقریبی بدانید.',
  Eco_DM:'جمع ماده خشک همه اقلام، شامل افزودنی‌های خارج از کتابخانه.',
  Eco_Wet:'جمع وزن تر (به همان شکل عرضه‌شده) همه اقلام؛ آب افزوده به TMR فقط اگر خودتان ثبت کنید.',
  Eco_Cost:'مجموع وزن تر هر قلم ضربدر قیمت آن.',
  Eco_CostDM:'هزینه روزانه تقسیم بر کل ماده خشک.',
  Eco_Fat:'درصد چربی محاسبه‌شده از چربی و شیر پیش‌بینی‌شده مدل.',
  Eco_FE:'کیلو شیر پیش‌بینی‌شده به ازای هر کیلو ماده خشک. تصحیح چربی و انرژی ندارد.',
  Eco_CostMilk:'هزینه خوراک روزانه تقسیم بر شیر پیش‌بینی‌شده.',
  Eco_Price:'قیمت پایه + (چربی شیر − چربی پایه) ÷ ۰٫۱ × مابه‌التفاوت.',
  Inc_Pred:'شیر پیش‌بینی مدل ضربدر قیمت هر کیلو.', Iofc_Pred:'درآمد بر پایه شیر پیش‌بینی مدل منهای هزینه خوراک (IOFC). سایر هزینه‌ها کسر نشده است.',
  Inc_NE:'درآمد اگر تولید برابر شیر مجاز انرژی باشد.', Iofc_NE:'درآمد مجاز انرژی منهای هزینه خوراک.',
  Inc_MP:'درآمد اگر تولید برابر شیر مجاز MP باشد.', Iofc_MP:'درآمد مجاز MP منهای هزینه خوراک.',
  Inc_Trg:'درآمد اگر دام به تولید و چربی هدف برسد.', Iofc_Trg:'درآمد هدف منهای هزینه خوراک فعلی؛ رسیدن به هدف را تضمین نمی‌کند.',
  An_Parity_rl:'۱ برای شکم اول و ۲ برای چندشکم‌زا. عدد بین این دو برای میانگین گروه است.', An_BCS:'نمره وضعیت بدنی در مقیاس ۱ تا ۵.', An_LactDay:'تعداد روزهای گذشته از زایش (DIM).',
  An_GestDay:'روز چندم آبستنی؛ برای گاو غیرآبستن صفر.', Trg_FrmGain:'افزایش وزن ناشی از رشد اسکلتی، جدا از ذخایر بدن.', Trg_RsrvGain:'تغییر وزن ذخایر بدن؛ عدد منفی یعنی برداشت از ذخایر.',
  mode:'«کیلو در تن» یعنی کیلوی محصول به شکل عرضه‌شده در یک تن کل جیره (تر یا ماده خشک)، با احتساب خود محصول.',
  dm:'درصد ماده خشک؛ برای تبدیل وزن تر و خشک. عدد آنالیز خودتان بر مقدار کتابخانه ارجح است.',
  price:'قیمت هر کیلو به شکل عرضه‌شده (وزن تر).',
  ref:'درصد چربی‌ای که قیمت پایه برای آن تعیین شده است.', adj:'مبلغ افزایش یا کاهش قیمت هر کیلو شیر به ازای هر ۰٫۱ درصد چربی بالاتر یا پایین‌تر از پایه.'
};
const HELP_KEYS = Object.keys(HELP);
// Returns a numbered button and the note it opens.
function tip(key) {
  if (!HELP[key]) return null;
  const btn = document.createElement('button'), note = document.createElement('div');
  btn.type = 'button'; btn.className = 'help'; btn.textContent = '؟';
  btn.setAttribute('aria-label', 'راهنما'); btn.setAttribute('aria-expanded', 'false');
  note.className = 'note'; note.textContent = HELP[key]; note.hidden = true;
  btn.onclick = e => { e.preventDefault(); e.stopPropagation(); note.hidden = !note.hidden; btn.setAttribute('aria-expanded', String(!note.hidden)); };
  return {btn, note};
}
let prices = {}, feedDM = {}, missing = [];
let py, diet = [], animal = {}, current = null, baseline = null, nameKey, kgKey;

const el = (tag, text) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; return e; };
const fail = e => { $('err').textContent = String(e.message || e).split('\n').slice(-6).join('\n'); scrollTo(0, 0); };
// Results belong to the inputs that produced them: any change throws them away.
function stale() {
  if (!current) return;
  current = null;
  $('results').replaceChildren(el('p', 'ورودی‌ها تغییر کرده‌اند. دوباره «محاسبه» را بزنید.'));
  $('base').disabled = $('pdf').disabled = $('find').disabled = true;
  $('found').replaceChildren();
  drawDmi(); drawReports();
}
const save = () => { stale(); try { localStorage.setItem('nasem-input', JSON.stringify({diet, animal, prices})); } catch (e) {} };

function field(text, value, onInput, help) {
  const wrap = el('div'), title = el('div'), inp = el('input');
  wrap.className = 'field'; title.className = 'title'; title.append(el('span', text));
  inp.type = 'number'; inp.step = 'any'; inp.min = '0'; inp.value = value ?? ''; inp.setAttribute('aria-label', text);
  inp.oninput = () => { onInput(inp.value === '' ? '' : Number(inp.value)); save(); };
  wrap.append(title, inp);
  const h = help && tip(help);
  if (h) { title.append(h.btn); wrap.append(h.note); }
  return wrap;
}

// The ration as a table, DM and as-fed side by side. Tapping a feed name opens its details.
const openFeeds = new Set();
const round = v => Math.round(v * 10000) / 10000;
function drawDmi() {
  const box = $('dmi');
  if (!box) return;
  box.replaceChildren(...[['DMI_Pred_Animal', 'مصرف پیش‌بینی NASEM (دام)'], ['DMI_Pred_Fiber', 'مصرف پیش‌بینی NASEM (دام و الیاف)']].map(([k, label]) => {
    const line = el('div'); line.className = 'dmi';
    const v = current?.[k];
    line.append(el('span', label), el('b', Number.isFinite(v) ? v.toFixed(2) + ' kg' : current ? '—' : 'پس از محاسبه'));
    return line;
  }));
}
function drawDiet() {
  const cells = [];
  const table = el('table'); table.className = 'feeds';
  const thead = el('thead'), tbody = el('tbody'), tfoot = el('tfoot'), hr = el('tr');
  for (const t of ['خوراک', 'kg DM', 'kg AF']) hr.append(el('th', t));
  thead.append(hr);
  const sumD = el('td'), sumW = el('td'), foot = el('tr'), message = el('p');
  foot.append(el('td', 'جمع'), sumD, sumW); tfoot.append(foot);
  // Fill every computed cell, leaving alone the one being typed in.
  const refresh = () => {
    try {
      const a = amounts(diet);
      cells.forEach(([dry, wet], i) => {
        if (dry !== document.activeElement) dry.value = round(a.list[i].dry);
        if (wet !== document.activeElement) wet.value = round(a.list[i].wet);
      });
      sumD.textContent = a.D.toFixed(3); sumW.textContent = a.T.toFixed(3); message.textContent = '';
    } catch (e) { sumD.textContent = sumW.textContent = '—'; message.textContent = e.message; }
  };
  diet.forEach((r, i) => {
    const row = el('tr'); row.className = 'main';
    const detail = el('tr'); detail.className = 'detail'; detail.hidden = !openFeeds.has(r.name);
    const name = el('button', r.name + (r.custom ? ' *' : '')); name.className = 'name'; name.type = 'button';
    name.onclick = () => { detail.hidden = !detail.hidden; openFeeds[detail.hidden ? 'delete' : 'add'](r.name); };
    const first = el('td'); first.append(name); row.append(first);
    cells.push(['dm', 'wet'].map(mode => {
      const td = el('td'), inp = el('input');
      inp.type = 'number'; inp.step = 'any'; inp.min = '0';
      inp.setAttribute('aria-label', (mode === 'dm' ? 'ماده خشک ' : 'وزن تر ') + r.name);
      inp.oninput = () => { r.mode = mode; r.value = inp.value === '' ? '' : Number(inp.value); select.value = mode; save(); refresh(); };
      td.append(inp); row.append(td);
      return inp;
    }));
    const select = el('select'); select.setAttribute('aria-label', 'روش ورود مقدار');
    for (const [k, t] of Object.entries(MODES)) { const o = el('option', t); o.value = k; select.append(o); }
    select.value = r.mode;
    select.onchange = () => {
      const old = {value: r.value, mode: r.mode};
      try {
        const a = amounts(diet), q = a.list[i], m = select.value;
        const v = m === 'dm' ? q.dry : m === 'wet' ? q.wet : q.wet / (m === 'ton_wet' ? a.T : a.D) * 1000;
        r.value = Number.isFinite(v) ? round(v) : 0;
        r.mode = m;
        amounts(diet);
        $('err').textContent = '';
      } catch (e) {
        Object.assign(r, old);
        fail(new Error('تغییر واحد انجام نشد. ' + e.message));
      }
      save(); drawDiet();
    };
    const td = el('td'); td.colSpan = 3;
    const mh = tip('mode');
    const how = el('div'); how.className = 'how'; how.append(select, mh.btn);
    const grid = el('div'); grid.className = 'grid3';
    const amount = field('مقدار در واحد بالا', round(Number(r.value) || 0), v => { r.value = v; save(); refresh(); });
    select.addEventListener('focus', () => { amount.querySelector('input').value = round(Number(r.value) || 0); });
    const del = el('button', 'حذف'); del.type = 'button'; del.setAttribute('aria-label', 'حذف ' + r.name);
    del.onclick = () => { openFeeds.delete(r.name); diet.splice(i, 1); save(); drawDiet(); };
    grid.append(amount,
      field('ماده خشک ٪', r.dm, v => { r.dm = v; save(); refresh(); }, 'dm'),
      field('قیمت (تومان)', r.price, v => { r.price = v; }, 'price'));
    td.append(how, mh.note, grid, del);
    if (r.custom) td.append(el('small', ' * خارج از کتابخانه: فقط وزن و هزینه'));
    detail.append(td);
    tbody.append(row, detail);
  });
  table.append(thead, tbody, tfoot);
  const dmi = el('div'); dmi.id = 'dmi';
  $('diet').replaceChildren(table, message, dmi);
  $('diet').parentElement.append(rationPanel()); // below the add-feed row
  refresh(); drawDmi();
}

function drawPrices() {
  // Redrawn in place when a saved ration is loaded.
  let box = $('pricebox');
  if (!box) {
    box = el('details'); box.id = 'pricebox'; box.className = 'panel';
    const sum = el('summary'); sum.append(panelTitle('💰', 'قیمت شیر (تومان)', 'Milk Pricing')); box.append(sum);
    $('animal').parentElement.before(box);
  }
  box.replaceChildren(box.firstElementChild, field('قیمت پایه هر کیلو شیر', prices.milk, v => { prices.milk = v; }),
    field('چربی پایه قیمت (٪)', prices.ref, v => { prices.ref = v; }, 'ref'),
    field('مابه‌التفاوت هر ۰٫۱ درصد چربی (تومان/kg)', prices.adj, v => { prices.adj = v; }, 'adj'));
  return box;
}
const CHOICES = {An_Breed: ['Holstein', 'Jersey', 'Other'], An_StatePhys: ['Lactating Cow', 'Dry Cow', 'Heifer', 'Calf', 'Other']};
const RANGES = {An_BCS: [1, 5], An_Parity_rl: [0, 2], An_BW: [30, 1500], An_LactDay: [0, 2000], An_GestDay: [0, 300], Trg_MilkProd: [0, 100], Trg_MilkFatp: [0, 10], Trg_MilkTPp: [0, 8], Trg_MilkLacp: [0, 8]};
function checkAnimal() {
  for (const [k, [lo, hi]] of Object.entries(RANGES))
    if (k in animal && !(Number(animal[k]) >= lo && Number(animal[k]) <= hi)) throw new Error(`${ANIMAL_FA[k] || k} باید بین ${lo} و ${hi} باشد.`);
}
function drawAnimal() {
  $('animal').replaceChildren(...Object.entries(animal).filter(([k]) => k !== 'DMI' && k !== 'Trg_Dt_DMIn').map(([k, v]) => {
    const row = el('div'); row.className = 'kv';
    const lab = bilingual('label', k, VARS); const inp = el(CHOICES[k] ? 'select' : 'input');
    if (CHOICES[k]) for (const c of new Set([...CHOICES[k], v])) { const o = el('option', c); o.value = c; inp.append(o); }
    inp.id = 'a_' + k; lab.htmlFor = inp.id;
    inp.value = v ?? '';
    if (typeof v === 'number') inp.type = 'number';
    inp.onchange = () => {
      if (typeof v === 'number' && inp.value === '') { inp.value = animal[k]; return; }
      animal[k] = typeof v === 'number' ? Number(inp.value) : inp.value; save();
    };
    row.append(lab, inp);
    const h = tip(k);
    if (h) { lab.append(h.btn); row.append(h.note); }
    return row;
  }));
}

const num = v => Number.isFinite(v) ? v.toLocaleString('en-US', {maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2}) : '—';
// Files are saved in the phone's Documents/JireSanj folder; sharing is offered afterwards.
async function saveFile(name, data, binary) {
  const {Filesystem, Share} = window.Capacitor.Plugins;
  const options = binary ? {} : {encoding: 'utf8'};
  // The time in the name keeps every save and never collides with a file from an earlier install.
  const time = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
  const file = name.replace(/(\.\w+)$/, `-${time}$1`);
  const share = async uri => {
    try { await Share.share({files: [uri]}); }
    catch (e) { if (!/cancel/i.test(e?.message || e)) fail(e); }
  };
  try {
    await Filesystem.writeFile({path: `JireSanj/${file}`, data, directory: 'DOCUMENTS', recursive: true, ...options});
  } catch (e) {
    try {
      const {uri} = await Filesystem.writeFile({path: file, data, directory: 'CACHE', ...options});
      toast('ذخیره مستقیم ممکن نشد: ' + (e.message || e));
      await share(uri);
    } catch (e2) { fail(e2); }
    return;
  }
  toast(`ذخیره شد در پوشه Documents/JireSanj با نام ${file}`, async () => {
    try {
      const {uri} = await Filesystem.getUri({path: `JireSanj/${file}`, directory: 'DOCUMENTS'});
      await share(uri);
    } catch (e) { fail(e); }
  });
}
function toast(message, onShare) {
  $('toast')?.remove();
  const box = el('div'); box.id = 'toast';
  const close = el('button', 'بستن'); close.type = 'button'; close.onclick = () => box.remove();
  box.append(el('p', message));
  if (onShare) { const b = el('button', 'اشتراک‌گذاری'); b.type = 'button'; b.onclick = onShare; box.append(b); }
  box.append(close);
  document.body.append(box);
}

// ---- 2. named rations ----
const RATION_STORE = 'nasem-rations';
const readRations = () => { try { return JSON.parse(localStorage.getItem(RATION_STORE)) || {}; } catch { return {}; } };
function writeRations(all) {
  try { localStorage.setItem(RATION_STORE, JSON.stringify(all)); return true; }
  catch { fail(new Error('ذخیره در گوشی انجام نشد.')); return false; }
}
const copy = v => JSON.parse(JSON.stringify(v));
function rationPanel() {
  let panel = $('rations');
  if (panel) return panel;
  panel = el('div'); panel.id = 'rations';
  const name = el('input'); name.id = 'rname'; name.placeholder = 'نام جیره (مثلاً پرتولید آقای ...)'; name.setAttribute('aria-label', 'نام جیره');
  const list = el('select'); list.id = 'rlist'; list.setAttribute('aria-label', 'جیره‌های ذخیره‌شده');
  const message = el('small'); message.id = 'rmsg';
  const button = (text, id, action) => { const b = el('button', text); b.type = 'button'; b.id = id; b.onclick = action; return b; };
  const fill = selected => {
    const names = Object.keys(readRations()).sort((a, b) => a.localeCompare(b, 'fa'));
    list.replaceChildren(...['', ...names].map(n => { const o = el('option', n || `جیره‌های ذخیره‌شده (${names.length})`); o.value = n; return o; }));
    list.value = selected || '';
  };
  list.onchange = () => { name.value = list.value; message.textContent = ''; };
  const store = button('ذخیره', 'rsave', () => {
    const n = name.value.trim(), all = readRations();
    if (!n) { message.textContent = 'اول نام جیره را بنویسید.'; return; }
    if (all[n] && !confirm(`«${n}» از قبل ذخیره شده است. جایگزین شود؟`)) return;
    all[n] = {diet: copy(diet), animal: copy(animal), prices: copy(prices), saved: new Date().toISOString()};
    if (writeRations(all)) { fill(n); message.textContent = 'ذخیره شد.'; }
  });
  const open = button('بارگذاری', 'rload', () => {
    const r = readRations()[list.value];
    if (!r) { message.textContent = 'یک جیره را از فهرست انتخاب کنید.'; return; }
    if (!confirm(`جیره، مشخصات دام و قیمت‌های فعلی با «${list.value}» جایگزین شوند؟`)) return;
    applyRation(r);
    message.textContent = 'بارگذاری شد. دکمه «محاسبه» را بزنید.';
  });
  const remove = button('حذف', 'rdel', () => {
    const all = readRations();
    if (!all[list.value] || !confirm(`«${list.value}» حذف شود؟`)) return;
    delete all[list.value];
    if (writeRations(all)) { fill(); name.value = ''; message.textContent = 'حذف شد.'; }
  });
  const backup = button('پشتیبان جیره‌ها', 'rbackup', () => saveFile('nasem-rations.json',
    JSON.stringify({rations: readRations(), feeds: myFeeds}, null, 1)));
  const file = el('input'); file.type = 'file'; file.hidden = true;
  file.onchange = async () => {
    try {
      const data = JSON.parse(await file.files[0].text());
      const entries = Object.entries(data.rations || {}).filter(([, r]) => Array.isArray(r?.diet) && r.animal);
      if (!entries.length) throw new Error('empty');
      const all = readRations();
      if (entries.some(([n]) => all[n]) && !confirm('جیره‌های هم‌نام جایگزین شوند؟')) return;
      for (const [n, r] of entries) all[n] = r;
      // Feeds the person edited here win over the ones in the file.
      myFeeds = {...(data.feeds || {}), ...myFeeds}; storeMyFeeds();
      if (writeRations(all)) { fill(); message.textContent = `${entries.length} جیره بازیابی شد.`; }
    } catch (e) { message.textContent = 'این فایل پشتیبان جیره نیست.'; }
    file.value = '';
  };
  const restore = button('بازیابی', 'rrestore', () => file.click());
  const row = (...items) => { const d = el('div'); d.className = 'row'; d.append(...items); return d; };
  panel.append(el('h3', 'ذخیره و بارگذاری جیره'), row(name, store), row(list, open, remove), row(backup, restore), file, message);
  fill();
  return panel;
}
function applyRation(r) {
  diet = copy(r.diet);
  // A feed edited or removed since the ration was saved must not leave stale flags behind.
  for (const item of diet) {
    item.custom = !(item.name in feedDM);
    if (item.name in myFeeds) item.dm = feedDM[item.name];
  }
  animal = {...animal, ...copy(r.animal)};
  for (const k of Object.keys(prices)) delete prices[k];
  Object.assign(prices, copy(r.prices || {}));
  openFeeds.clear(); baseline = null;
  save(); drawDiet(); drawAnimal(); drawPrices();
}
// ---- feed library editor ----
const FEED_STORE = 'nasem-feeds';
let myFeeds = {}, libColumns = [], libChoices = {}, allFeeds = [], libDM = {};
const COL_GROUPS = [
  ['شناسه و طبقه‌بندی', /^(Name|Libr|UID|Index|Category|Type)$/],
  ['اسیدهای آمینه (٪ از CP)', /^(Arg|His|Ile|Leu|Lys|Met|Phe|Thr|Trp|Val)t?_CP$/],
  ['پروتئین', /CP|RUP|RDP|NPN|NDIP|ADIP/],
  ['چربی و اسیدهای چرب', /^(CFat|EE)|FA|^C\d/],
  ['کربوهیدرات و الیاف', /NDF|ADF|^Lg|^St|St$|WSC|Conc|^For/],
  ['ویتامین‌ها و افزودنی‌ها', /^(Vit|B_?Car|Biotin|Choline|Niacin)/i],
  ['مواد معدنی و ضرایب جذب', /^(ac)?(Ca|P|Pinorg|Porg|Mg|K|Na|Cl|S|Co|Cr|Cu|Fe|I|Mn|Mo|Se|Zn)(_.*)?$/]];
const COL_FA = {Name:'نام خوراک', Libr:'کتابخانه', Category:'دسته', Type:'نوع (علوفه یا کنسانتره)', DM:'ماده خشک (٪)', Ash:'خاکستر (٪ DM)', CP:'پروتئین خام (٪ DM)', CPARU:'بخش A پروتئین (٪ CP)', CPBRU:'بخش B پروتئین (٪ CP)', CPCRU:'بخش C پروتئین (٪ CP)', RUP_base:'RUP پایه (٪ CP)', dcRUP:'هضم روده‌ای RUP (٪)', NPN_CP:'ازت غیرپروتئینی (٪ CP)', NDF:'NDF (٪ DM)', ADF:'ADF (٪ DM)', Lg:'لیگنین (٪ DM)', St:'نشاسته (٪ DM)', dcSt:'هضم نشاسته (٪)', WSC:'قندهای محلول (٪ DM)', CFat:'چربی خام (٪ DM)', FA:'کل اسید چرب (٪ DM)', Conc:'سهم کنسانتره‌ای (٪)', Ca:'کلسیم (٪ DM)', P:'فسفر (٪ DM)', Mg:'منیزیم (٪ DM)', K:'پتاسیم (٪ DM)', Na:'سدیم (٪ DM)', Cl:'کلر (٪ DM)', S:'گوگرد (٪ DM)'};
const colName = c => {
  const k = c.replace(/^Fd_/, ''), aa = /^(Arg|His|Ile|Leu|Lys|Met|Phe|Thr|Trp|Val)_CP$/.exec(k);
  return COL_FA[k] || (aa ? `${PARTS[aa[1]]} (٪ CP)` : faName(k, {}));
};
function loadMyFeeds() { try { myFeeds = JSON.parse(localStorage.getItem(FEED_STORE)) || {}; } catch (e) { myFeeds = {}; } }
function applyMyFeeds() {
  feedDM = {...libDM};
  for (const [name, row] of Object.entries(myFeeds)) feedDM[name] = Number(row.Fd_DM) > 0 ? Number(row.Fd_DM) : 100;
}
function storeMyFeeds() {
  try { localStorage.setItem(FEED_STORE, JSON.stringify(myFeeds)); }
  catch (e) { fail(new Error('ذخیره در گوشی انجام نشد. پیش از بستن اپ پشتیبان بگیرید.')); }
  applyMyFeeds();
}
const feedList = () => [...new Set([...Object.keys(myFeeds), ...allFeeds])];
function feedWarnings(row) {
  const n = c => Number(row[c]), out = [];
  if (!(n('Fd_DM') > 0 && n('Fd_DM') <= 100)) out.push('ماده خشک باید بین ۰ و ۱۰۰ باشد.');
  if (n('Fd_ADF') > n('Fd_NDF')) out.push('ADF از NDF بیشتر است.');
  if (n('Fd_Lg') > n('Fd_ADF')) out.push('لیگنین از ADF بیشتر است.');
  const abc = n('Fd_CPARU') + n('Fd_CPBRU') + n('Fd_CPCRU');
  if (abc > 0 && Math.abs(abc - 100) > 2) out.push(`جمع بخش‌های A، B و C پروتئین ${abc.toFixed(1)} است، نه ۱۰۰.`);
  const sum = n('Fd_CP') + n('Fd_NDF') + n('Fd_St') + n('Fd_CFat') + n('Fd_Ash');
  if (sum > 105) out.push(`جمع CP، NDF، نشاسته، چربی و خاکستر ${sum.toFixed(0)}٪ است.`);
  return out;
}
function setupLibrary() {
  const box = el('details'), sum = el('summary'); box.className = 'panel'; box.open = true;
  sum.append(panelTitle('📚', 'کتابخانه خوراک', 'Feed Library')); box.append(sum);
  const search = el('input'), list = el('div'), form = el('div'), tools = el('div');
  search.placeholder = 'جست‌وجوی خوراک برای ویرایش'; search.setAttribute('aria-label', search.placeholder);
  list.style.cssText = 'max-height:240px;overflow-y:auto;direction:ltr';
  const show = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    list.replaceChildren(...feedList().filter(f => words.every(w => f.toLowerCase().includes(w))).map(f => {
      const b = el('button', (myFeeds[f] ? '★ ' : '') + f); b.type = 'button';
      b.style.cssText = 'display:block;width:100%;text-align:left;margin-top:4px';
      b.onclick = () => { list.replaceChildren(); search.value = f; editFeed(f, form); };
      return b;
    }));
  };
  search.oninput = search.onfocus = show;
  const backup = el('button', 'پشتیبان‌گیری'), restore = el('button', 'بازیابی'), file = el('input');
  file.type = 'file'; file.hidden = true;
  backup.onclick = () => saveFile('nasem-feeds.json', JSON.stringify(myFeeds, null, 1));
  restore.onclick = () => file.click();
  file.onchange = async () => {
    try {
      const data = JSON.parse(await file.files[0].text());
      if (!data || Array.isArray(data) || !Object.values(data).every(r => r && r.Fd_Name)) throw new Error('فایل پشتیبان معتبر نیست.');
      Object.assign(myFeeds, data); storeMyFeeds();
      for (const r of diet) if (data[r.name]) { r.dm = feedDM[r.name]; r.custom = false; }
      save(); drawDiet(); show();
    } catch (e) { fail(e); }
    file.value = '';
  };
  tools.style.cssText = 'display:flex;gap:8px;margin:10px 0'; tools.append(backup, restore, file);
  box.append(el('small', `${libColumns.length} پارامتر برای هر خوراک. ★ یعنی خوراک اصلاح‌شده یا ساخته شماست. مقدارها روی همین گوشی ذخیره می‌شوند.`), tools, search, list, form);
  $('animal').parentElement.before(box);
  return box;
}
function editFeed(name, form) {
  let base;
  try { base = myFeeds[name] || JSON.parse(py.globals.get('get_feed')(name)); } catch (e) { fail(e); return; }
  const row = {...base}, original = allFeeds.includes(name) ? JSON.parse(py.globals.get('get_feed')(name)) : null;
  const newName = el('input'); newName.value = name; newName.setAttribute('aria-label', 'نام خوراک');
  const groups = COL_GROUPS.map(([title, re]) => ({title, re, cols: []})), rest = {title: 'سایر پارامترها', cols: []};
  for (const c of libColumns) {
    if (c === 'Fd_Name') continue;
    (groups.find(g => g.re.test(c.replace(/^Fd_/, ''))) || rest).cols.push(c);
  }
  const sections = [...groups, rest].filter(g => g.cols.length).map((g, i) => {
    const d = el('details'); d.open = i === 0;
    const s = el('summary', `${g.title} (${g.cols.length})`); s.style.cssText = 'padding:10px 0;color:var(--gold)';
    d.append(s, ...g.cols.map(c => {
      const line = el('div'); line.className = 'kv';
      const lab = el('label', colName(c)), code = el('small', c); code.style.display = 'block'; code.dir = 'ltr'; lab.append(code);
      let inp;
      if (libChoices[c]) {
        inp = el('select'); inp.dir = 'ltr';
        for (const v of [...new Set([...libChoices[c], row[c] ?? ''])]) { const o = el('option', v || '—'); o.value = v; inp.append(o); }
      } else { inp = el('input'); inp.type = 'number'; inp.step = 'any'; }
      inp.value = row[c] ?? ''; inp.setAttribute('aria-label', c);
      const mark = () => { inp.style.borderColor = original && String(row[c] ?? '') !== String(original[c] ?? '') ? 'var(--gold)' : ''; };
      inp.oninput = () => { row[c] = libChoices[c] ? inp.value : inp.value === '' ? base[c] : Number(inp.value); mark(); };
      mark(); line.append(lab, inp); return line;
    }));
    return d;
  });
  const warn = el('div'); warn.className = 'alert'; warn.hidden = true;
  const saveAs = asNew => {
    const n = asNew ? newName.value.trim() : name;
    if (!n || (asNew && (n === name || feedList().includes(n)))) { fail(new Error('برای خوراک جدید، یک نام تازه و غیرتکراری بنویسید.')); newName.focus(); return; }
    const problems = feedWarnings(row);
    $('err').textContent = '';
    myFeeds[n] = {...row, Fd_Name: n}; storeMyFeeds();
    for (const r of diet) if (r.name === n) { r.dm = feedDM[n]; r.custom = false; }
    save(); drawDiet(); editFeed(n, form);
    const note = form.querySelector('.alert'); note.hidden = false;
    note.textContent = 'ذخیره شد. «محاسبه» را دوباره بزنید.' + (problems.length ? ' هشدار: ' + problems.join(' ') : '');
  };
  const keep = el('button', 'ذخیره اصلاح'), copy = el('button', 'ذخیره به‌عنوان خوراک جدید'), undo = el('button', allFeeds.includes(name) ? 'بازگشت به کتابخانه' : 'حذف خوراک');
  keep.onclick = () => saveAs(false); copy.onclick = () => saveAs(true);
  undo.hidden = !myFeeds[name];
  undo.onclick = () => {
    if (!confirm(`تغییرات «${name}» پاک شود؟`)) return;
    delete myFeeds[name]; storeMyFeeds();
    for (const r of diet) if (r.name === name) { r.custom = !(name in feedDM); r.dm = feedDM[name] || r.dm; }
    save(); drawDiet(); form.replaceChildren();
  };
  const actions = el('div'); actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:10px 0'; actions.append(keep, copy, undo);
  form.replaceChildren(el('small', 'نام (برای ساخت خوراک جدید تغییر دهید)'), newName, ...sections, actions, warn);
}

// ---- menu, summary cards and balance bars ----
const REPORTS = {r_diet:'خلاصه ترکیب جیره', r_energy:'خلاصه انرژی و پروتئین', r_fa:'انرژی و اسید چرب', r_aa:'پروتئین و اسیدآمینه', r_feeds:'سهم خوراک‌ها', r_comp:'ترکیب مغذی و مخازن', r_min:'مواد معدنی و ویتامین', r_env:'دفع و محیط زیست'};
const TABS = {diet:'جیره', animal:'دام', lib:'کتابخانه', eco:'اقتصاد', results:'خلاصه نتایج', ...REPORTS, risk:'ریسک بیماری‌های متابولیک'};
const isReport = tab => tab === 'results' || tab in REPORTS;
let tabPanels = {}, currentTab = 'diet';
function panelTitle(icon, fa, en) {
  const box = el('div'), mark = el('span', icon), text = el('div');
  box.className = 'ptitle'; mark.className = 'icon'; text.append(el('b', fa), el('small', en));
  box.append(mark, text); return box;
}
function setupTabs() {
  const prices = drawPrices();
  tabPanels = {animal: [$('animal').parentElement], diet: [$('diet').parentElement], lib: [setupLibrary()], eco: [prices], results: [$('results'), $('q').closest('details')]};
  let after = $('results');
  for (const key of Object.keys(REPORTS)) {
    const s = el('section'); s.id = key; after.after(s); after = s; tabPanels[key] = [s];
  }
  const riskPanel = el('section'); riskPanel.id = 'risk'; after.after(riskPanel); tabPanels.risk = [riskPanel];
  drawReports();
  for (const key of ['animal', 'diet', 'eco']) tabPanels[key][0].open = true;
  const menu = $('menu'), btn = $('menubtn');
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  for (const [key, text] of Object.entries(TABS)) {
    if (key === 'risk') { const h = el('small', 'ابزارها'); h.className = 'menuhead'; menu.append(h); }
    if (key === 'results') { const h = el('small', 'گزارش‌ها'); h.className = 'menuhead'; menu.append(h); }
    const b = el('button', text); b.type = 'button'; b.dataset.tab = key;
    b.onclick = () => { close(); showTab(key); };
    menu.append(b);
  }
  btn.disabled = false;
  btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); };
  document.addEventListener('click', e => { if (!menu.contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  if (!$('results').childElementCount) $('results').append(el('p', 'برای دیدن نتایج، دکمه «محاسبه» را بزنید.'));
  showTab('diet');
}
// One table per block; numbers are rounded here, ready-made text is shown as it is.
const cell = v => v == null ? '—' : typeof v === 'number' ? v.toLocaleString('en-US', {maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 2}) : String(v);
function drawReports() {
  for (const key of Object.keys(REPORTS)) {
    const box = $(key);
    if (!box) return;
    const tables = current?.Reports?.[key];
    if (!tables) { box.replaceChildren(el('p', current ? 'این گزارش محاسبه نشد.' : 'برای دیدن گزارش، دکمه «محاسبه» را بزنید.')); continue; }
    box.replaceChildren(...tables.map(t => {
      const panel = el('div'); panel.className = 'panel';
      const table = el('table'), head = el('tr');
      t.head.forEach(h => head.append(el('th', h)));
      table.append(head);
      t.rows.forEach(r => { const tr = el('tr'); r.forEach((v, i) => { const td = el('td', cell(v)); if (i && typeof v === 'number') td.dir = 'ltr'; tr.append(td); }); table.append(tr); });
      const scroll = el('div'); scroll.className = 'scroll'; scroll.append(table);
      panel.append(el('h3', t.title), scroll);
      return panel;
    }));
  }
}
// ---- metabolic disease risk checklist, fed from the ration ----
function syncRisk(frame) {
  try {
    const a = amounts(diet), feeds = {};
    let outside = 0;
    diet.forEach((r, i) => {
      if (!(a.list[i].dry > 0)) return;
      if (r.custom) outside++; else feeds[r.name] = (feeds[r.name] || 0) + a.list[i].dry;
    });
    const payload = Object.entries(feeds).map(([n, kg]) => ({[nameKey]: n, [kgKey]: kg}));
    if (!payload.length) return;
    const edited = Object.fromEntries(Object.entries(myFeeds).filter(([n]) => n in feeds));
    const values = JSON.parse(py.globals.get('shared_inputs')(JSON.stringify(payload), JSON.stringify(edited)));
    values.dmi = String(Math.round(a.D * 10) / 10);
    const names = {starch: 'نشاسته', fndf: 'NDF علوفه‌ای', nfc: 'NFC', dmi: 'DMI', bicarb: 'بی‌کربنات', dcad: 'DCAD', c182: 'C18:2', tufa: 'UFA کل', ufashare: 'سهم UFA'};
    frame.contentWindow.applyDiet(values, 'دریافت‌شده از جیره: ' + Object.keys(values).map(k => names[k] || k).join('، ')
      + '. peNDF و موارد اندازه‌گیری در گله را دستی وارد کنید.' + (outside ? ' اقلام خارج از کتابخانه در ترکیب حساب نشده‌اند.' : ''));
  } catch (e) { fail(e); }
}
function openRisk() {
  let frame = $('riskframe');
  if (frame) return syncRisk(frame);
  frame = el('iframe'); frame.id = 'riskframe'; frame.title = TABS.risk;
  frame.onload = () => syncRisk(frame);
  frame.src = 'risk.html';
  $('risk').append(frame);
}
async function riskReport(data) {
  try {
    data.date = data.herd.date || new Date().toLocaleDateString('fa-IR');
    await saveFile(`risk-report-${new Date().toISOString().slice(0, 10)}.pdf`, await Report.buildRisk(data), true);
  } catch (e) { fail(e); }
}
function showTab(tab) {
  currentTab = tab;
  for (const [key, panels] of Object.entries(tabPanels)) panels.forEach(p => { p.hidden = key !== tab; });
  for (const b of $('menu').children) b.toggleAttribute('aria-current', b.dataset.tab === tab);
  $('section').textContent = TABS[tab];
  $('base').hidden = $('pdf').hidden = !isReport(tab);
  document.querySelector('.bar').hidden = tab === 'risk';
  if (tab === 'risk') openRisk();
  scrollTo(0, 0);
}
function summaryCards(res) {
  const box = el('div'); box.className = 'cards';
  const ne = res.Mlk_Prod_NEalow, mp = res.Mlk_Prod_MPalow;
  const limit = Math.abs(ne - mp) < 0.5 ? 'هر دو نزدیک‌اند' : ne < mp ? 'انرژی' : 'پروتئین (MP)';
  const money = v => Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : 'قیمت وارد نشده';
  for (const [title, value] of [['شیر پیش‌بینی مدل (kg)', num(res.Mlk_Prod_comp)], ['محدودکننده‌تر', limit],
      ['هزینه خوراک (تومان/روز)', money(res.Eco_Cost)], ['درآمد منهای خوراک (تومان)', money(res.Iofc_Pred)]]) {
    const c = el('div'); c.className = 'card'; c.append(el('small', title), el('b', value)); box.append(c);
  }
  return box;
}
// Supply as a percentage of the requirement at target. Within 3% counts as balanced.
function balanceBars(res) {
  const box = el('div');
  for (const [title, supply, need, unit] of [['انرژی متابولیسمی (ME)', res.An_MEIn, res.Trg_MEuse, 'Mcal/d'], ['پروتئین متابولیسمی (MP)', res.An_MPIn_g, res.An_MPuse_g_Trg, 'g/d']]) {
    if (!(need > 0)) continue;
    const pct = supply / need * 100;
    const [word, color] = pct < 97 ? ['کمبود', 'var(--bad)'] : pct > 103 ? ['مازاد', '#6db7ff'] : ['متعادل', '#7fd18b'];
    const row = el('div'), track = el('div'), fill = el('i'), mark = el('s');
    row.className = 'bal'; track.className = 'track';
    fill.style.width = Math.min(pct, 150) / 1.5 + '%'; fill.style.background = color;
    mark.style.right = 100 / 1.5 + '%';
    track.append(fill, mark);
    const head = el('div', `${title}: ${pct.toFixed(0)}٪ نیاز هدف، ${word}`); head.style.color = color;
    const sub = el('small', `تأمین ${num(supply)} از ${num(need)} ${unit}`); sub.style.color = 'var(--mute)';
    row.append(head, track, sub); box.append(row);
  }
  return box;
}

const GROUPS = [
  ['🥛', 'تولید شیر', 'Milk Production', ['Trg_MilkProd', 'Mlk_Prod_comp', 'Mlk_Prod_MPalow', 'Mlk_Prod_NEalow', 'Eco_Fat']],
  ['⚡', 'انرژی و پروتئین', 'Energy & Protein', ['An_MEIn', 'Trg_MEuse', 'An_MPIn_g', 'An_MPuse_g_Trg', 'An_RDPIn_g', 'An_DCADmeq']],
  ['🧬', 'اسیدهای آمینه', 'Amino Acids', ['An_IdMetIn', 'Met_pctMP', 'An_IdLysIn', 'Lys_pctMP', 'Lys_Met']],
  ['🌾', 'مصرف و هزینه', 'Intake & Cost', ['Eco_DM', 'Eco_Wet', 'Eco_FE', 'Eco_Cost', 'Eco_CostDM', 'Eco_CostMilk', 'Eco_Price']]];
function panel(icon, fa, en) {
  const box = el('div'), head = el('div'); box.className = 'panel'; head.className = 'phead';
  head.append(panelTitle(icon, fa, en)); box.append(head); return box;
}
function resultRow(k) {
  const row = el('div'), name = el('div'), val = el('div'); row.className = 'res'; val.className = 'val';
  name.append(el('span', LABELS[k])); val.append(el('b', num(current[k])));
  if (baseline && Number.isFinite(baseline[k])) {
    const d = current[k] - baseline[k];
    val.append(el('small', `شاهد ${num(baseline[k])} (${d > 0 ? '+' : ''}${num(d)})`));
  }
  row.append(name, val);
  const h = tip(k);
  if (h) { name.append(h.btn); row.append(h.note); }
  return row;
}
function incomeTable() {
  const box = panel('💰', 'درآمد شیر (تومان/روز)', 'Income Over Feed Cost'), t = el('table'), head = el('tr');
  head.append(el('th', 'سناریو'), el('th', 'درآمد'), el('th', 'منهای خوراک')); t.append(head);
  for (const [k, fa] of [['Pred', 'پیش‌بینی مدل'], ['NE', 'مجاز انرژی'], ['MP', 'مجاز MP'], ['Trg', 'هدف']]) {
    if (!Number.isFinite(current['Inc_' + k])) continue;
    const tr = el('tr'), name = el('td', fa); tr.append(name);
    for (const key of ['Inc_' + k, 'Iofc_' + k]) {
      const td = el('td', num(Math.round(current[key])));
      if (baseline && Number.isFinite(baseline[key]) && Number.isFinite(current[key])) {
        const d = Math.round(current[key] - baseline[key]);
        td.append(el('small', `${d > 0 ? '+' : ''}${num(d)}`));
      }
      tr.append(td);
    }
    const h = tip((Number.isFinite(current['Iofc_' + k]) ? 'Iofc_' : 'Inc_') + k);
    name.append(h.btn); t.append(tr);
    const nr = el('tr'), cell = el('td'); cell.colSpan = 3; cell.className = 'notecell'; cell.append(h.note); nr.append(cell); t.append(nr);
  }
  box.append(t); return box;
}
function drawResults() {
  const box = $('results'); box.replaceChildren();
  box.append(summaryCards(current));
  const alert = text => { const a = el('div', text); a.className = 'alert'; box.append(a); };
  if (missing.length) alert('هزینه محاسبه نشد. قیمت این اقلام وارد نشده است: ' + missing.join('، '));
  if (diet.some(r => r.custom)) alert('اقلام خارج از کتابخانه در محاسبات تغذیه‌ای مدل نیستند.');
  const bal = panel('⚖️', 'تأمین در برابر نیاز', 'Supply vs Requirement'); bal.append(balanceBars(current)); box.append(bal);
  for (const [icon, fa, en, keys] of GROUPS) {
    const shown = keys.filter(k => Number.isFinite(current[k]));
    if (!shown.length) continue;
    const p = panel(icon, fa, en); p.append(...shown.map(resultRow)); box.append(p);
  }
  if (Number.isFinite(current.Inc_Pred)) box.append(incomeTable());
}

$('run').onclick = () => {
  $('err').textContent = '';
  try {
    checkAnimal();
    const a = amounts(diet);
    const feeds = {};
    diet.forEach((r, i) => { if (!r.custom && a.list[i].dry > 0) feeds[r.name] = (feeds[r.name] || 0) + a.list[i].dry; });
    const payload = Object.entries(feeds).map(([n, kg]) => ({[nameKey]: n, [kgKey]: kg}));
    if (!payload.length) throw new Error('حداقل یک خوراک کتابخانه با مقدار بیشتر از صفر لازم است.');
    current = JSON.parse(py.globals.get('run')(JSON.stringify(payload), JSON.stringify(animal), JSON.stringify(Object.fromEntries(Object.entries(myFeeds).filter(([n]) => n in feeds)))));
    const libDiffers = current.Lib_Differs; delete current.Lib_Differs;
    for (const aa of ['Met', 'Lys']) for (const k of [`Dt_${aa}In`, `Dt_${aa}RUPIn`, `Dt_Id${aa}RUPIn`]) delete current[k];
    current = {Trg_MilkProd: Number(animal.Trg_MilkProd), ...current};
    const eco = economics(diet, a, prices, current, Number(animal.Trg_MilkFatp));
    delete current.Pred_Fat;
    current = {...current, ...eco.out};
    const summary = current.Reports?.r_diet?.[0];
    if (summary) {
      const wet = current.Eco_Wet, cost = current.Eco_Cost;
      summary.rows[0][1] = wet > 0 ? current.Eco_DM / wet * 100 : null;
      summary.rows.push(['هزینه هر تن خوراک تر (تومان)', Number.isFinite(cost) && wet > 0 ? cost / wet * 1000 : null],
        ['هزینه خوراک روزانه (تومان)', Number.isFinite(cost) ? cost : null]);
    }
    missing = eco.missing;
    $('err').textContent = libDiffers ? 'هشدار: اجرای کتابخانه با فایل خارجی، حتی بدون تغییر، نتیجه متفاوتی می‌دهد. نتایج خوراک‌های اصلاح‌شده را معتبر ندانید.' : '';
    drawResults(); $('base').disabled = $('pdf').disabled = $('find').disabled = false;
    drawDmi(); drawReports();
    scrollTo(0, 0);
  } catch (e) {
    current = null; $('results').replaceChildren(); drawReports();
    $('base').disabled = $('pdf').disabled = $('find').disabled = true; fail(e);
  }
};
$('run').addEventListener('click', () => { if (current) showTab(isReport(currentTab) ? currentTab : 'results'); });
$('base').onclick = () => { baseline = {...current}; drawResults(); $('status').textContent = 'شاهد ثبت شد. جیره را تغییر دهید و دوباره محاسبه کنید.'; };
$('add').onclick = () => {
  const typed = $('newfeed').value.trim();
  if (!typed || !py) return;
  const n = feedList().find(f => f.toLowerCase() === typed.toLowerCase()) || typed;
  diet.push({name: n, mode: 'dm', value: 0, dm: feedDM[n] || 100, price: '', custom: !(n in feedDM)}); $('newfeed').value = ''; save(); drawDiet();
};
$('find').onclick = () => {
  try {
    const rows = JSON.parse(py.globals.get('search')($('q').value.trim().replace('متیونین', 'Met').replace('لیزین', 'Lys')));
    const t = el('table');
    rows.forEach(r => {
      const tr = el('tr'), name = bilingual('td', r[0], VARS), h = tip(r[0]); tr.append(name, el('td', pretty(r[1])));
      if (h) name.append(h.btn, h.note);
      t.append(tr);
    });
    $('found').replaceChildren(rows.length ? t : el('p', 'متغیری با این نام پیدا نشد.'));
  } catch (e) { fail(e); }
};
$('pdf').onclick = async () => {
  if (!current) return;
  const btn = $('pdf'); btn.disabled = true; btn.textContent = 'در حال ساخت…';
  try {
    const list = amounts(diet).list;
    const data = await Report.build({
      res: current, base: baseline, labels: LABELS, reportNames: REPORTS, date: new Date().toLocaleDateString('fa-IR'),
      feeds: diet.map((r, i) => ({name: r.name, custom: r.custom, dm: r.dm, price: r.price, ...list[i]})),
      animal: Object.entries(animal).filter(([k]) => k !== 'DMI' && k !== 'Trg_Dt_DMIn').map(([k, v]) => [faName(k, VARS), String(v)])
    });
    await saveFile(`nasem-report-${new Date().toISOString().slice(0, 10)}.pdf`, data, true);
  } catch (e) { fail(e); }
  btn.textContent = 'گزارش PDF'; btn.disabled = !current;
};

// SALib is only used by nasem_dairy's sensitivity tool, which this app does not use.
const STUB = `
import sys, types, importlib.abc, importlib.util
class _Stub(importlib.abc.MetaPathFinder, importlib.abc.Loader):
    def find_spec(self, name, path=None, target=None):
        if name == "SALib" or name.startswith("SALib."):
            return importlib.util.spec_from_loader(name, self, is_package=True)
    def create_module(self, spec):
        return None
    def exec_module(self, module):
        def missing(attr):
            if attr.startswith("__"):
                raise AttributeError(attr)
            return types.SimpleNamespace()
        module.__getattr__ = missing
sys.meta_path.insert(0, _Stub())
`;

// Android Chrome shows <datalist> unreliably, so draw the suggestions here.
function setupSuggest(getFeeds) {
  const input = $('newfeed'), list = el('div');
  input.removeAttribute('list'); input.autocomplete = 'off';
  list.style.cssText = 'max-height:260px;overflow-y:auto;direction:ltr';
  input.parentElement.after(list);
  const show = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    list.replaceChildren(...getFeeds().filter(f => words.every(w => f.toLowerCase().includes(w))).map(f => {
      const b = el('button', f); b.type = 'button';
      b.style.cssText = 'display:block;width:100%;text-align:left;margin-bottom:4px';
      b.onclick = () => { input.value = f; list.replaceChildren(); };
      return b;
    }));
  };
  input.oninput = input.onfocus = show;
  $('add').addEventListener('click', () => list.replaceChildren());
}

(async () => {
  try {
    // Each stage is announced and painted before the (blocking) Python work starts.
    const times = []; let began = 0;
    const bar = el('progress'); bar.max = 4; bar.style.width = '100%'; $('status').after(bar);
    const stage = async (i, label) => {
      if (began) times.push((Date.now() - began) / 1000);
      bar.value = i - 1;
      $('status').textContent = `آماده‌سازی، مرحله ${i} از 4: ${label}` + (times.length ? ` (مرحله قبل ${times.at(-1).toFixed(1)} ثانیه)` : '');
      await new Promise(r => setTimeout(r, 60));
      began = Date.now();
    };
    await stage(1, 'راه‌اندازی پایتون');
    py = await loadPyodide();
    // Every package is bundled in the app; the lock file written at build time lists them.
    const lock = await (await fetch('pyodide/pyodide-lock.json')).json();
    await stage(2, 'باز کردن بسته‌ها');
    await py.loadPackage(Object.keys(lock.packages));
    await stage(3, 'بارگذاری مدل تغذیه');
    py.runPython(STUB);
    py.runPython('import nasem_dairy');
    py.runPython(await (await fetch('model.py')).text());
    await stage(4, 'خواندن کتابخانه خوراک');
    const d = JSON.parse(py.globals.get('defaults')());
    nameKey = Object.keys(d.diet[0]).find(k => typeof d.diet[0][k] === 'string');
    kgKey = Object.keys(d.diet[0]).find(k => typeof d.diet[0][k] === 'number');
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('nasem-input')); } catch (e) {}
    libDM = d.dm; libColumns = d.columns; libChoices = d.choices; allFeeds = d.feeds;
    loadMyFeeds(); applyMyFeeds();
    prices = saved?.prices ?? {};
    // rows saved by older versions only had a name and DM kg
    diet = (saved?.diet ?? d.diet).map(r => r.mode ? r : {name: r[nameKey], mode: 'dm', value: r[kgKey], dm: feedDM[r[nameKey]] || 100, price: '', custom: !(r[nameKey] in feedDM)});
    animal = {...d.animal, ...saved?.animal};
    setupSuggest(feedList);
    drawDiet(); drawAnimal(); setupTabs();
    $('run').disabled = false;
    $('status').textContent = `نسخه ۱۸ · ${d.feeds.length} خوراک · ${d.columns.length} پارامتر`;
    times.push((Date.now() - began) / 1000); bar.remove();
    $('status').textContent += ` · آماده‌سازی ${times.reduce((a, b) => a + b, 0).toFixed(1)} ثانیه (${times.map(t => t.toFixed(1)).join(' + ')})`;
  } catch (e) { $('status').textContent = 'راه‌اندازی انجام نشد. متن خطای زیر را بفرستید.'; fail(e); }
})();
