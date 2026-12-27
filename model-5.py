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

def run(diet_json, animal_json, feeds_json="{}"):
    global LAST
    diet = pd.DataFrame(json.loads(diet_json))
    animal = copy.deepcopy(ANIMAL)
    animal.update(json.loads(animal_json))
    # Intake is what the user entered, so feed cost and nutrition describe the same ration.
    animal["DMI"] = float(diet["kg_user"].sum())
    equations = copy.deepcopy(EQ)
    if "DMIn_eqn" in equations:
        equations["DMIn_eqn"] = 0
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
        res["Reports"] = reports(LAST, diet, animal, library, res)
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

def reports(out, diet, animal, library, res):
    MISSING.clear()
    name_col, kg_col = diet.columns[0], "kg_user"
    dm, kg, column, mean = composition(diet, library, name_col, kg_col)
    cp, ee, ndf, adf, lignin, ash = (mean(c) for c in ("Fd_CP", "Fd_CFat", "Fd_NDF", "Fd_ADF", "Fd_Lg", "Fd_Ash"))
    starch, sugar, fa = mean("Fd_St"), mean("Fd_WSC"), mean("Fd_FA")
    conc, f_ndf = column("Fd_Conc"), column("Fd_NDF")
    forage = None if conc is None else float((kg * (1 - conc / 100)).sum() / dm * 100)
    forage_ndf = None if conc is None or f_ndf is None else float((kg * f_ndf * (1 - conc / 100)).sum() / dm)
    nfc = None if None in (cp, ee, ndf, ash) else max(100 - cp - ee - ndf - ash, 0)
    bw = float(animal.get("An_BW") or 0)
    milk = res.get("Mlk_Prod_comp")
    mp, me = res.get("An_MPIn_g"), res.get("An_MEIn")

    rdp = ratio(res.get("An_RDPIn_g"), dm * 1000, 100)
    nutrients = [["CP (٪DM)", cp], ["RDP (٪DM)", rdp], ["RUP (٪DM)", None if rdp is None or cp is None else cp - rdp],
        ["چربی خام EE (٪DM)", ee], ["اسیدهای چرب (٪DM)", fa], ["NDF (٪DM)", ndf], ["ADF (٪DM)", adf],
        ["لیگنین (٪DM)", lignin], ["لیگنین (٪NDF)", ratio(lignin, ndf, 100)], ["خاکستر (٪DM)", ash],
        ["NFC تقریبی (٪DM)", nfc], ["نشاسته (٪DM)", starch], ["قند محلول (٪DM)", sugar],
        ["علوفه (٪DM)", forage], ["NDF علوفه‌ای (٪DM)", forage_ndf], ["NDF علوفه‌ای (٪ کل NDF)", ratio(forage_ndf, ndf, 100)],
        ["NDF علوفه‌ای (٪ وزن بدن)", None if forage_ndf is None or not bw else forage_ndf * dm / bw],
        ["ME (Mcal/kg DM)", ratio(me, dm)]]

    pools = []
    for label, c in (("پروتئین بخش A", "Fd_CPARU"), ("پروتئین بخش B", "Fd_CPBRU"), ("پروتئین بخش C", "Fd_CPCRU")):
        v = column(c)
        grams = None if v is None or column("Fd_CP") is None else float((kg * column("Fd_CP") * v).sum() / 10)
        pools.append([label, grams, ratio(grams, dm * 1000, 100)])
    for label, pct in (("قند", sugar), ("نشاسته", starch), ("NDF", ndf), ("لیگنین", lignin), ("اسیدهای چرب", fa)):
        pools.append([label, None if pct is None else pct * dm * 10, pct])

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

    amino = []
    for aa in ("Met", "Lys", "His"):
        grams = value(out, f"An_Id{aa}In")
        amino.append([aa, grams, ratio(grams, mp, 100)])
    amino.append(["نسبت Lys به Met", ratio(amino[1][1], amino[0][1]), None])

    fat = value(out, "Mlk_Fat_g")
    protein = value(out, "Mlk_NP_g")
    ecm = None if None in (milk, fat, protein) else 0.327 * milk + 12.97 * fat / 1000 + 7.65 * protein / 1000
    production = [["شیر پیش‌بینی (kg)", milk], ["ECM (kg)", ecm], ["چربی شیر (g)", fat], ["پروتئین شیر (g)", protein],
        ["شیر به ماده خشک", ratio(milk, dm)], ["ECM به ماده خشک", ratio(ecm, dm)],
        ["MUN پیش‌بینی (mg/dL)", value(out, "An_MUN_pred", "Mlk_MUN_pred", "An_MUN")],
        ["پروتئین میکروبی قابل جذب (g)", value(out, "Du_idMiTP_g", "Du_idMiTP", "Du_idMiCP_g")]]

    minerals = []
    for label, key, unit, factor in (("Ca", "Ca", "%", 1), ("P", "P", "%", 1), ("Mg", "Mg", "%", 1), ("K", "K", "%", 1),
            ("S", "S", "%", 1), ("Na", "Na", "%", 1), ("Cl", "Cl", "%", 1), ("Fe", "Fe", "ppm", 1), ("Mn", "Mn", "ppm", 1),
            ("Cu", "Cu", "ppm", 1), ("Zn", "Zn", "ppm", 1), ("I", "I", "ppm", 1), ("Se", "Se", "ppm", 1), ("Co", "Co", "ppm", 1),
            ("ویتامین A", "VitA", "IU/kg", 1), ("ویتامین D", "VitD", "IU/kg", 1), ("ویتامین E", "VitE", "IU/kg", 1)):
        conc_value = mean("Fd_" + key)
        if conc_value is None:
            intake = None
        elif unit == "%":
            intake = f"{conc_value * dm * 10:.1f} g"
        elif unit == "ppm":
            intake = f"{conc_value * dm:.0f} mg"
        else:
            intake = f"{conc_value * dm / 1000:.1f} KIU"
        need_m, bal = value(out, f"An_{key}_req"), value(out, f"An_{key}_bal")
        pct = None if need_m is None or bal is None or need_m <= 0 else (need_m + bal) / need_m * 100
        minerals.append([label, None if conc_value is None else f"{conc_value:.2f} {unit}", intake, None if pct is None else f"{pct:.0f}%"])
    minerals.append(["DCAD (meq)", res.get("An_DCADmeq"), None, None])

    n_in = None if cp is None else cp * dm * 10 / 6.25
    n_milk = value(out, "Mlk_Nout_g", "Mlk_N_g")
    n_urine = value(out, "Ur_Nout_g", "Ur_Nend_g", "Ur_N_g")
    n_fecal = value(out, "Fe_N_g", "Fe_Nout_g", "Fe_N")
    p_in = None if mean("Fd_P") is None else mean("Fd_P") * dm * 10
    p_milk = value(out, "Mlk_P_g", "An_P_l", "An_P_Lact")
    p_urine = value(out, "Ur_P_g", "Ur_P")
    p_fecal = value(out, "Fe_P_g", "Fe_P")
    excretion = [["مصرف (g)", n_in, p_in], ["در شیر (g)", n_milk, p_milk], ["ادرار (g)", n_urine, p_urine],
        ["مدفوع (g)", n_fecal, p_fecal], ["کل کود (g)", total(n_urine, n_fecal), total(p_urine, p_fecal)],
        ["بازده تولیدی (٪)", ratio(n_milk, n_in, 100), ratio(p_milk, p_in, 100)]]
    ch4 = value(out, "CH4out_g", "An_CH4out_g", "CH4_g")
    gas = [["متان (g/روز)", ch4], ["متان (Mcal/روز)", value(out, "An_GasEOut", "CH4out_Mcal", "An_GasE_Out")],
        ["متان (g به ازای هر kg شیر)", ratio(ch4, milk)], ["مدفوع تر (kg)", value(out, "Man_Wet_out", "Fe_Wet", "Man_out_wet")],
        ["ادرار (kg)", value(out, "Ur_Volume_L", "Ur_out_kg", "Ur_Wa")]]

    table = lambda title, head, rows: {"title": title, "head": head, "rows": rows}
    return {
        "r_energy": [table("موازنه انرژی و پروتئین", ["", "ME (Mcal)", "MP (g)"], balance),
                     table("اسیدهای آمینه قابل جذب", ["اسیدآمینه", "g/روز", "٪ MP"], amino),
                     table("تولید و بازده", ["شاخص", "مقدار"], production)],
        "r_comp": [table("ترکیب مغذی جیره", ["ماده مغذی", "مقدار"], nutrients),
                   table("مخازن مواد مغذی (بر پایه کتابخانه NASEM)", ["بخش", "گرم", "٪DM"], pools)],
        "r_min": [table("مواد معدنی و ویتامین‌ها", ["عنصر", "غلظت", "دریافت", "٪ نیاز"], minerals)],
        "r_env": [table("دفع نیتروژن و فسفر", ["", "N", "P"], excretion),
                  table("گاز و کود", ["شاخص", "مقدار"], gas)],
    }

def diagnose():
    """Printed during the build: names that were not found, and likely alternatives."""
    seen = []
    for term in ("_req", "_bal", "Nout", "_N_g", "_P_g", "CH4", "GasE", "MPUse", "MPuse", "MEuse", "MEgain", "MUN", "idMi", "Man_", "Ur_", "Fe_"):
        try:
            seen += [str(x) for x in LAST.search(term)["Name"]]
        except Exception as e:
            seen.append("search failed: " + str(e))
            break
    return json.dumps({"missing": MISSING, "candidates": sorted(set(seen))[:400]})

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
