import copy, glob, inspect, json, math, os
import pandas as pd
import nasem_dairy as nd

DIET, ANIMAL, EQ, INF = nd.demo("lactating_cow_test")
LAST = None
KEYS = ["Mlk_Prod_comp", "Mlk_Prod_MPalow", "Mlk_Prod_NEalow", "An_MEIn", "Trg_MEuse",
        "An_MPIn_g", "An_MPuse_g_Trg", "An_RDPIn_g", "An_DCADmeq"]

def plain(v):
    return v.item() if hasattr(v, "item") else v

def read_library():
    found = []
    for path in glob.glob(os.path.join(os.path.dirname(nd.__file__), "**", "*.csv"), recursive=True):
        df = pd.read_csv(path)
        if "Fd_Name" in df.columns and "Fd_CP" in df.columns:
            found.append(df)
    return max(found, key=len) if found else pd.DataFrame(columns=["Fd_Name"])

LIB = read_library()

def feed_names():
    return sorted(LIB["Fd_Name"].dropna().astype(str).unique().tolist())

def feed_dm():
    if "Fd_DM" not in LIB.columns:
        return {n: 100.0 for n in feed_names()}
    return {str(n): (float(v) if pd.notna(v) and 0 < float(v) <= 100 else 100.0)
            for n, v in zip(LIB["Fd_Name"], LIB["Fd_DM"]) if pd.notna(n)}

def text_choices():
    return {c: sorted(LIB[c].dropna().astype(str).unique().tolist())
            for c in LIB.columns if c != "Fd_Name" and not pd.api.types.is_numeric_dtype(LIB[c])}

def get_feed(name):
    row = LIB[LIB["Fd_Name"] == name]
    if row.empty:
        raise ValueError("Feed not found: " + name)
    return json.dumps({k: (None if pd.isna(v) else plain(v)) for k, v in row.iloc[0].items()}, default=str)

def library_argument(df):
    params = inspect.signature(nd.nasem).parameters
    for name in ("feed_library_df", "feed_library"):
        if name in params:
            return {name: df}
    if "feed_library_path" in params:
        df.to_csv("/tmp/feed_library.csv", index=False)
        return {"feed_library_path": "/tmp/feed_library.csv"}
    raise RuntimeError("This nasem_dairy version does not accept an edited feed library. Parameters: " + ", ".join(params))

def edited_library(feeds):
    rows = pd.DataFrame(list(feeds.values())).reindex(columns=LIB.columns)
    for c in LIB.columns:
        if pd.api.types.is_numeric_dtype(LIB[c]):
            rows[c] = pd.to_numeric(rows[c], errors="coerce")
    return pd.concat([LIB[~LIB["Fd_Name"].isin(feeds)], rows], ignore_index=True)

def defaults():
    return json.dumps({"diet": DIET.to_dict("records"),
                       "animal": {k: plain(v) for k, v in ANIMAL.items()},
                       "feeds": feed_names(), "dm": feed_dm(),
                       "columns": list(LIB.columns), "choices": text_choices()}, default=str)

def run(diet_json, animal_json, feeds_json="{}", factors_json="{}"):
    global LAST
    diet = pd.DataFrame(json.loads(diet_json))
    animal = copy.deepcopy(ANIMAL)
    animal.update(json.loads(animal_json))
    # Intake is what the user entered, so feed cost and nutrition describe the same ration.
    animal["DMI"] = float(diet["kg_user"].sum())
    # This is the intake the package actually reads; "DMI" alone is ignored and the
    # package demo's 24.521 kg would silently be used for every ration.
    animal["Trg_Dt_DMIn"] = animal["DMI"]
    equations = copy.deepcopy(EQ)
    if "DMIn_eqn" in equations:
        equations["DMIn_eqn"] = 0
    # The package demo sets mPrt_eqn = 0, which copies the milk protein TARGET into the prediction.
    # 1 is the NASEM 2021 equation: milk protein from absorbed amino acids and digestible energy.
    equations["mPrt_eqn"] = 1
    def model(**library):
        return nd.nasem(user_diet=diet.copy(), animal_input=copy.deepcopy(animal),
                        equation_selection=copy.deepcopy(equations),
                        infusion_input=copy.deepcopy(INF), **library)

    feeds = json.loads(feeds_json)
    differs = False
    if feeds:
        # Self-check: an untouched copy of the library must reproduce the built-in result
        # for the feeds in this diet that were not edited.
        probe = diet[~diet.iloc[:, 0].isin(feeds)]
        if len(probe):
            full, diet = diet, probe
            a = float(model().get_value("Mlk_Prod_comp"))
            b = float(model(**library_argument(LIB.copy())).get_value("Mlk_Prod_comp"))
            differs = abs(a - b) > 0.01
            diet = full
        LAST = model(**library_argument(edited_library(feeds)))
    else:
        LAST = model()
    res = {k: plain(LAST.get_value(k)) for k in KEYS}
    res.update(amino_acids(LAST, res["An_MPIn_g"]))
    try:
        fat_g, milk = float(LAST.get_value("Mlk_Fat_g")), float(res["Mlk_Prod_comp"])
        if fat_g > 0 and milk > 0:
            res["Pred_Fat"] = fat_g / milk / 10
    except (TypeError, ValueError, KeyError):
        pass
    if differs:
        res["Lib_Differs"] = True
    # Predicted intake for comparison only; everything above uses the intake the user entered.
    if animal.get("An_StatePhys") == "Lactating Cow":
        library = library_argument(edited_library(feeds)) if feeds else {}
        for key, number in (("DMI_Pred_Animal", 8), ("DMI_Pred_Fiber", 9)):
            res[key] = predicted_dmi(diet, animal, equations, number, library)
    # NaN and Infinity are not valid JSON and would break the page.
    res = {k: (None if isinstance(v, float) and not math.isfinite(v) else v) for k, v in res.items()}
    try:
        library = edited_library(feeds) if feeds else LIB
        res["Reports"] = reports(LAST, diet, animal, library, res, json.loads(factors_json))
    except Exception as e:
        print("Detailed reports failed:", repr(e))
        res["Reports"] = None
    return json.dumps(res, default=str)

def predicted_dmi(diet, animal, equations, number, library):
    try:
        eq = copy.deepcopy(equations)
        eq["DMIn_eqn"] = number
        out = nd.nasem(user_diet=diet.copy(), animal_input=copy.deepcopy(animal), equation_selection=eq,
                       infusion_input=copy.deepcopy(INF), **library)
        value = float(out.get_value("Dt_DMIn"))
        return value if math.isfinite(value) and value > 0 else None
    except Exception as e:
        print("DMI equation", number, "failed:", e)
        return None

def amino_acids(out, mp):
    res = {}
    for aa in ("Met", "Lys"):
        for k in (f"Dt_{aa}In", f"Dt_{aa}RUPIn", f"Dt_Id{aa}RUPIn", f"An_Id{aa}In"):
            try:
                res[k] = float(out.get_value(k))
            except (TypeError, ValueError, KeyError):
                pass
        total = res.get(f"An_Id{aa}In")
        if total is not None and mp:
            res[f"{aa}_pctMP"] = total / mp * 100
    if res.get("An_IdMetIn") and "An_IdLysIn" in res:
        res["Lys_Met"] = res["An_IdLysIn"] / res["An_IdMetIn"]
    return res

def search(term):
    if LAST is None:
        return "[]"
    df = LAST.search(term)
    return json.dumps([[str(r["Name"]), str(r["Value"])[:80]] for _, r in df.head(60).iterrows()])

# ---- detailed reports ----
MISSING = []

def value(out, *names):
    """First of the candidate model variables that exists and is a finite number."""
    for name in names:
        try:
            v = float(out.get_value(name))
        except Exception:
            continue
        if math.isfinite(v):
            return v
    MISSING.append("/".join(names))
    return None

def ratio(a, b, scale=1.0):
    return None if a is None or not b else a / b * scale

def total(*parts):
    return None if any(p is None for p in parts) else sum(parts)

def composition(diet, library, name_col, kg_col):
    """Ration nutrients worked out from the feed library itself, weighted by kg DM."""
    rows = library.drop_duplicates("Fd_Name").set_index("Fd_Name").reindex(diet[name_col])
    kg = diet[kg_col].astype(float).to_numpy()
    dm = kg.sum()
    def column(c):
        if c not in rows.columns:
            return None
        return pd.to_numeric(rows[c], errors="coerce").fillna(0).to_numpy()
    def mean(c):
        v = column(c)
        return None if v is None or not dm else float((v * kg).sum() / dm)
    return dm, kg, column, mean

def effectiveness(name, concentrate_pct, factor):
    """Physical effectiveness of a feed's NDF, 0 to 1. NASEM 2021 has no such value and its library no
    particle-size data, so these are rough defaults that the person can change feed by feed."""
    if factor not in (None, ""):
        return min(max(float(factor), 0.0), 1.0)
    n = name.lower()
    if concentrate_pct >= 50:
        return 0.9 if "cottonseed" in n and "whole" in n else 0.4
    if any(w in n for w in ("meal", "pellet", "ground")):
        return 0.4
    return 0.85 if "silage" in n or "haylage" in n else 1.0

def reports(out, diet, animal, library, res, factors=None):
    MISSING.clear()
    factors = factors or {}
    name_col, kg_col = diet.columns[0], "kg_user"
    dm, kg, column, mean = composition(diet, library, name_col, kg_col)
    cp, ee, ndf, adf, lignin, ash = (mean(c) for c in ("Fd_CP", "Fd_CFat", "Fd_NDF", "Fd_ADF", "Fd_Lg", "Fd_Ash"))
    starch, sugar, fa = mean("Fd_St"), mean("Fd_WSC"), mean("Fd_FA")
    conc, f_ndf = column("Fd_Conc"), column("Fd_NDF")
    forage = None if conc is None else float((kg * (1 - conc / 100)).sum() / dm * 100)
    forage_ndf = None if conc is None or f_ndf is None else float((kg * f_ndf * (1 - conc / 100)).sum() / dm)
    ef, endf = {}, None
    if conc is not None and f_ndf is not None:
        ef = {n: effectiveness(str(n), c, factors.get(n)) for n, c in zip(diet[name_col], conc)}
        endf = float(sum(k * f * ef[n] for n, k, f in zip(diet[name_col], kg, f_ndf)) / dm)
    nfc = None if None in (cp, ee, ndf, ash) else max(100 - cp - ee - ndf - ash, 0)
    bw = float(animal.get("An_BW") or 0)
    milk = res.get("Mlk_Prod_comp")
    mp, me = res.get("An_MPIn_g"), res.get("An_MEIn")
    per_dm = lambda name, scale: ratio(value(out, name), dm, scale)

    rdp = ratio(res.get("An_RDPIn_g"), dm * 1000, 100)
    rup = ratio(value(out, "An_RUPIn_g"), dm * 1000, 100)

    # One table for every nutrient: grams a day and the share it is of DM, of NDF and of body weight.
    def row(label, pct, of_ndf=False, of_bw=False):
        grams = None if pct is None else pct * dm * 10
        return [label, grams, pct, ratio(pct, ndf, 100) if of_ndf else None,
                grams / bw / 10 if of_bw and grams is not None and bw else None]
    def pool(label, c):
        v, total_cp = column(c), column("Fd_CP")
        grams = None if v is None or total_cp is None else float((kg * total_cp * v).sum() / 10)
        return [label, grams, ratio(grams, dm * 1000, 100), None, None]
    nutrients = [["ماده خشک", dm * 1000, 100.0, None, dm / bw * 100 if bw else None],
        row("CP", cp), row("RDP", rdp), row("RUP پایه", rup), row("RUP قابل هضم", per_dm("An_idRUPIn", 100)),
        pool("پروتئین بخش A", "Fd_CPARU"), pool("پروتئین بخش B", "Fd_CPBRU"), pool("پروتئین بخش C", "Fd_CPCRU"),
        row("NDF", ndf, True, True), row("NDF علوفه‌ای", forage_ndf, True, True), row("NDF مؤثر eNDF", endf, True, True),
        row("ADF", adf, True), row("لیگنین", lignin, True), row("نشاسته", starch), row("قند محلول WSC", sugar),
        row("NFC تقریبی", nfc), row("چربی خام EE", ee), row("اسیدهای چرب", fa), row("خاکستر", ash)]
    indices = [["ماده خشک جیره (٪)", None], ["علوفه (٪DM)", forage], ["ME (Mcal/kg)", ratio(me, dm)],
        ["NEL (Mcal/kg)", per_dm("An_NEIn", 1)], ["MP (٪DM)", ratio(mp, dm * 1000, 100)],
        ["نسبت ADF به NDF", ratio(adf, ndf)], ["DCAD (mEq/kg)", res.get("An_DCADmeq")]]

    supply = [me, mp]
    need = [res.get("Trg_MEuse"), res.get("An_MPuse_g_Trg")]
    balance = [["تأمین", me, mp],
        ["نگهداری", value(out, "An_MEmUse"), value(out, "An_MPm_g_Trg", "An_MPmUse_g_Trg")],
        ["آبستنی", value(out, "Gest_MEuse", "An_MEgain_Gest"), value(out, "Gest_MPUse_g_Trg")],
        ["تولید شیر", value(out, "Trg_Mlk_MEout", "Mlk_MEout_Trg", "Trg_Mlk_MEUse"), value(out, "Trg_Mlk_MPUse_g", "Mlk_MPUse_g_Trg")],
        ["رشد و ذخایر", value(out, "An_MEgain", "Trg_MEuse_Body", "An_MEgain_Trg"), value(out, "Body_MPUse_g_Trg", "An_MPuse_g_Trg_Body")],
        ["کل نیاز"] + need,
        ["مازاد یا کمبود"] + [None if s is None or n is None else s - n for s, n in zip(supply, need)],
        ["درصد تأمین نیاز"] + [ratio(s, n, 100) for s, n in zip(supply, need)]]

    fat = value(out, "Mlk_Fat_g")
    protein = value(out, "Mlk_NP_g")
    ecm = None if None in (milk, fat, protein) else 0.327 * milk + 12.97 * fat / 1000 + 7.65 * protein / 1000
    production = [["ECM (kg)", ecm], ["چربی شیر (g)", fat], ["پروتئین شیر (g)", protein], ["ECM به ماده خشک", ratio(ecm, dm)]]

    # Intake and requirement are both on a diet basis, in the same unit. The requirement is the amount
    # this ration would have to supply: intake x requirement / supply of what the model compares.
    def mineral(label, key, scale):
        level = mean("Fd_" + key)
        intake = None if level is None else level * dm * scale
        need_m, bal = value(out, f"An_{key}_req"), value(out, f"An_{key}_bal")
        pct = None if need_m is None or bal is None or need_m <= 0 else (need_m + bal) / need_m * 100
        if pct and intake:
            need = intake / pct * 100
        else:
            need = need_m if key in ("S", "Co", "I", "Se") else None
        return [label, level, intake, need, None if pct is None else f"{pct:.0f}%"]
    head = lambda unit, amount: ["عنصر", f"غلظت ({unit})", f"دریافت ({amount})", f"نیاز ({amount})", "٪ نیاز"]
    macro = [mineral(k, k, 10) for k in ("Ca", "P", "Mg", "K", "Na", "Cl", "S")]
    micro = [mineral(k, k, 1) for k in ("Fe", "Mn", "Cu", "Zn", "I", "Se", "Co")]
    vitamins = [mineral("ویتامین A", "VitA", 0.001), mineral("ویتامین D", "VitD", 0.001), mineral("ویتامین E", "VitE", 1)]

    n_in = None if cp is None else cp * dm * 10 / 6.25
    n_milk = ratio(value(out, "Mlk_NP_g"), 0.95 * 6.38)  # crude protein / 6.38
    n_urine = value(out, "Ur_Nout_g", "Ur_Nend_g", "Ur_N_g")
    n_fecal = value(out, "Fe_N_g", "Fe_Nout_g", "Fe_N")
    p_in = None if mean("Fd_P") is None else mean("Fd_P") * dm * 10
    p_milk = value(out, "Mlk_P_g", "An_P_l", "An_P_Lact")
    p_urine = value(out, "Ur_P_m")
    p_fecal = value(out, "Fe_P_g", "Fe_P")
    excretion = [["مصرف (g)", n_in, p_in], ["در شیر (g)", n_milk, p_milk], ["ادرار (g)", n_urine, p_urine],
        ["مدفوع (g)", n_fecal, p_fecal], ["کل کود (g)", total(n_urine, n_fecal), total(p_urine, p_fecal)],
        ["بازده تولیدی (٪)", ratio(n_milk, n_in, 100), ratio(p_milk, p_in, 100)]]
    ch4 = value(out, "CH4out_g", "An_CH4out_g", "CH4_g")
    gas = [["متان (g/روز)", ch4], ["متان (Mcal/روز)", value(out, "An_GasEOut", "CH4out_Mcal", "An_GasE_Out")],
        ["متان (g به ازای هر kg شیر)", ratio(ch4, milk)], ["کود تر (kg/روز)", value(out, "Man_out")]]

    table = lambda title, head, rows: {"title": title, "head": head, "rows": rows}
    d = detail_reports(out, animal, dm)
    # Each feed's share of the effective NDF, with the factor that was used.
    feed_ndf = [k * f * ef.get(n, 0) for n, k, f in zip(diet[name_col], kg, f_ndf)] if ef else []
    effective = [[n, ef[n], float(v / sum(feed_ndf) * 100) if sum(feed_ndf) else None]
                 for n, v, k in zip(diet[name_col], feed_ndf, kg) if k > 0]
    return {
        "results": [table("اجزای شیر", ["شاخص", "مقدار"], production)],
        "r_diet": [table("شاخص‌های جیره", ["شاخص", "مقدار"], indices),
                   table("مواد مغذی", ["ماده مغذی", "گرم در روز", "٪DM", "٪NDF", "٪ وزن بدن"], nutrients)],
        "r_ep": [table("موازنه انرژی و پروتئین", ["", "ME (Mcal)", "MP (g)"], balance), d["partition"], d["sources"], d["protein"]],
        "r_aa": d["amino"],
        "r_fa": [d["fatty"]],
        "r_min": [table("مواد معدنی پرمصرف", head("٪DM", "g"), macro),
                  table("مواد معدنی کم‌مصرف", head("ppm", "mg"), micro),
                  table("ویتامین‌ها", ["ویتامین", "غلظت (IU/kg)", "دریافت (KIU؛ E: IU)", "نیاز (KIU؛ E: IU)", "٪ نیاز"], vitamins)],
        "r_feeds": d["feeds"][:2] + [table("NDF مؤثر (برآورد)", ["خوراک", "ضریب", "٪ از eNDF"], effective)] + d["feeds"][2:],
        "r_env": [table("دفع نیتروژن و فسفر", ["", "N", "P"], excretion),
                  table("گاز و کود", ["شاخص", "مقدار"], gas)],
    }

def shared_inputs(diet_json, feeds_json="{}"):
    """Ration figures the risk checklist can use, from the library alone (no model run needed)."""
    diet = pd.DataFrame(json.loads(diet_json))
    feeds = json.loads(feeds_json)
    library = edited_library(feeds) if feeds else LIB
    name_col = diet.columns[0]
    dm, kg, column, mean = composition(diet, library, name_col, "kg_user")
    out = {}
    def put(key, value, digits=1):
        if value is not None and math.isfinite(value):
            out[key] = str(round(float(value), digits))
    put("starch", mean("Fd_St"))
    conc, ndf = column("Fd_Conc"), column("Fd_NDF")
    if conc is not None and ndf is not None:
        put("fndf", (kg * ndf * (1 - conc / 100)).sum() / dm)
    parts = [mean(c) for c in ("Fd_CP", "Fd_CFat", "Fd_NDF", "Fd_Ash")]
    if None not in parts:
        put("nfc", max(100 - sum(parts), 0))
    k, na, cl, s = (mean(c) for c in ("Fd_K", "Fd_Na", "Fd_Cl", "Fd_S"))
    if None not in (k, na, cl, s):
        put("dcad", (k / 0.039 + na / 0.023 - cl / 0.0355 - s / 0.016) * 10, 0)
    fa = column("Fd_FA")
    unsaturated = [column(f"Fd_{c}_FA") for c in ("C161", "C181t", "C181c", "C182", "C183")]
    if fa is not None and all(u is not None for u in unsaturated):
        grams = kg * fa / 100 * 1000
        ufa = float((grams * sum(unsaturated) / 100).sum())
        put("c182", float((grams * unsaturated[3] / 100).sum()), 0)
        put("tufa", ufa, 0)
        if grams.sum():
            put("ufashare", ufa / float(grams.sum()) * 100)
    # Sodium bicarbonate as fed, when the ration has it as its own ingredient.
    fed_dm = column("Fd_DM")
    bicarb = sum(float(a) / ((float(d) or 100) / 100) * 1000
                 for name, a, d in zip(diet[name_col], kg, fed_dm if fed_dm is not None else [100] * len(kg))
                 if "bicarbonate" in str(name).lower())
    if bicarb:
        put("bicarb", bicarb, 0)
    return json.dumps(out)

# ---- energy, fatty acid, protein, amino acid and per-feed reports ----
AA = ["Arg", "His", "Ile", "Leu", "Lys", "Met", "Phe", "Thr", "Trp", "Val"]

def aa_values(out, name):
    """A per-amino-acid model result as {name: number}; missing entries are None."""
    try:
        v = out.get_value(name)
        items = v.to_dict() if hasattr(v, "to_dict") else dict(zip(AA, v))
        return {a: (float(items[a]) if a in items and math.isfinite(float(items[a])) else None) for a in AA}
    except Exception:
        MISSING.append(name)
        return {a: None for a in AA}

def detail_reports(out, animal, dm):
    table = lambda title, head, rows: {"title": title, "head": head, "rows": rows}
    share = lambda part, whole: ratio(part, whole, 100)

    # 1. Energy
    ge, de, me = value(out, "An_GEIn"), value(out, "An_DEIn"), value(out, "An_MEIn")
    gas = value(out, "An_GasEOut")
    urine = None if None in (de, me, gas) else de - me - gas
    partition = [["انرژی ناخالص GE", ge, share(ge, ge)],
        ["اتلاف مدفوع", None if None in (ge, de) else ge - de, share(None if None in (ge, de) else ge - de, ge)],
        ["انرژی قابل هضم DE", de, share(de, ge)], ["اتلاف گاز", gas, share(gas, ge)],
        ["اتلاف ادرار", urine, share(urine, ge)], ["انرژی متابولیسمی ME", me, share(me, ge)]]
    sources = []
    for label, name in (("NDF", "An_DENDFIn"), ("نشاسته", "An_DEStIn"), ("اسیدهای چرب", "An_DEFAIn"),
                        ("پروتئین حقیقی", "An_DETPIn"), ("ازت غیرپروتئینی", "An_DENPNCPIn"), ("سایر مواد آلی", "An_DErOMIn")):
        v = value(out, name)
        sources.append([label, v, share(v, de)])

    # 2. Fatty acids (model intakes are kg/d)
    total_fa = value(out, "Dt_FAIn")
    profile = []
    for label, code in (("C12:0", "C120"), ("C14:0", "C140"), ("C16:0", "C160"), ("C16:1", "C161"), ("C18:0", "C180"),
                        ("C18:1 trans", "C181t"), ("C18:1 cis", "C181c"), ("C18:2", "C182"), ("C18:3", "C183"), ("سایر", "OtherFA"),
                        ("جمع اشباع SFA", "SatFA"), ("جمع تک‌غیراشباع MUFA", "MUFA"), ("جمع چندغیراشباع PUFA", "PUFA")):
        eaten, digested = value(out, f"Dt_{code}In"), value(out, f"Dt_Dig{code}In")
        profile.append([label, None if eaten is None else eaten * 1000, share(eaten, total_fa), None if digested is None else digested * 1000])
    profile.append(["کل اسیدهای چرب", None if total_fa is None else total_fa * 1000, 100.0 if total_fa else None, None])

    # 3. Protein
    mp = value(out, "An_MPIn_g")
    microbial = value(out, "Du_idMiTP_g")
    rup_digestible = None if None in (mp, microbial) else mp - microbial
    supply = [["RDP", value(out, "An_RDPIn_g"), None], ["RUP", value(out, "An_RUPIn_g"), None],
        ["پروتئین خام میکروبی", value(out, "Du_MiCP_g"), None],
        ["MP از پروتئین میکروبی", microbial, share(microbial, mp)],
        ["MP از RUP قابل هضم", rup_digestible, share(rup_digestible, mp)], ["کل MP", mp, share(mp, mp)]]

    # 4. Amino acid flows
    mic, rup, endo, flow = (aa_values(out, n) for n in ("Du_AAMic", "Dt_AARUPIn", "Du_AAEndP", "Du_AA"))
    id_mic, id_rup, absorbed = (aa_values(out, n) for n in ("Du_IdAAMic", "Dt_IdAARUPIn", "Abs_AA_g"))
    flows = [[a, mic[a], rup[a], endo[a], flow[a]] for a in AA]
    digestible = [[a, id_mic[a], id_rup[a], absorbed[a], ratio(absorbed[a], mp, 100)] for a in AA]
    digestible.append(["Lys به Met", None, None, ratio(absorbed["Lys"], absorbed["Met"]), None])

    # 5. Efficiency
    used, target_abs = aa_values(out, "An_AAUse_g"), aa_values(out, "Trg_AbsAA_g")
    try:
        target_eff = dict(zip(AA, (float(x) * 100 for x in out.get_value("Trg_AbsAA_NPxprtAA"))))
    except Exception:
        target_eff = {a: None for a in AA}
    efficiency = [[a, absorbed[a], target_abs[a], used[a], ratio(used[a], absorbed[a], 100), target_eff.get(a)] for a in AA]

    # 6. Milk protein, and what a few extra grams of absorbed amino acid would add.
    predicted, target = value(out, "Mlk_NP_g"), value(out, "Trg_Mlk_NP_g")
    milk_protein = [["پیش‌بینی پروتئین شیر (g)", predicted], ["هدف پروتئین شیر (g)", target],
        ["پیش‌بینی منهای هدف (g)", None if None in (predicted, target) else predicted - target]]
    response = []
    k2 = value(out, "mPrt_k_EAA2")
    k = aa_values(out, "mPrt_k_AA")
    for a in ("His", "Ile", "Leu", "Lys", "Met"):
        x = absorbed[a]
        gain = None if None in (x, k[a], k2) else k[a] * 5 + k2 * ((x + 5) ** 2 - x ** 2)
        response.append([a, x, gain])

    # 7 and 8. Share of each feed, from the model's own per-feed intakes.
    feeds = out.get_value("feed_data")
    feeds = feeds[feeds["kg_user"].astype(float) > 0].copy()
    # The package's per-feed DE is wrong for some feeds (meat and bone meal came out near 80 Mcal/kg),
    # so shares use the library's own DE value.
    if "Fd_DE_Base" in feeds.columns:
        feeds["Fd_DEIn_library"] = pd.to_numeric(feeds["Fd_DE_Base"], errors="coerce") * feeds["Fd_DMIn"]
    names = feeds["Feedstuff"].tolist()
    def shares(title, columns):
        values = []
        for _, column in columns:
            if column in feeds.columns:
                v = pd.to_numeric(feeds[column], errors="coerce").fillna(0).clip(lower=0)
                values.append([float(x / v.sum() * 100) if v.sum() > 0 else None for x in v])
            else:
                MISSING.append(column)
                values.append([None] * len(names))
        return table(title + " (٪ از کل)", ["خوراک"] + [label for label, _ in columns],
                     [[n] + [col[i] for col in values] for i, n in enumerate(names)])

    return {
        "partition": table("تجزیه انرژی (Mcal/روز)", ["جزء", "Mcal", "٪ از GE"], partition),
        "sources": table("منشأ انرژی قابل هضم", ["منبع", "Mcal", "٪ از DE"], sources),
        "fatty": table("اسیدهای چرب", ["اسید چرب", "g/روز", "٪ کل", "قابل هضم g"], profile),
        "protein": table("تأمین پروتئین", ["جزء", "g/روز", "٪ از MP"], supply),
        "amino": [table("اسید آمینه قابل جذب (g)", ["AA", "میکروبی", "RUP", "کل", "٪ MP"], digestible),
                  table("جریان اسید آمینه به دوازدهه (g)", ["AA", "میکروبی", "RUP", "آندوژن", "کل"], flows),
                  table("بازده استفاده از اسیدهای آمینه", ["AA", "تأمین g", "نیاز g", "مصرف خالص g", "بازده ٪", "بازده هدف ٪"], efficiency),
                  table("پیش‌بینی پروتئین شیر", ["شاخص", "مقدار"], milk_protein),
                  table("اثر ۵ گرم اسید آمینه قابل جذب بیشتر", ["AA", "تأمین فعلی g", "افزایش پروتئین شیر g"], response)],
        "feeds": [shares("انرژی و پروتئین", [("DE", "Fd_DEIn_library"), ("CP", "Fd_CPIn"), ("RDP", "Fd_RDPIn"), ("RUP", "Fd_RUPIn")]),
                    shares("الیاف، نشاسته و چربی", [("NDF", "Fd_NDFIn"), ("نشاسته", "Fd_StIn"), ("اسید چرب", "Fd_FAIn")]),
                    shares("مواد معدنی پرمصرف", [("Ca", "Fd_CaIn"), ("P", "Fd_PIn"), ("Mg", "Fd_MgIn"), ("K", "Fd_KIn")]),
                    shares("سدیم، کلر و گوگرد", [("Na", "Fd_NaIn"), ("Cl", "Fd_ClIn"), ("S", "Fd_SIn")]),
                    shares("مواد معدنی کم‌مصرف", [("Fe", "Fd_FeIn"), ("Mn", "Fd_MnIn"), ("Cu", "Fd_CuIn"), ("Zn", "Fd_ZnIn")]),
                    shares("سلنیوم، کبالت و ید", [("Se", "Fd_SeIn"), ("Co", "Fd_CoIn"), ("I", "Fd_IIn")])],
    }
