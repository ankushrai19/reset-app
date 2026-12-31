// Results catalog and the fixed rules that turn report results into habits.
// The AI (Stage 2) only extracts numbers; everything here is deterministic.
(function () {
  // Sex from the profile ("f" / "m" / null). Only used where a lab report gives no range of its own.
  // Women: HDL low under 50 mg/dL (MSD Manual, metabolic syndrome), haemoglobin low under 12 g/dL (WHO). Men or not set: 40 and 13.
  let SEX = null, AGE = null;
  // 3.55: age from the profile too (testosterone's default range depends on it)
  const setSex = (s, age) => { SEX = s === "f" || s === "m" ? s : null; const a = Number(age); AGE = age != null && age !== "" && isFinite(a) && a > 0 ? a : null; };
  // 3.55: testosterone by sex and age (MedlinePlus Medical Encyclopedia, testosterone test): men 17 to 50 years 249 to 836 ng/dL,
  // over 50 193 to 740; women 17 to 50 years 8.4 to 48.1, over 50 2.9 to 40.1. No sex or no age (or under 17): the report's range only.
  const testoR = () => { if (!SEX || AGE == null || AGE < 17) return [null, null]; const old = AGE > 50;
    return SEX === "m" ? (old ? [193, 740] : [249, 836]) : (old ? [2.9, 40.1] : [8.4, 48.1]); };
  // FSH, LH and estradiol: MedlinePlus gives one adult range for men only (FSH 1.5 to 12.4 mIU/mL, LH 1.8 to 8.6 IU/L, estradiol 10 to 50 pg/mL);
  // for women it depends on the cycle and menopause, which the app doesn't know, so women and sex not set keep the report's range only.
  const menR = (lo, hi) => (SEX === "m" ? [lo, hi] : [null, null]);

  // dir: which side of the range is a problem. "both" | "low" | "high"
  const CATALOG = {
    vitd:      { name: "Vitamin D", unit: "ng/mL", low: 30, high: 100, dir: "low", aka: ["vitamin d", "25-oh", "25 oh", "25-hydroxy", "cholecalciferol"], about: "Helps you absorb calcium for strong bones, and supports muscles and immunity. Made by your skin in sunlight." },
    b12:       { name: "Vitamin B12", unit: "pg/mL", low: 197, high: 771, dir: "low", aka: ["b12", "b-12", "cobalamin"], about: "Keeps nerves and red blood cells healthy. Found mainly in animal foods: eggs, dairy, fish, meat." },
    hba1c:     { name: "HbA1c", unit: "%", low: 4, high: 5.7, dir: "high", aka: ["hba1c", "hb a1c", "a1c", "glycated", "glycosylated"], about: "Your average blood sugar over the last 3 months. 5.7 to 6.4 is prediabetes; 6.5 and above is diabetes." },
    glucose:   { name: "Fasting glucose", unit: "mg/dL", low: 70, high: 100, dir: "both", aka: ["fasting blood sugar", "fasting glucose", "glucose fasting", "fbs", "fasting plasma glucose", "blood sugar fasting", "fasting sugar", "bsf", "fpg"], about: "Blood sugar after not eating overnight." },
    chol:      { name: "Total cholesterol", unit: "mg/dL", low: 0, high: 200, dir: "high", aka: ["total cholesterol", "cholesterol total", "cholesterol - total"], about: "All the cholesterol in your blood. The balance between HDL and LDL matters more than the total." },
    hdl:       { name: "HDL (good) cholesterol", unit: "mg/dL", get low() { return SEX === "f" ? 50 : 40; }, high: 60, dir: "low", aka: ["hdl"], about: "The clean-up cholesterol that carries fat away from arteries. Higher is better." },
    ldl:       { name: "LDL (bad) cholesterol", unit: "mg/dL", low: 0, high: 100, dir: "high", aka: ["ldl"], about: "The cholesterol that builds up in artery walls. Lower is better." },
    tg:        { name: "Triglycerides", unit: "mg/dL", low: 0, high: 150, dir: "high", aka: ["triglyceride"], about: "Fat your body makes from extra sugar, refined carbs and alcohol." },
    alt:       { name: "ALT / SGPT (liver)", unit: "U/L", low: 0, high: 45, dir: "high", aka: ["alt", "sgpt", "alanine"], about: "A liver enzyme. When high, the liver is under stress, most often from fatty liver or alcohol." },
    ast:       { name: "AST / SGOT (liver)", unit: "U/L", low: 0, high: 35, dir: "high", aka: ["ast", "sgot", "aspartate"], about: "Another liver enzyme; also rises after hard exercise." },
    ggt:       { name: "GGT (liver)", unit: "U/L", low: 0, high: 55, dir: "high", aka: ["ggt", "gamma"], about: "A liver enzyme that is especially sensitive to alcohol." },
    crp:       { name: "hs-CRP (inflammation)", unit: "mg/L", low: 0, high: 3, dir: "high", aka: ["crp", "hscrp", "c-reactive", "c reactive"], about: "Rises with inflammation anywhere in the body, including a recent cold or infection." },
    esr:       { name: "ESR (inflammation)", unit: "mm/hr", low: 0, high: 15, dir: "high", aka: ["esr", "sedimentation"], about: "A general inflammation test." },
    calcium:   { name: "Calcium", unit: "mg/dL", low: 8.8, high: 10.6, dir: "both", aka: ["calcium"], about: "For bones, muscles and nerves. Low calcium often follows low vitamin D." },
    phosphorus:{ name: "Phosphorus", unit: "mg/dL", low: 2.5, high: 4.5, dir: "both", aka: ["phosphorus", "phosphate"], about: "Works with calcium to build bone." },
    tsh:       { name: "TSH (thyroid)", unit: "µIU/mL", low: 0.54, high: 5.3, dir: "both", aka: ["tsh", "thyroid stimulating"], about: "Shows how hard the body is pushing the thyroid. Out of range needs a doctor's review." },
    creatinine:{ name: "Creatinine (kidney)", unit: "mg/dL", get low() { return SEX === "f" ? 0.5 : 0.7; }, high: 1.2, dir: "both", aka: ["creatinine"], about: "A waste product filtered by the kidneys." },
    egfr:      { name: "eGFR (kidney filtering)", unit: "mL/min", low: 90, high: 200, dir: "low", aka: ["egfr", "glomerular"], about: "How well your kidneys filter blood. 90 and above is normal." },
    uric:      { name: "Uric acid", unit: "mg/dL", low: 3.5, high: 7.2, dir: "high", aka: ["uric"], about: "High levels can cause gout and kidney stones." },
    hb:        { name: "Haemoglobin", unit: "g/dL", get low() { return SEX === "f" ? 12 : 13; }, get high() { return SEX === "f" ? 15.1 : 17; }, dir: "both", aka: ["haemoglobin", "hemoglobin", "hb"], about: "Carries oxygen in red blood cells. Low means anaemia." },
    iron:      { name: "Iron", unit: "µg/dL", low: 65, high: 175, dir: "low", aka: ["iron", "serum iron"], about: "Needed to make haemoglobin." },
    ferritin:  { name: "Ferritin (iron stores)", unit: "ng/mL", low: 30, high: 400, dir: "low", aka: ["ferritin"], about: "Your body's iron reserve." },
    // 3.39, batch 1: full blood count, liver and kidney. Names are matched by FIRST below (aka stays empty).
    // Ranges: MedlinePlus Medical Encyclopedia (RBC count, WBC count, platelet count, hematocrit, RBC indices, blood
    // differential, bilirubin, ALP, total protein, albumin, BUN), checked Dec 2026. labOnly: no checked default, so only
    // the lab's own range decides (no range on the report: no status).
    rbc:       { name: "Red blood cells (RBC)", unit: "million/µL", get low() { return SEX === "f" ? 3.8 : 4.2; }, get high() { return SEX === "f" ? 5.1 : 5.7; }, dir: "both", aka: [], cbc: true, about: "How many red blood cells carry oxygen around your body." },
    wbc:       { name: "White blood cells (WBC)", unit: "thousand/µL", low: 4.5, high: 11, dir: "both", aka: [], cbc: true, about: "Cells that fight infection. The count rises with most infections and inflammation." },
    // 3.57: MedlinePlus "MPV Blood Test" (no default range given, so only the lab's range judges it)
    mpv:       { name: "MPV (platelet size)", unit: "fL", low: null, high: null, labOnly: true, dir: "both", aka: [], cbc: true, about: "The average size of your platelets. Newly made platelets are larger than older ones." },
    plt:       { name: "Platelets", unit: "thousand/µL", low: 150, high: 400, dir: "both", aka: [], cbc: true, about: "Small cells that help your blood clot." },
    hct:       { name: "Haematocrit (PCV)", unit: "%", get low() { return SEX === "f" ? 34 : 37; }, get high() { return SEX === "f" ? 43 : 48; }, dir: "both", aka: [], cbc: true, about: "How much of your blood is made up of red blood cells." },
    mcv:       { name: "MCV (red cell size)", unit: "fL", low: 79, high: 95, dir: "both", aka: [], cbc: true, about: "The average size of your red blood cells. It helps tell different kinds of anaemia apart." },
    mch:       { name: "MCH (haemoglobin per cell)", unit: "pg", get low() { return SEX === "f" ? 26 : 27; }, high: 33, dir: "both", aka: [], cbc: true, about: "The average amount of haemoglobin in each red blood cell." },
    mchc:      { name: "MCHC (haemoglobin concentration)", unit: "g/dL", low: 32, high: 36, dir: "both", aka: [], cbc: true, about: "How concentrated the haemoglobin is inside your red blood cells." },
    rdw:       { name: "RDW (red cell size spread)", unit: "%", low: null, high: null, labOnly: true, dir: "high", aka: [], cbc: true, about: "How much your red blood cells vary in size. A low RDW is not a sign of anaemia." },
    neut:      { name: "Neutrophils", unit: "%", low: 40, high: 60, dir: "both", aka: [], cbc: true, about: "The most common white blood cells. They fight infections, mainly from bacteria." },
    lymph:     { name: "Lymphocytes", unit: "%", low: 20, high: 40, dir: "both", aka: [], cbc: true, about: "White blood cells that fight infections, mainly from viruses." },
    mono:      { name: "Monocytes", unit: "%", low: 2, high: 8, dir: "high", aka: [], cbc: true, about: "White blood cells that clear away germs and damaged cells." },
    eos:       { name: "Eosinophils", unit: "%", low: 1, high: 4, dir: "high", aka: [], cbc: true, about: "White blood cells that rise with allergies and some infections caused by worms or other parasites." },
    baso:      { name: "Basophils", unit: "%", low: 0.5, high: 1, dir: "high", aka: [], cbc: true, about: "The rarest white blood cells. They take part in allergic reactions." },
    bili:      { name: "Bilirubin, total (liver)", unit: "mg/dL", low: 0.1, high: 1.2, dir: "high", aka: [], about: "A yellow substance made when old red blood cells break down. The liver clears it. High levels cause jaundice (yellow skin and eyes)." },
    dbili:     { name: "Bilirubin, direct (liver)", unit: "mg/dL", low: 0, high: 0.3, dir: "high", aka: [], about: "The part of bilirubin the liver has already processed." },
    ibili:     { name: "Bilirubin, indirect (liver)", unit: "mg/dL", low: null, high: null, labOnly: true, dir: "high", aka: [], about: "The part of bilirubin the liver hasn't processed yet." },
    alp:       { name: "ALP (liver and bone)", unit: "U/L", low: 40, high: 129, dir: "both", aka: [], about: "An enzyme from the liver and bones. Growing children and pregnant women normally have higher levels." },
    tprot:     { name: "Total protein", unit: "g/dL", low: 6.5, high: 8.1, dir: "both", aka: [], about: "All the protein in the fluid part of your blood: albumin and globulins." },
    alb:       { name: "Albumin", unit: "g/dL", low: 3.4, high: 5.4, dir: "both", aka: [], about: "A protein made by the liver. It keeps fluid inside blood vessels and carries substances in the blood." },
    glob:      { name: "Globulin", unit: "g/dL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "Proteins that help fight infection and carry substances in the blood." },
    agratio:   { name: "A/G ratio", unit: "", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "Albumin compared with globulin. It is worked out from those two results." },
    bun:       { name: "BUN (kidney)", unit: "mg/dL", low: 6, high: 20, dir: "both", aka: [], about: "Urea nitrogen: a waste product from protein that the kidneys remove." },
    urea:      { name: "Urea (kidney)", unit: "mg/dL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "A waste product from protein that the kidneys remove. Labs in India often report urea instead of BUN." },
    // batch 2: thyroid, iron studies, salts (electrolytes), sugar after meals and insulin, folate. Ranges: MedlinePlus Medical
    // Encyclopedia (free T4, T3, TIBC, sodium, potassium, chloride, CO2, magnesium, folic acid, C-peptide), checked Dec 2026.
    ft4:       { name: "Free T4 (thyroid)", unit: "ng/dL", low: 0.8, high: 1.9, dir: "both", aka: [], about: "The main hormone the thyroid makes, the part that is free to act in the body. It is read together with TSH." },
    ft3:       { name: "Free T3 (thyroid)", unit: "pg/mL", low: 2.1, high: 4.4, dir: "both", aka: [], about: "The active thyroid hormone, the part that is free to act in the body. It is read together with TSH and T4." },
    t3:        { name: "T3, total (thyroid)", unit: "ng/dL", low: 78, high: 158, dir: "both", aka: [], about: "All the T3 thyroid hormone in your blood. It is read together with TSH and T4." },
    t4:        { name: "T4, total (thyroid)", unit: "µg/dL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "All the T4 thyroid hormone in your blood. It is read together with TSH." },
    antitpo:   { name: "Anti-TPO (thyroid antibodies)", unit: "IU/mL", low: null, high: null, labOnly: true, dir: "high", aka: [], about: "Antibodies against the thyroid. A raised level may mean the immune system is attacking the thyroid (Hashimoto's disease)." },
    tibc:      { name: "TIBC (iron binding)", unit: "µg/dL", get low() { return SEX === "f" ? 149 : 171; }, get high() { return SEX === "f" ? 492 : 505; }, dir: "both", aka: [], about: "How much iron your blood could carry. It usually goes up when the body is short of iron." },
    tsat:      { name: "Transferrin saturation (iron)", unit: "%", get low() { return SEX === "f" ? 15 : 20; }, get high() { return SEX === "f" ? 45 : 50; }, dir: "both", aka: [], about: "How much of the blood's iron-carrying protein is filled with iron." },
    uibc:      { name: "UIBC (iron binding)", unit: "µg/dL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "The part of the blood's iron-carrying capacity that is still free. It is read with iron and TIBC." },
    sodium:    { name: "Sodium (salt)", unit: "mmol/L", low: 135, high: 145, dir: "both", aka: [], about: "A salt that keeps the balance of water in your body and helps nerves and muscles work." },
    potassium: { name: "Potassium", unit: "mmol/L", low: 3.7, high: 5.2, dir: "both", aka: [], about: "A salt that the heart, nerves and muscles need to work. The kidneys keep its level steady." },
    chloride:  { name: "Chloride", unit: "mmol/L", low: 98, high: 107, dir: "both", aka: [], about: "A salt that works with sodium to keep fluids and the acid balance of the blood steady." },
    bicarb:    { name: "Bicarbonate (CO2)", unit: "mmol/L", low: 23, high: 29, dir: "both", aka: [], about: "Shows the acid balance of your blood. The kidneys and lungs keep it steady." },
    mg:        { name: "Magnesium", unit: "mg/dL", low: 1.7, high: 2.2, dir: "both", aka: [], about: "A mineral that muscles, nerves, the heart and bones need." },
    ppbs:      { name: "Sugar after a meal (PP)", unit: "mg/dL", low: null, high: null, labOnly: true, dir: "high", aka: [], about: "Blood sugar about 2 hours after a meal. It shows how well your body handles the sugar from food." },
    rbs:       { name: "Random blood sugar", unit: "mg/dL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "Blood sugar at any time of day, whenever you last ate." },
    insulin:   { name: "Insulin, fasting", unit: "µIU/mL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "The hormone that moves sugar from the blood into the cells. It is read together with your blood sugar." },
    cpep:      { name: "C-peptide", unit: "ng/mL", low: 0.3, high: 3.3, dir: "both", aka: [], about: "Made along with insulin, so it shows how much insulin your body makes. It is not used to diagnose diabetes." },
    folate:    { name: "Folate (folic acid)", unit: "ng/mL", low: 2.7, high: 17, dir: "low", aka: [], about: "A B vitamin the body needs to make red blood cells. Found in green leafy vegetables, dals and beans." },
    // batch 4: heart extras, hormones, pancreas, clotting. Ranges: MedlinePlus Medical Encyclopedia (Lp(a), ApoB, LDH, prolactin,
    // PTH, amylase, lipase, PT and INR, PTT, fibrinogen), checked Dec 2026. Tests whose range depends on age, sex, the time of day
    // or the menstrual cycle (testosterone, FSH, LH, estradiol, cortisol), homocysteine and CK are judged only by the lab's range.
    lpa:       { name: "Lipoprotein(a) (heart)", unit: "mg/dL", low: null, high: 30, dir: "high", aka: [], about: "A kind of fat-carrying particle in the blood. Your level is inherited through your genes and is not changed by weight, diet or exercise." },
    apob:      { name: "ApoB (heart)", unit: "mg/dL", low: null, high: 150, dir: "high", aka: [], about: "The protein in LDL and similar particles that carry cholesterol around the body. It helps your doctor see the type of high cholesterol." },
    homocys:   { name: "Homocysteine", unit: "µmol/L", low: null, high: null, labOnly: true, dir: "high", aka: [], about: "A substance that vitamins B6, B12 and folic acid break down. It goes up when you are short of one of them." },
    ck:        { name: "Creatine kinase (CK)", unit: "U/L", low: null, high: null, labOnly: true, dir: "high", aka: [], about: "An enzyme found mainly in the muscles, heart and brain. It leaks into the blood when muscle is injured or stressed." },
    ldh:       { name: "Lactate dehydrogenase (LDH)", unit: "U/L", low: null, high: 220, dir: "high", aka: [], about: "A protein found in many tissues. A raised level shows that some tissue in the body is damaged, not which one." },
    testo:     { name: "Testosterone, total", unit: "ng/dL", get low() { return testoR()[0]; }, get high() { return testoR()[1]; }, get labOnly() { return this.low == null; }, dir: "both", aka: [], about: "A hormone made by both men and women, mostly by the testicles in men and the ovaries in women. The normal level depends on your age and sex." },
    fsh:       { name: "FSH (hormone)", unit: "mIU/mL", get low() { return menR(1.5, 12.4)[0]; }, get high() { return menR(1.5, 12.4)[1]; }, get labOnly() { return this.low == null; }, dir: "both", aka: [], about: "A hormone from the pituitary gland. In women it helps manage the menstrual cycle and the ovaries; in men it helps make sperm. The normal level depends on your age, sex and cycle." },
    lh:        { name: "LH (hormone)", unit: "mIU/mL", get low() { return menR(1.8, 8.6)[0]; }, get high() { return menR(1.8, 8.6)[1]; }, get labOnly() { return this.low == null; }, dir: "both", aka: [], about: "A hormone from the pituitary gland. In women it starts the release of an egg; in men it is checked for fertility. The normal level depends on your age, sex and cycle." },
    e2:        { name: "Estradiol (hormone)", unit: "pg/mL", get low() { return menR(10, 50)[0]; }, get high() { return menR(10, 50)[1]; }, get labOnly() { return this.low == null; }, dir: "both", aka: [], about: "The main form of the hormone estrogen. The normal level depends on your sex, age, menstrual cycle and menopause." },
    prl:       { name: "Prolactin (hormone)", unit: "ng/mL", low: null, get high() { return SEX === "f" ? 25 : 20; }, dir: "high", aka: [], about: "A hormone from the pituitary gland that helps make breast milk. It is checked for irregular periods, fertility, low sex drive and pituitary problems." },
    cortisol:  { name: "Cortisol (hormone)", unit: "µg/dL", low: null, high: null, labOnly: true, dir: "both", aka: [], about: "A stress hormone made by the adrenal glands. Its level changes through the day, so the time the blood was taken matters." },
    pth:       { name: "Parathyroid hormone (PTH)", unit: "pg/mL", low: 10, high: 65, dir: "both", aka: [], about: "A hormone from four small glands in the neck. It controls the calcium, phosphorus and vitamin D in your blood." },
    amylase:   { name: "Amylase (pancreas)", unit: "U/L", low: 40, high: 140, dir: "both", aka: [], about: "An enzyme that helps digest starch, made mostly in the pancreas and the glands that make saliva. It is checked mainly for pancreatitis." },
    lipase:    { name: "Lipase (pancreas)", unit: "U/L", low: null, high: 160, dir: "high", aka: [], about: "An enzyme the pancreas makes to help the body take in fat. It rises when the pancreas is damaged, most often in pancreatitis." },
    pt:        { name: "Prothrombin time (PT, clotting)", unit: "sec", low: null, high: 13.5, dir: "high", aka: [], about: "How many seconds your blood takes to clot. It is used to check bleeding problems, the liver, and the blood thinner warfarin." },
    inr:       { name: "INR (clotting)", unit: "", low: null, high: 1.1, dir: "high", aka: [], about: "The prothrombin time written in a way that is the same in every lab. If you take warfarin, your doctor keeps it higher on purpose." },
    aptt:      { name: "APTT (clotting)", unit: "sec", low: null, high: 35, dir: "high", aka: [], about: "How many seconds your blood takes to clot, checking a different part of clotting than PT. It is also used with the blood thinner heparin." },
    fibrinogen:{ name: "Fibrinogen (clotting)", unit: "mg/dL", low: 200, high: 400, dir: "both", aka: [], about: "A protein made by the liver that helps blood clots form and stop bleeding." },
    // 3.46: absolute counts of each kind of white blood cell (the number per microlitre, not the share).
    // 3.55: defaults from the MSD Manual (Consumer Version, white blood cell disorders): monocytes 200 to 600 per microlitre,
    // eosinophils 100 to 500, basophils 0 to 300. Neutrophils and lymphocytes: only a lower limit (about 1,500 per microlitre;
    // lymphocytes in adults), so with no range on the report a result under it is low (floor) and any other has no status,
    // since no checked source says where high starts.
    anc:       { name: "Neutrophils, absolute count", unit: "thousand/µL", low: null, high: null, floor: 1.5, labOnly: true, dir: "both", aka: [], cbc: true, about: "The number of neutrophils, the most common white blood cells. They fight infections, mainly from bacteria." },
    alc:       { name: "Lymphocytes, absolute count", unit: "thousand/µL", low: null, high: null, floor: 1.5, labOnly: true, dir: "both", aka: [], cbc: true, about: "The number of lymphocytes, white blood cells that fight viruses and make antibodies." },
    amc:       { name: "Monocytes, absolute count", unit: "thousand/µL", low: 0.2, high: 0.6, dir: "high", aka: [], cbc: true, about: "The number of monocytes, white blood cells that clear germs and dead cells." },
    aec:       { name: "Eosinophils, absolute count", unit: "thousand/µL", low: 0.1, high: 0.5, dir: "high", aka: [], cbc: true, about: "The number of eosinophils, white blood cells that rise with allergies and parasite infections." },
    abc:       { name: "Basophils, absolute count", unit: "thousand/µL", low: 0, high: 0.3, dir: "high", aka: [], cbc: true, about: "The number of basophils, the rarest white blood cells. They take part in allergic reactions." }
  };
  // 3.39: tests of batch 1 (shown in the body map, not suggested as tests to ask for)
  const BATCH1 = ["rbc", "wbc", "plt", "hct", "mcv", "mch", "mchc", "rdw", "neut", "lymph", "mono", "eos", "baso", "bili", "dbili", "ibili", "alp", "tprot", "alb", "glob", "agratio", "bun", "urea"];
  // batch 2 (same treatment as batch 1: no habits, no retest interval, not suggested as tests to ask for)
  const BATCH2 = ["ft4", "ft3", "t3", "t4", "antitpo", "tibc", "tsat", "uibc", "sodium", "potassium", "chloride", "bicarb", "mg", "ppbs", "rbs", "insulin", "cpep", "folate"];
  const BATCH4 = ["lpa", "apob", "homocys", "ck", "ldh", "testo", "fsh", "lh", "e2", "prl", "cortisol", "pth", "amylase", "lipase", "pt", "inr", "aptt", "fibrinogen"];
  const ABS = ["anc", "alc", "amc", "aec", "abc"];
  const BATCH5 = ["mpv"];
  const NEWT = [...BATCH1, ...BATCH2, ...BATCH4, ...ABS, ...BATCH5];

  // Habits a result can add (beyond the base 12-week plan). from/to are day numbers.
  const EXTRA = {
    b12food:  { id: "b12food", at: "13:00", t: "B12 food at lunch: eggs, curd, paneer or fish", w: "", from: 1 },
    noalcohol:{ id: "noalcohol", at: "20:00", t: "No alcohol today", w: "", from: 1, to: 21 },
    calcium:  { id: "calcium", at: "20:15", t: "Calcium at dinner: curd, milk, ragi or paneer", w: "", from: 8 },
    ironfood: { id: "ironfood", at: "13:00", t: "Iron food with vitamin C: dal or greens with lemon or amla", w: "", from: 8 }
  };

  // What each problem result changes. tags: personal reason added to existing habits (by habit id).
  // add: extra habits switched on. note: shown on the Health tab only.
  const RULES = {
    vitd: { low: { tags: { sun: "Vitamin D was {v} (healthy {lo}+). Midday sun helps your skin make it.", meds: "Vitamin D was {v}. Take it with a meal that has some fat." } } },
    b12: { low: { tags: { meds: "B12 was {v} (healthy {lo}+)." }, add: ["b12food"] } },
    hba1c: { high: { tags: { walk: "HbA1c was {v}% (healthy under {hi}). Regular walking helps lower it.", chai: "HbA1c was {v}%. Cutting added sugar helps.", plate: "HbA1c was {v}%. Fibre from vegetables slows the sugar rise.", millet: "HbA1c was {v}%. Maida raises sugar fast; millets and whole grains have more fibre.", nofried: "HbA1c was {v}%." } } },
    glucose: { high: { tags: { walk: "Fasting sugar was {v} (healthy under {hi}).", chai: "Fasting sugar was {v}." } } },
    hdl: { low: { tags: { walk: "HDL was {v} (healthy {lo}+). Regular walking raises it.", nuts: "HDL was {v}. Nuts and good fats raise it.", strength: "HDL was {v}. Exercise raises it." } } },
    tg: { high: { tags: { nofried: "Triglycerides were {v} (healthy under {hi}).", chai: "Triglycerides were {v}. Too much sugar raises them.", dinner: "Triglycerides were {v}. Alcohol raises them." } } },
    ldl: { high: { tags: { nofried: "LDL was {v} (healthy under {hi}). Fried food raises it." } } },
    chol: { high: { tags: { nofried: "Total cholesterol was {v}." } } },
    alt: { high: { tags: { dinner: "ALT (liver) was {v} (healthy under {hi}). Alcohol strains the liver." }, add: ["noalcohol"] } },
    ggt: { high: { tags: { dinner: "GGT (liver) was {v}." }, add: ["noalcohol"] } },
    ast: { high: { add: ["noalcohol"] } },
    calcium: { low: { tags: { sun: "Calcium was {v} (healthy {lo}+). Vitamin D from sun helps you absorb it." }, add: ["calcium"] } },
    phosphorus: { low: { add: ["calcium"] } },
    hb: { low: { add: ["ironfood"] } },
    iron: { low: { add: ["ironfood"] } },
    ferritin: { low: { add: ["ironfood"] } },
    uric: { high: { tags: { water: "Uric acid was {v}. Plenty of water helps clear it." } } },
    crp: { high: { note: "Repeat this test in 2 to 4 weeks, when you have no cold or infection. One high reading can be temporary." } },
    esr: { high: { note: "Repeat with hs-CRP in 2 to 4 weeks." } },
    tsh: { low: { note: "Thyroid out of range: please see your doctor." }, high: { note: "Thyroid out of range: please see your doctor." } },
    egfr: { low: { note: "Kidney filtering is reduced: please see your doctor before starting supplements." } },
    creatinine: { high: { note: "Please see your doctor about kidney function." } }
  };

  // Habits that only make sense when a matching result is out of range.
  // A habit is removed only if at least one of its markers was tested and none is out of range.
  // Habits not listed here (water, walk, sleep, protein, plate, strength, screens, weigh-in) are core: always kept.
  const NEED = {
    sun: ["vitd", "calcium", "phosphorus"],
    meds: ["vitd", "b12", "calcium", "phosphorus", "iron", "hb", "ferritin"],
    chai: ["hba1c", "glucose", "tg"],
    millet: ["hba1c", "glucose", "tg"],
    nuts: ["hdl", "ldl", "chol", "tg"],
    nofried: ["ldl", "chol", "tg", "hdl", "alt", "hba1c", "crp"],
    dinner: ["alt", "ggt", "tg", "hba1c", "glucose"]
  };

  // Lower-case, punctuation to spaces, so "Cholesterol, Total" and "Glucose - Fasting" match too.
  const clean = s => String(s || "").toLowerCase().replace(/[^a-z0-9µ]+/g, " ").trim();
  // Tests that share a word with a tracked marker but are different tests (different ranges).
  const NOT_TRACKED = /\b(ratio|mch|mchc|mean corpuscular|corp|non hdl|vldl|tibc|uibc|binding|saturation|ioni[sz]ed|urine|urinary|clearance|dihydroxy|holo|microalbumin)\b/;
  function match(n) {
    const hit = a => { a = clean(a); return a.length <= 4 ? (" " + n + " ").includes(" " + a + " ") : n.includes(a); };
    for (const [k, c] of Object.entries(CATALOG)) if (c.aka.some(hit)) return k;
    return null;
  }
  // 3.39: names of the batch 1 tests, checked before the older ones ("Mean Corpuscular Haemoglobin" is MCH, not haemoglobin).
  // Absolute counts ("Absolute Neutrophil Count", "AEC") and RDW-SD are different tests: left out.
  const HB = "(haemoglobin|hemoglobin|hb)";
  const HBLIKE = new RegExp("\\b(hdw|chcm|chr|ret ?he)\\b|\\b" + HB + " distribution width\\b|\\breticulocyte " + HB + "\\b");
  const FIRST = [
    ["mchc", new RegExp("\\bmchc\\b|\\bmean (corpuscular|cell) " + HB + " concentration\\b")],
    ["mch", new RegExp("\\bmch\\b|\\bmean (corpuscular|cell) " + HB + "\\b")],
    ["mcv", /\bmcv\b|\bmean (corpuscular|cell) volume\b/],
    ["rdw", /\brdw\b|\bred (blood )?cell distribution width\b/],
    ["hct", /\b(haematocrit|hematocrit|hct|pcv|packed cell volume)\b/],
    ["rbc", /\b(rbc|rbcs|red blood cells?|red cell count|erythrocytes?|erythrocyte count|total rbc)\b/],
    ["wbc", /\b(wbc|wbcs|white blood cells?|total leu[ck]ocytes?|leu[ck]ocyte count|tlc|total wbc|total count)\b/],
    ["plt", /\bplatelets?\b|\bplatelet count\b|\bthrombocyte/],
    ["neut", /\bneutrophils?\b|\bpolymorphs?\b|\bsegmented\b/],
    ["lymph", /\blymphocytes?\b/],
    ["mono", /\bmonocytes?\b/],
    ["eos", /\beosinophils?\b/],
    ["baso", /\bbasophils?\b/],
    ["agratio", /\b(a ?g|alb ?glob|albumin ?globulin)\b.*\bratio\b|\bratio\b.*\b(a ?g|albumin)\b/],
    ["dbili", /\bbilirubin\b.*\b(direct|conjugated)\b|\b(direct|conjugated) bilirubin\b/],
    ["ibili", /\bbilirubin\b.*\b(indirect|unconjugated)\b|\b(indirect|unconjugated) bilirubin\b/],
    ["bili", /\bbilirubin\b/],
    ["alp", /\balp\b|\balkaline phosphatase\b/],
    ["tprot", /\b(total proteins?|proteins? total|serum proteins?|proteins? serum)\b/],
    ["alb", /\balbumin\b/],
    ["glob", /\bglobulins?\b/],
    ["bun", /\bbun\b|\burea nitrogen\b/],
    ["urea", /\burea\b/]
  ];
  const NOT_FIRST = /\b(sedimentation|esr|glycated|glycosylated|a1c|platelet distribution|platelet volume|platelet large|absolute|abs|anc|alc|aec|amc|count of|sd|immature|nucleated|nrbc|mpv|pdw|pct|plateletcrit|large|mean platelet|distribution width sd|immunoglobulin|binding|micro ?albumin|microalbumin|urine|urinary|creatinine ratio|bun creatinine|urea creatinine|ratio of)\b/;
  // batch 2 names, checked before NOT_FIRST (which keeps "binding" and "saturation" out of the batch 1 tests).
  // Urine, 24-hour, ratio and index tests, reverse T3, T3 uptake, RBC folate and stimulated or post-meal insulin are different tests.
  const SUGAR = "(sugar|glucose|bs|bg)";
  const SECOND = [
    ["ft4", /\b(free t4|ft4|f t4|free thyroxine|thyroxine free|t4 free)\b/, /\bindex\b|\bfti\b|\bt7\b/],
    ["ft3", /\b(free t3|ft3|f t3|free triiodothyronine|triiodothyronine free|t3 free)\b/, /\breverse\b|\brt3\b/],
    ["t3", /\b(total t3|t3 total|tt3|t3|triiodothyronine)\b/, /\breverse\b|\brt3\b|\buptake\b|\bt3ru\b|\bresin\b/],
    ["t4", /\b(total t4|t4 total|tt4|t4|thyroxine)\b/, /\bindex\b|\bfti\b|\bt7\b|\bbinding\b|\btbg\b/],
    ["antitpo", /\b(anti ?tpo|tpo ?ab|tpo antibod\w*|thyroid peroxidase|microsomal)\b/, /\bthyroglobulin\b/],
    ["tibc", /\b(tibc|total iron binding( capacity)?)\b/, null],
    ["uibc", /\b(uibc|unsaturated iron binding( capacity)?)\b/, null],
    ["tsat", /\b(transferrin saturation|iron saturation|saturation of transferrin|tsat|t sat)\b|^% ?saturation$|^saturation$/, null],
    ["sodium", /\bsodium\b|^(serum |s )?na$/, null],
    ["potassium", /\bpotassium\b|^(serum |s )?k$/, null],
    ["chloride", /\bchlorides?\b|^(serum |s )?cl$/, null],
    ["bicarb", /\b(bicarbonate|hco3|total co2|tco2|co2)\b/, /\bpco2\b|\bpartial\b/],
    ["mg", /\bmagnesium\b/, null],
    ["ppbs", new RegExp("\\b(ppbs|ppbg|pp bs|pp " + SUGAR + "|" + SUGAR + " pp|post ?prandial|post meal|after (a )?meals?|2 ?h(ou)?rs? (after|post|pp))\\b"), /\b(ogtt|tolerance|gtt|insulin|c peptide)\b/],
    ["rbs", new RegExp("\\b(rbs|rbg|random " + SUGAR + "|random blood " + SUGAR + "|" + SUGAR + " random|blood " + SUGAR + " random)\\b"), /\b(urine|insulin)\b/],
    ["insulin", /\binsulin\b/, /\b(like|igf|anti|antibod\w*|resistance|homa|pp|post|stimulated|after|peptide)\b/],
    ["cpep", /\bc ?peptide\b/, /\b(pp|post|stimulated|after|glucagon)\b/],
    ["folate", /\b(folate|folic acid|serum folate)\b/, /\b(rbc|red cell|red blood cell|erythrocyte)\b/]
  ];
  const NOT_SECOND = /\b(urine|urinary|24 ?h(ou)?r?s?|spot|ratio|excretion|fractional|clearance|stool|csf|sweat)\b/;
  function second(n) {
    if (NOT_SECOND.test(n)) return null;
    // a look-alike ("RBC Folate", "Insulin PP") is a different test: false, so no other test claims it either
    for (const [k, re, not] of SECOND) if (re.test(n)) return not && not.test(n) ? false : k;
    return null;
  }
  // batch 4, checked first: heart extras, hormones, pancreas, clotting. A look-alike returns false (CK-MB, free testosterone,
  // PT control, lipoprotein lipase, Lp-PLA2...). Short names (PT, LH, CK, LD) count only on their own, never inside a longer name.
  const THIRD = [
    ["lpa", /\b(lp ?a|lipoprotein ?a|lipo protein a)\b/, /\b(pla2|phospholipase|associated)\b/],
    ["apob", /\b(apo ?b|apolipoprotein ?b|apo ?b ?100|apob100)\b/, /\b(apo ?a\w*|a1|ai)\b/],
    ["homocys", /\bhomocyste?ine\b/, null],
    ["ck", /^(serum |s |total )?(ck|cpk)( nac| total| serum)?$|\bcreatine (phospho)?kinase\b/, /\b(mb|ckmb|mm|bb|iso\w*|mass)\b/],
    ["ldh", /\b(ldh|lactate dehydrogenase|lactic (acid )?dehydrogenase)\b|^(serum |s )?ld$/, /\biso\w*\b|\bld ?[1-5]\b/],
    ["testo", /\btestosterone\b/, /\b(free|bioavailable|bio|dht|dihydro\w*|ft|weakly|index|shbg)\b/],
    ["fsh", /\b(fsh|follicle stimulating hormone|follicular stimulating hormone)\b/, null],
    ["lh", /^(serum |s )?lh( hormone)?$|\bluteini[sz]ing hormone\b/, null],
    ["e2", /\b(estradiol|oestradiol|e2)\b/, /\b(free|estriol|estrone|oestriol|oestrone)\b/],
    ["prl", /\b(prolactin|prl)\b/, /\b(macro\w*|peg|monomeric|pooled)\b/],
    ["cortisol", /\bcortisol\b/, /\b(free|saliva\w*|dexamethasone|suppression|stimulat\w*|synacthen|cosyntropin|acth|midnight|evening|pm)\b/],
    ["pth", /\b(pth|ipth|intact pth|pth intact|parathyroid hormone|parathormone)\b/, /\b(pthrp|related|rp)\b/],
    ["amylase", /\bamylase\b/, /\b(pancreatic|iso\w*|macro\w*|salivary)\b/],
    ["lipase", /\blipase\b/, /\b(lipoprotein|hepatic)\b/],
    ["inr", /\b(inr|international normali[sz]ed ratio)\b/, /\b(isi|control|mnpt)\b/],
    ["pt", /^(pt|pt test|pt patient|patient pt|pt time|pt value|pt result)$|\bpro ?thrombin time\b/, /\b(control|isi|index|ratio|activity|percent\w*|mnpt|mean normal)\b/],
    ["aptt", /\b(aptt|a ptt|ptt|activated partial thromboplastin time|partial thromboplastin time|kaolin cephalin time|kctt)\b/, /\b(control|ratio|mixing|mix|correction|index)\b/],
    ["fibrinogen", /\bfibrinogen\b/, /\b(degradation|fdp|split|antigen)\b/]
  ];
  const NOT_THIRD = /\b(urine|urinary|24 ?h(ou)?r?s?|spot|ratio|excretion|clearance|stool|csf|sweat|saliva|fluid|ascitic|pleural)\b/;
  function third(n) {
    if (NOT_THIRD.test(n.replace(/\bnormali[sz]ed ratio\b/, ""))) return null;
    for (const [k, re, not] of THIRD) if (re.test(n)) return not && not.test(n) ? false : k;
    return null;
  }
  // 3.46: absolute counts ("Absolute Neutrophil Count", "ANC", "AEC", "Neutrophils (absolute)"), checked before
  // NOT_FIRST, which keeps them away from the percentages. Absolute reticulocyte or immature granulocyte counts are other tests.
  const ABSN = [["anc", "neutrophil(ic)?s?"], ["alc", "lymphocytes?"], ["amc", "monocytes?"], ["aec", "eosinophil(ic)?s?"], ["abc", "basophils?"]];
  const ABSSHORT = { anc: /^(anc|abs neut)$/, alc: /^(alc|abs lymph)$/, amc: /^(amc|abs mono)$/, aec: /^(aec|abs eos|abs eo)$/ };
  function absolute(n) {
    if (/(reticulocyte|immature|granulocyte|ratio)/.test(n)) return null;
    const m = n.match(/^(.*?)\s*\(?\b(aec|anc|alc|amc)\b\)?\s*$/);
    for (const [k, w] of ABSN) {
      const re = new RegExp("\\b(absolute|abs)\\.? ?" + w + "( count)?\\b|\\b" + w + "\\.? ?\\(?(absolute|abs)\\b|\\b" + w + " count absolute\\b");
      if (re.test(n)) return k;
    }
    for (const [k, re] of Object.entries(ABSSHORT)) if (re.test(n) || m && m[2] === k && !m[1]) return k;
    return null;
  }
  function first(n) {
    const sa = absolute(n);
    if (sa) return sa;
    // 3.57: mean platelet volume; an MPV ratio ("MPV/PLT") is another number
    if (/\bmpv\b|\bmean platelet volume\b/.test(n)) return /\bratio\b|\bpdw\b|\bpct\b/.test(n) ? false : "mpv";
    const s3 = third(n);
    if (s3 === false) return false;
    if (s3) return s3;
    const s2 = second(n);
    if (s2 === false) return false;
    if (s2) return s2;
    if (NOT_FIRST.test(n)) return null;
    for (const [k, re] of FIRST) if (re.test(n)) return k === "agratio" || !/\bratio\b/.test(n) ? k : null;
    return null;
  }
  // batch 2: a bracket that only names the lab's method ("Haemoglobin (Sodium lauryl sulphate)", "Sodium (ISE)") is not part of the name
  const METHOD = /\((?=[^()]*\b(sulphate|sulfate|lauryl|sls|method|calculated|calc|photometr\w*|colorimetr\w*|enzymatic|kinetic|clia|eclia|cmia|hplc|immuno\w*|ise|turbidimetr\w*|spectrophotometr\w*|electrode|impedance|cyanmeth\w*|derived|computed|jaffe|ifcc|uricase|oxidase|god ?pod|hexokinase|biuret|bcg|bcp)\b)[^()]*\)/gi;
  function keyFor(name) {
    // "S.G.P.T" and "S.G.O.T." are SGPT and SGOT: join single letters written with dots
    const raw = String(name || "").replace(METHOD, " ").replace(/\b([A-Za-z])\.(?=[A-Za-z]\b)/g, "$1").replace(/\b([A-Za-z])\.(?=[A-Za-z]\b)/g, "$1"), n = clean(raw);
    if (!n) return null;
    // 3.56: look-alikes of haemoglobin on some blood count machines: "Hemoglobin Distribution Width (HDW)",
    // "Corpuscular Haemoglobin" (CH, without "Mean"), CHCM and reticulocyte haemoglobin (CHr) are other tests
    if (HBLIKE.test(n) || (/\bcorpuscular\b/.test(n) && !/\bmean\b/.test(n))) return null;
    // an RBC or WBC line in a urine test ("RBC 0-2 /hpf") is not a blood count
    const f = /\bhpf\b/.test(n) ? null : first(n);
    if (f === false) return null;
    if (f) return f;
    if (NOT_TRACKED.test(n)) return null;
    // "SGPT/ALT" is one test; "AST/ALT" or "Microalbumin/Creatinine" compares two tests
    if (raw.includes("/")) {
      const ks = [...new Set(raw.split("/").map(x => match(clean(x))).filter(Boolean))];
      if (ks.length > 1) return null;
    }
    const k = match(n);
    // 3.38: a plain "CRP" (the usual test, healthy under about 5 to 6 mg/L) is not hs-CRP (heart risk, under 3)
    if (k === "crp" && !/\b(hs|hs ?crp|high ?sensitiv\w*|highly sensitiv\w*|ultra ?sensitiv\w*|cardio)\b/.test(n)) return null;
    return k;
  }

  // ---------- units ----------
  // Some labs report in other units (SI). A result is turned into the app's unit before anything is judged,
  // with the lab's range converted the same way; what the report said is kept in `orig`.
  // Factors checked Dec 2026 against MedlinePlus (ency: blood sugar, triglycerides, calcium, creatinine, serum iron,
  // 25-hydroxy vitamin D, haemoglobin, vitamin B12) and the MSD Manual (lipid levels, dyslipidemia, gout,
  // hypophosphatemia, type 1 diabetes: "7% (53 mmol/mol)"). A unit the app doesn't know is never guessed.
  const unitKey = u => countUnit(String(u ?? "").toLowerCase().replace(/^units?\//, "u/").replace(/[µμ]/g, "u").replace(/micro ?mol/g, "umol").replace(/mcg/g, "ug").replace(/gms?\b/g, "g").replace(/\s+/g, "").replace(/\/1\.73(sq\.?)?m(2|²)?$/, "").replace(/litre|liter/g, "l"));
  // 3.39: blood count units: "x 10³/µL", "10^9/L", "cells/cumm" (a cubic millimetre is a microlitre), "lakhs/cumm", "million/µL"
  function countUnit(u) {
    return u.replace(/[×x]\s*(?=10)/g, "").replace(/³/g, "^3").replace(/⁶/g, "^6").replace(/⁹/g, "^9").replace(/¹²/g, "^12").replace(/10\s*e\s*/g, "10^")
      .replace(/\/\s*(cumm|cu\.?\s*mm|mm3|mm\^3|cmm)$/, "/ul").replace(/^cells\s*\//, "/").replace(/^(thou|thousands?|k)\s*\//, "10^3/")
      .replace(/^(mill?|millions?|mil|m)\s*\//, "10^6/").replace(/^lakhs?\s*\//, "lakh/");
  }
  const same = x => x, by = f => x => x * f;
  const COUNT = { "10^3/ul": same, "10^9/l": same, "/ul": x => x / 1000 };
  const CHOL = { "mmol/l": by(38.67) };
  const UNITS = {
    glucose: { "mg/dl": same, "mg%": same, "mmol/l": by(18) },
    chol: { "mg/dl": same, ...CHOL }, hdl: { "mg/dl": same, ...CHOL }, ldl: { "mg/dl": same, ...CHOL },
    tg: { "mg/dl": same, "mmol/l": by(88.57) },
    hba1c: { "%": same, "mmol/mol": x => 0.09148 * x + 2.152 },
    vitd: { "ng/ml": same, "ug/l": same, "nmol/l": x => x / 2.496 },
    b12: { "pg/ml": same, "ng/l": same, "pmol/l": by(1.355) },
    calcium: { "mg/dl": same, "mmol/l": by(4.008) },
    phosphorus: { "mg/dl": same, "mmol/l": by(3.097) },
    creatinine: { "mg/dl": same, "umol/l": x => x / 88.4 },
    uric: { "mg/dl": same, "umol/l": x => x / 59.48, "mmol/l": x => x * 1000 / 59.48 },
    hb: { "g/dl": same, "g%": same, "g/l": x => x / 10 },
    iron: { "ug/dl": same, "umol/l": by(5.585) },
    ferritin: { "ng/ml": same, "ug/l": same },
    crp: { "mg/l": same, "mg/dl": by(10) },
    esr: { "mm/hr": same, "mm/h": same, "mm/1sthr": same, "mm/1hr": same },
    tsh: { "uiu/ml": same, "miu/l": same, "mu/l": same, "uu/ml": same, "uiu/l": x => x / 1000 },
    egfr: { "ml/min": same, "ml/min/1.73m2": same },
    alt: { "u/l": same, "iu/l": same }, ast: { "u/l": same, "iu/l": same }, ggt: { "u/l": same, "iu/l": same },
    // 3.39 (MedlinePlus gives the same ranges in both units: bilirubin 0.1 to 1.2 mg/dL = 1.71 to 20.5 µmol/L,
    // albumin 3.4 to 5.4 g/dL = 34 to 54 g/L, total protein 6.5 to 8.1 g/dL = 65 to 81 g/L, MCHC 32 to 36 g/dL = 320 to 360 g/L,
    // WBC 4,500 to 11,000 per microlitre = 4.5 to 11.0 × 10⁹/L, platelets 150,000 to 400,000 per microlitre = 150 to 400 × 10⁹/L)
    rbc: { "10^6/ul": same, "10^12/l": same }, wbc: { ...COUNT }, plt: { ...COUNT, "lakh/ul": by(100) },
    hct: { "%": same }, mcv: { "fl": same }, mch: { "pg": same }, mchc: { "g/dl": same, "g%": same, "gm%": same, "g/l": x => x / 10 }, rdw: { "%": same }, mpv: { "fl": same },
    neut: { "%": same }, lymph: { "%": same }, mono: { "%": same }, eos: { "%": same }, baso: { "%": same },
    anc: { ...COUNT }, alc: { ...COUNT }, amc: { ...COUNT }, aec: { ...COUNT }, abc: { ...COUNT },
    bili: { "mg/dl": same, "umol/l": x => x / 17.1 }, dbili: { "mg/dl": same, "umol/l": x => x / 17.1 }, ibili: { "mg/dl": same, "umol/l": x => x / 17.1 },
    alp: { "u/l": same, "iu/l": same }, tprot: { "g/dl": same, "g%": same, "gm%": same, "g/l": x => x / 10 }, alb: { "g/dl": same, "g%": same, "gm%": same, "g/l": x => x / 10 }, glob: { "g/dl": same, "g%": same, "gm%": same, "g/l": x => x / 10 },
    bun: { "mg/dl": same }, urea: { "mg/dl": same },
    // batch 2 (MedlinePlus gives both units: free T4 0.8 to 1.9 ng/dL = 10.3 to 24.5 pmol/L; total T3 78 to 158 ng/dL = 1.2 to 2.4 nmol/L;
    // free T3 210 to 440 pg/dL = 3.2 to 6.8 pmol/L; TIBC 171 to 505 mcg/dL = 30.6 to 90.3 micromol/L; magnesium 1.7 to 2.2 mg/dL = 0.70 to 0.91 mmol/L;
    // folic acid 2.7 to 17.0 ng/mL = 6.12 to 38.52 nmol/L; sodium, potassium, chloride and CO2: mEq/L = mmol/L)
    ft4: { "ng/dl": same, "pmol/l": x => x / 12.89 }, ft3: { "pg/ml": same, "pg/dl": x => x / 100, "pmol/l": x => x * 0.651 },
    t3: { "ng/dl": same, "ng/ml": by(100), "nmol/l": x => x * 65.1 }, t4: { "ug/dl": same },
    antitpo: { "iu/ml": same, "u/ml": same },
    tibc: { "ug/dl": same, "umol/l": by(5.585) }, uibc: { "ug/dl": same, "umol/l": by(5.585) }, tsat: { "%": same },
    sodium: { "mmol/l": same, "meq/l": same }, potassium: { "mmol/l": same, "meq/l": same }, chloride: { "mmol/l": same, "meq/l": same }, bicarb: { "mmol/l": same, "meq/l": same },
    mg: { "mg/dl": same, "mmol/l": by(2.431) },
    ppbs: { "mg/dl": same, "mg%": same, "mmol/l": by(18) }, rbs: { "mg/dl": same, "mg%": same, "mmol/l": by(18) },
    // batch 4 (factors from the MedlinePlus pages that give both units: testosterone, estradiol, cortisol, fibrinogen)
    lpa: { "mg/dl": same }, apob: { "mg/dl": same }, homocys: { "umol/l": same },
    ck: { "u/l": same, "iu/l": same }, ldh: { "u/l": same, "iu/l": same }, amylase: { "u/l": same, "iu/l": same }, lipase: { "u/l": same, "iu/l": same },
    testo: { "ng/dl": same, "ng/ml": by(100), "nmol/l": by(28.84) }, fsh: { "miu/ml": same, "iu/l": same, "mu/ml": same }, lh: { "miu/ml": same, "iu/l": same, "mu/ml": same },
    e2: { "pg/ml": same, "pmol/l": x => x / 3.671 }, prl: { "ng/ml": same, "ug/l": same }, cortisol: { "ug/dl": same, "nmol/l": x => x / 27.6 },
    pth: { "pg/ml": same, "ng/l": same }, fibrinogen: { "mg/dl": same, "g/l": by(100) },
    pt: { sec: same, secs: same, seconds: same, s: same }, aptt: { sec: same, secs: same, seconds: same, s: same }, inr: { ratio: same },
    insulin: { "uiu/ml": same, "uu/ml": same, "miu/l": same, "mu/l": same }, cpep: { "ng/ml": same },
    folate: { "ng/ml": same, "ug/l": same, "nmol/l": x => x / 2.266 }
  };
  const DEC = { anc: 2, alc: 2, amc: 2, aec: 2, abc: 2, lpa: 0, apob: 0, homocys: 1, ck: 0, ldh: 0, testo: 0, fsh: 1, lh: 1, e2: 0, prl: 1, cortisol: 1, pth: 0, amylase: 0, lipase: 0, pt: 1, inr: 2, aptt: 1, fibrinogen: 0, ft4: 2, ft3: 2, t3: 0, tibc: 0, uibc: 0, sodium: 0, chloride: 0, bicarb: 0, potassium: 1, mg: 1, ppbs: 0, rbs: 0, folate: 1, wbc: 2, plt: 0, bili: 2, dbili: 2, ibili: 2, tprot: 1, alb: 1, glob: 1, mchc: 1, glucose: 0, chol: 0, hdl: 0, ldl: 0, tg: 0, b12: 0, iron: 0, ferritin: 0, hba1c: 1, vitd: 1, calcium: 1, phosphorus: 1, uric: 1, hb: 1, crp: 1, creatinine: 2 };
  // "known": the unit is the app's own or one it converts; "unknown": left as written (check it on the review screen)
  function unitState(key, unit) {
    if (!CATALOG[key] || unit == null || unit === "") return "known";
    const k = unitKey(unit);
    return UNITS[key] && UNITS[key][k] || k === unitKey(CATALOG[key].unit) ? "known" : "unknown";
  }
  // one result in the app's unit (unchanged when it already is, or when the unit is unknown)
  function std(t) {
    const c = CATALOG[t && t.key], f = c && UNITS[t.key] && UNITS[t.key][unitKey(t.unit)];
    if (!c || !f || f === same || t.unit == null || t.unit === "") return t;
    const d = DEC[t.key] ?? 1, r = x => x == null || x === "" || !isFinite(Number(x)) ? x : Math.round(f(Number(x)) * 10 ** d) / 10 ** d;
    return { ...t, value: r(t.value), unit: c.unit, low: r(t.low), high: r(t.high), orig: t.orig || { value: t.value, unit: t.unit, low: t.low ?? null, high: t.high ?? null } };
  }
  // 3.39: results the app didn't track when the report was saved (report.other) move into tests once it does,
  // so a report saved today gets the full treatment when a test is added later. Pure: returns a new report when anything moves.
  function promote(r) {
    if (!r || !Array.isArray(r.other) || !r.other.length) return r;
    const have = new Set((r.tests || []).map(t => t.key)), add = [], keep = [];
    for (const o of r.other) {
      const k = o && keyFor(o.name);
      if (!k) { keep.push(o); continue; }
      if (have.has(k) || !isFinite(Number(o.value)) || o.value === null || o.value === "") continue;
      have.add(k);
      add.push({ key: k, name: o.name, value: Number(o.value), unit: o.unit || CATALOG[k].unit, low: o.low ?? null, high: o.high ?? null });
    }
    if (!add.length && keep.length === r.other.length) return r;
    const out = { ...r, tests: [...(r.tests || []), ...add] };
    if (keep.length) out.other = keep; else delete out.other;
    return out;
  }
  // 3.39: a result kept as it was read is judged by the lab's range only (none: no status)
  function labStatus(o) {
    const v = Number(o && o.value), lo = o && o.low != null ? Number(o.low) : null, hi = o && o.high != null ? Number(o.high) : null;
    if (!o || o.value === "" || o.value == null || !isFinite(v)) return "unknown";
    if (lo == null && hi == null) return "none";
    return lo != null && v < lo ? "low" : hi != null && v > hi ? "high" : "ok";
  }
  // batch 3: urine rows kept as "other" before (pH, specific gravity, pus cells) move into report.urine
  const urineUp = r => (typeof window !== "undefined" && window.ResetUrine ? window.ResetUrine.promote(r) : r);
  const stdReport = r0 => { const r = promote(urineUp(r0)); return r && Array.isArray(r.tests) && r.tests.some(t => std(t) !== t) ? { ...r, tests: r.tests.map(std) } : r; };

  // status of one test row: uses the lab's own range when present, else the catalog's
  function status(t) {
    t = std(t);
    // 3.53: a unit the app doesn't know is judged only by the lab's range printed beside it, never by the app's own default (a different unit)
    const c = CATALOG[t.key] && unitState(t.key, t.unit) === "unknown" ? { dir: CATALOG[t.key].dir } : (CATALOG[t.key] || {});
    const lo = t.low ?? c.low, hi = t.high ?? c.high, v = Number(t.value);
    if (!isFinite(v)) return "unknown";
    // 3.39: a test with no checked default range and no range on the report gets no status
    // 3.55: except under a checked lower limit (neutrophils and lymphocytes, absolute count): low
    if (lo == null && hi == null) return c.floor != null && v < c.floor ? "low" : "none";
    const dir = c.dir || "both";
    if (lo != null && v < lo && dir !== "high") return "low";
    if (hi != null && v > hi && dir !== "low") return "high";
    if (t.key === "hba1c" && v >= (hi ?? 5.7)) return "high";
    return "ok";
  }

  // 3.55: the lower limit shown for a result judged low only by a floor (neutrophils, lymphocytes; no range on the report)
  const floorLo = t => { const c = CATALOG[t && t.key]; return c && c.floor != null && t.low == null && t.high == null && status(t) === "low" ? c.floor : null; };
  // latest value per marker (reports sorted by date), the one before it for trends,
  // and where the marker stands over time:
  //   phase "active"   = out of range now
  //   phase "maintain" = first normal result after being out of range (keep a lighter habit)
  //   phase "resolved" = normal on the last two tests after being out of range (habit can go)
  //   phase "never"    = never out of range in any report
  function latest(reports) {
    const out = {};
    // by test date; two reports with the same date: the one saved later counts as newer
    const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
    const sorted = [...(reports || [])].sort((a, b) => cmp(a.date, b.date) || cmp(a.added || a.date, b.added || b.date));
    for (const r0 of sorted) { const r = stdReport(r0), seen = new Set(); for (const t of r.tests || []) {
      // one value per test per report: if a report lists a test twice, the first one counts
      if (!t.key || seen.has(t.key)) continue;
      seen.add(t.key);
      const prevT = out[t.key];
      const hist = prevT ? prevT.hist : [];
      const cur = { ...t, date: r.date, reportId: r.id, prev: prevT ? { key: t.key, value: prevT.value, date: prevT.date, unit: prevT.unit, low: prevT.low ?? null, high: prevT.high ?? null } : null };
      cur.status = status(cur);
      cur.hist = [...hist, { date: r.date, value: cur.value, status: cur.status }];
      out[t.key] = cur;
    } }
    for (const t of Object.values(out)) {
      const h = t.hist, bad = x => x.status === "low" || x.status === "high";
      const lastBad = [...h].reverse().find(bad);
      t.wasStatus = lastBad ? lastBad.status : null;
      if (bad(t)) t.phase = "active";
      else if (!lastBad) t.phase = "never";
      else {
        let okRun = 0; for (let i = h.length - 1; i >= 0 && !bad(h[i]); i--) okRun++;
        t.phase = okRun >= 2 ? "resolved" : "maintain";
      }
    }
    return out;
  }

  // 3.16: what changed between two results of one test, on one yardstick: the earlier value is checked
  // against the later result's range (the lab's, else the app's), so a lab with a different range
  // doesn't look like a change. No source gives how big a change is meaningful for these tests, so
  // the app only names a change when a result crosses its healthy range; otherwise it shows the numbers.
  //   kind: "back" (out -> in), "out" (in -> out), "still" (out both times), "ok" (in both times),
  //         "soon" (HbA1c under 8 weeks apart: it shows about 2 to 3 months of blood sugar, MedlinePlus),
  //         "unit" (a unit the app doesn't know: can't compare)
  const SOON = { hba1c: 56 };
  function verdict(a, b, days) {
    if (!a || !b) return null;
    if (unitState(a.key, a.unit) === "unknown" || unitState(b.key, b.unit) === "unknown") return { kind: "unit" };
    a = std(a); b = std(b);
    const c = CATALOG[b.key] || {}, lo = b.low ?? null, hi = b.high ?? null;
    const sb = status(b), sa = status({ ...a, low: lo, high: hi });
    const same = (x, y) => x == null && y == null || x != null && y != null && Math.abs(Number(x) - Number(y)) < 1e-9;
    const differ = !same(a.low ?? c.low, b.low ?? c.low) || !same(a.high ?? c.high, b.high ?? c.high);
    const bad = x => x === "low" || x === "high", d = Number(b.value) - Number(a.value);
    if (sb === "none" || sa === "none") return { kind: "none", sa, sb, d: Math.round(d * 1000) / 1000, differ };
    const kind = SOON[b.key] && days != null && days < SOON[b.key] ? "soon" : bad(sa) && !bad(sb) ? "back" : !bad(sa) && bad(sb) ? "out" : bad(sb) ? "still" : "ok";
    return { kind, sa, sb, d: Math.round(d * 1000) / 1000, differ };
  }

  const daysApart = (x, y) => { const f = d => { const [Y, M, D] = d.split("-").map(Number); return Date.UTC(Y, M - 1, D); }; return Math.round((f(y) - f(x)) / 864e5); };
  // the verdict for a result from latest() against the one before it
  const trend = t => t && t.prev ? verdict({ ...t.prev, key: t.key }, t, daysApart(t.prev.date, t.date)) : null;

  const fill = (s, t) => s.replace("{v}", t.value).replace("{lo}", t.low ?? CATALOG[t.key].low).replace("{hi}", t.high ?? CATALOG[t.key].high);

  // Lighter versions used while a result is back in range but not yet confirmed by a second test.
  const MAINT = {
    sun: { t: "Midday sun, 3 days a week", days: [1, 3, 5] },
    meds: { t: "Maintenance dose as prescribed (ask your doctor)" },
    b12food: { t: "B12 food at lunch, 3 days a week", days: [1, 3, 5] }
  };

  // What the current results ask for: personal reasons per habit id, extra habits, notes.
  function plan(reports) {
    const L = latest(reports), tags = {}, adds = {}, notes = [];
    // active results first, so their reasons win over maintenance ones
    const order = Object.entries(L).sort((a, b) => (a[1].phase === "active" ? 0 : 1) - (b[1].phase === "active" ? 0 : 1));
    for (const [k, t] of order) {
      if (t.phase === "active") {
        const r = RULES[k] && RULES[k][t.status];
        if (!r) continue;
        for (const [hid, msg] of Object.entries(r.tags || {})) if (!tags[hid]) tags[hid] = { text: fill(msg, t), key: k };
        for (const id of r.add || []) if (!adds[id]) adds[id] = { ...EXTRA[id], because: k };
        if (r.note) notes.push({ key: k, text: r.note });
      } else if (t.phase === "maintain") {
        const r = RULES[k] && RULES[k][t.wasStatus];
        if (!r) continue;
        const msg = `${CATALOG[k].name} is back in range (${t.value}). Keep a lighter version until one more test confirms it.`;
        for (const hid of Object.keys(r.tags || {})) if (!tags[hid]) tags[hid] = { text: msg, key: k, maint: true };
        for (const id of r.add || []) if (!adds[id]) adds[id] = { ...EXTRA[id], because: k, maint: true };
      }
    }
    return { tags, adds, notes, latest: L };
  }

  // 3.46: haemoglobin, creatinine and blood sugar are judged on both sides of the range (MedlinePlus gives a meaning
  // for a high and a low result), but the plan only follows the side its habits are for: a high haemoglobin or a
  // low creatinine or sugar adds or keeps no habit; the doctor decides what follows.
  const PDIR = { hb: "low", creatinine: "high", glucose: "high", rbs: "high" };
  const pSide = (t, st) => !t || !PDIR[t.key] || PDIR[t.key] === st;
  const otherSide = t => !!(t && PDIR[t.key] && (t.status === "low" || t.status === "high") && t.status !== PDIR[t.key]);
  const activeP = t => !!t && t.phase === "active" && pSide(t, t.status);
  const maintP = t => !!t && t.phase === "maintain" && pSide(t, t.wasStatus);
  const live = t => activeP(t) || maintP(t);
  // 3.53: a result that couldn't be judged (no range for a unit the app doesn't know) counts as not tested, so it never drops a habit
  const judged = (L, k) => !!L[k] && L[k].status !== "none";
  function isNeeded(id, L) {
    const need = NEED[id];
    if (!need) return true;
    const tested = need.filter(k => judged(L, k));
    if (!tested.length) return true;
    return tested.some(k => live(L[k]));
  }
  // true when a conditional habit is kept only because of results in maintenance
  function maintOnly(id, L) {
    const need = NEED[id];
    if (!need) return false;
    const tested = need.filter(k => judged(L, k));
    return tested.length > 0 && !tested.some(k => activeP(L[k])) && tested.some(k => maintP(L[k]));
  }
  // maint: kept because a result is back in range but not yet confirmed; lite: a lighter version exists
  const lighten = h => MAINT[h.id] ? { ...h, ...MAINT[h.id], maint: true, lite: true, w: "" } : { ...h, maint: true, lite: false };

  function personalise(list, p) {
    return list.filter(h => isNeeded(h.id, p.latest)).map(h => {
      let x = maintOnly(h.id, p.latest) ? lighten(h) : h;
      if (p.tags[h.id]) x = { ...x, pw: p.tags[h.id].text, pk: p.tags[h.id].key };
      return x;
    });
  }
  function extraItem(x, p) {
    const t = p.latest[x.because];
    let item = { ...x, pk: x.because, extra: true, pw: x.maint ? `${CATALOG[x.because].name} is back in range (${t.value}). Keep a lighter version until one more test confirms it.` : `${CATALOG[x.because].name} was ${t.value}${t.unit ? " " + t.unit : ""}.` };
    if (x.maint) item = { ...lighten(item), pw: item.pw };
    return item;
  }

  // With high sugar, week 1 tapers chai sugar to none by day 7 (everyone else: half in week 1, none from day 8).
  const sugarHigh = L => ["hba1c", "glucose"].some(k => activeP(L[k]));
  const TAPER = n => n <= 3 ? "Chai with half the usual sugar" : n <= 6 ? "Chai with a quarter of the usual sugar" : "Chai without sugar";
  const TAPER_PLAN = "Chai sugar: half (days 1–3), a quarter (days 4–6), none from day 7";
  const taperW = "Cutting down over a week is easier to stick with than stopping at once.";

  // Kidney filtering low (eGFR) or creatinine high: protein becomes "as your doctor advises" instead of "more protein".
  const kidneyKey = L => ["egfr", "creatinine"].find(k => activeP(L[k]));
  const KIDNEY = { t: "Protein as your doctor advises", w: "", pw: "Your kidney results need a doctor's review. Don't add protein powders or extra protein without their OK." };
  const kidneySafe = (list, L) => { const k = kidneyKey(L); return k ? list.map(h => h.id === "protein" ? { ...h, ...KIDNEY, pk: k } : h) : list; };

  // 3.17: a habit a report switches on mid-programme (it was off before that report was saved) starts easy
  // for its first 7 days, counted from the day the report was saved, the way the 12 weeks start:
  // sun 10 minutes; chai with half the sugar (with high sugar: half, a quarter, then none, as in week 1).
  // Returns { habitId: "YYYY-MM-DD" the habit last switched on }. With no report, these habits are shown (untested).
  const EASE_IDS = ["sun", "chai"], easeCache = new Map();
  const EASE_W = "Starting easy this week, because it was just added to your plan.";
  function starts(reports) {
    const key = (reports || []).map(r => r.id + ":" + (r.added || r.date)).join("|");
    if (easeCache.has(key)) return easeCache.get(key);
    const out = {}, on = Object.fromEntries(EASE_IDS.map(id => [id, true]));
    for (const d of [...new Set((reports || []).map(r => r.added || r.date))].sort()) {
      const L = plan(reports.filter(r => (r.added || r.date) <= d)).latest;
      for (const id of EASE_IDS) { const now = isNeeded(id, L); if (now && !on[id]) out[id] = d; on[id] = now; }
    }
    for (const id of EASE_IDS) if (!on[id]) delete out[id];
    if (easeCache.size > 50) easeCache.clear();
    easeCache.set(key, out); return out;
  }
  // the easy version of habit h on day k (1-7) of its first week
  function easy(h, k, L) {
    if (h.id === "sun") return { ...h, t: "10 min of sun on bare arms", min: 10, w: EASE_W, easing: true };
    if (h.id === "chai") return { ...h, t: sugarHigh(L) ? TAPER(k) : "Chai with half the usual sugar", w: EASE_W, easing: true };
    return h;
  }
  const EASE_PLAN = { sun: "10 min of sun on bare arms", chai: "Chai with half the usual sugar", chaiHigh: "half the usual sugar for 3 days, a quarter for 3 days, then none" };

  // Apply the plan to one day's habit list (call before filtering by weekday).
  // dayOf (optional): date -> programme day number, for habits that start easy mid-programme.
  function apply(list, dayN, wd, reports, dayOf) {
    if (!reports || !reports.length) return list;
    const p = plan(reports);
    let out = personalise(list, p);
    if (dayN <= 7 && sugarHigh(p.latest)) out = out.map(h => h.id === "chai" ? { ...h, t: TAPER(Math.max(1, dayN)), w: taperW } : h);
    if (dayOf && dayN > 7) { const st = starts(reports); out = out.map(h => { if (!st[h.id]) return h; const k = dayN - dayOf(st[h.id]) + 1; return k >= 1 && k <= 7 ? easy(h, k, p.latest) : h; }); }
    out = kidneySafe(out, p.latest);
    const have = new Set(out.map(h => h.id));
    for (const x of Object.values(p.adds)) {
      if (have.has(x.id) || dayN < x.from || (x.to && dayN > x.to)) continue;
      out.push(extraItem(x, p));
    }
    return out;
  }

  // Which habits a marker affects (for the Health tab)
  function effects(key, st) {
    const r = RULES[key] && RULES[key][st];
    if (!r) return { habits: [], adds: [], note: null };
    return { habits: Object.keys(r.tags || {}), adds: (r.add || []).map(id => EXTRA[id]), note: r.note || null };
  }

  // A whole phase, personalised (all weekdays), plus what was removed and why.
  // dayOf (optional): marks habits that start easy in this phase (easeFrom / easeTo day numbers, easeText)
  function phasePlan(phase, reports, dayOf) {
    if (!reports || !reports.length) return { list: phase.habits, removed: [] };
    const p = plan(reports), removed = phase.habits.filter(h => !isNeeded(h.id, p.latest));
    let kept = personalise(phase.habits, p);
    if (phase.from === 1 && sugarHigh(p.latest)) kept = kept.map(h => h.id === "chai" ? { ...h, t: TAPER_PLAN, w: taperW } : h);
    if (dayOf) { const st = starts(reports); kept = kept.map(h => { if (!st[h.id]) return h; const a = Math.max(8, dayOf(st[h.id])), b = dayOf(st[h.id]) + 6;
      return b >= a && a <= phase.to && b >= phase.from ? { ...h, easeFrom: Math.max(a, phase.from), easeTo: Math.min(b, phase.to), easeText: h.id === "chai" && sugarHigh(p.latest) ? EASE_PLAN.chaiHigh : EASE_PLAN[h.id] } : h; }); }
    kept = kidneySafe(kept, p.latest);
    const have = new Set(kept.map(h => h.id));
    for (const x of Object.values(p.adds)) {
      if (have.has(x.id) || x.from > phase.to || (x.to && x.to < phase.from)) continue;
      kept.push({ ...extraItem(x, p), fromDay: x.from > phase.from ? x.from : null, toDay: x.to && x.to < phase.to ? x.to : null });
    }
    return { list: kept, removed };
  }
  function removedReason(id, L) {
    const tested = (NEED[id] || []).filter(k => judged(L, k));
    const resolved = tested.filter(k => L[k].phase === "resolved");
    return { names: tested.map(k => CATALOG[k].name).join(", "), resolved: resolved.map(k => CATALOG[k].name) };
  }

  // ---------- When to test again ----------
  // Intervals checked against these sources on 13 Nov 2026. "weeks" drives the due date.
  const SRC = {
    fpin: { name: "American Family Physician (FPIN), 2013", url: "https://www.aafp.org/pubs/afp/issues/2013/0215/od2.html" },
    gpn: { name: "GPnotebook: treatment of B12 deficiency", url: "https://gpnotebook.com/pages/haematology/management/treatment-of-vitamin-b12-deficiency" },
    ahacdc: { name: "AHA/CDC statement on inflammatory markers, 2003 (via Cleveland Clinic J Med)", url: "https://www.ccjm.org/content/ccjom/70/7/634.full.pdf" },
    ada: { name: "American Diabetes Association Standards of Care (via AAFP)", url: "https://www.aafp.org/pubs/afp/issues/2018/0801/p187.html" },
    acc: { name: "ACC/AHA 2018 cholesterol guideline (via AAFP)", url: "https://www.aafp.org/afp/2019/0501/p589.pdf" },
    acg: { name: "ACG guideline: abnormal liver chemistries, 2017", url: "https://pubmed.ncbi.nlm.nih.gov/27995906/" },
    nhsiron: { name: "NHS Highland iron deficiency guideline", url: "https://www.rightdecisions.scot.nhs.uk/tam-treatments-and-medicines-nhs-highland/adult-therapeutic-guidelines/haematology/iron-deficiency-guidelines/" },
    nice: { name: "NICE guideline NG145: thyroid disease", url: "https://www.nice.org.uk/guidance/NG145/chapter/Recommendations" },
    kdigo: { name: "KDIGO 2024 CKD guideline", url: "https://kdigo.org/wp-content/uploads/2026/05/KDIGO-2024-CKD-Guideline-Summary-Recommendations-and-Practice-Points.pdf" }
  };
  // ---------- Sources for habits, healthy ranges and test explanations ----------
  // Each link was opened and checked on 23 Dec 2026 against the wording in the app. Titles stay in English.
  // 3.57: what some results kept under "Also on your report" measure (only where a checked source says it; never
  // what a high or low value means). The first pattern that fits the name wins.
  const ABOUT_OTHER = [
    [/\bmicro\b.*\bhypo\b|\bm ?\/ ?h ratio\b/, "Compares the share of small red blood cells with the share of red blood cells low in haemoglobin.", "msdanemia"],
    [/\bmicrocyt/, "The share of red blood cells that are smaller than usual.", "msdanemia"],
    [/\bmacrocyt/, "The share of red blood cells that are larger than usual.", "msdanemia"],
    [/\bhypochrom/, "The share of red blood cells with less haemoglobin inside than usual.", "msdanemia"],
    [/\bnrbcs?\b|\bnucleated (rbcs?|red)/, "Red blood cells that still have a nucleus. Doctors may want to look into them when a blood test finds them.", "msdplt"]
  ];
  function otherAbout(name) {
    const n = String(name || "").toLowerCase().replace(/[%()]/g, " ").replace(/\s+/g, " ");
    const hit = ABOUT_OTHER.find(([re]) => re.test(n));
    return hit ? { text: hit[1], src: REF[hit[2]] } : null;
  }
  const REF = {
    nin: { name: "ICMR–NIN Dietary Guidelines for Indians, 2024", short: "ICMR–NIN", url: "https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI_2024.pdf" },
    whopa: { name: "WHO: Physical activity (fact sheet)", short: "WHO", url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity" },
    whodiet: { name: "WHO: Healthy diet (fact sheet)", short: "WHO", url: "https://www.who.int/news-room/fact-sheets/detail/healthy-diet" },
    whoalc: { name: "WHO: Alcohol (fact sheet)", short: "WHO", url: "https://www.who.int/news-room/fact-sheets/detail/alcohol" },
    whohb: { name: "WHO guideline on haemoglobin cutoffs to define anaemia, 2024", short: "WHO", url: "https://www.who.int/publications/i/item/9789240088542" },
    mpsleep: { name: "MedlinePlus: Healthy sleep", short: "MedlinePlus", url: "https://medlineplus.gov/healthysleep.html" },
    mpsleephab: { name: "MedlinePlus: Changing your sleep habits", short: "MedlinePlus", url: "https://medlineplus.gov/ency/patientinstructions/000757.htm" },
    mpdiabex: { name: "MedlinePlus: Diabetes and exercise", short: "MedlinePlus", url: "https://medlineplus.gov/ency/patientinstructions/000083.htm" },
    mpwater: { name: "MedlinePlus: Water in diet", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002471.htm" },
    mpprotein: { name: "MedlinePlus: Protein in diet", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002467.htm" },
    mpvitd: { name: "MedlinePlus: Vitamin D", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002405.htm" },
    mpb12: { name: "MedlinePlus: Vitamin B12", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002403.htm" },
    mpcalcium: { name: "MedlinePlus: Calcium in diet", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002412.htm" },
    mpiron: { name: "MedlinePlus: Iron in diet", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002422.htm" },
    mphdl: { name: "MedlinePlus: HDL, the good cholesterol", short: "MedlinePlus", url: "https://medlineplus.gov/hdlthegoodcholesterol.html" },
    mpchol: { name: "MedlinePlus: How to lower cholesterol with diet", short: "MedlinePlus", url: "https://medlineplus.gov/howtolowercholesterolwithdiet.html" },
    mptg: { name: "MedlinePlus: Triglycerides", short: "MedlinePlus", url: "https://medlineplus.gov/triglycerides.html" },
    msdms: { name: "MSD Manual: Metabolic syndrome", short: "MSD Manual", url: "https://www.msdmanuals.com/home/hormonal-and-metabolic-disorders/obesity-and-the-metabolic-syndrome/metabolic-syndrome" },
    msdlip: { name: "MSD Manual: Desirable lipid levels in adults", short: "MSD Manual", url: "https://www.msdmanuals.com/home/multimedia/table/desirable-lipid-levels-in-adults" },
    mplabres: { name: "MedlinePlus: How to understand your lab results", short: "MedlinePlus", url: "https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/" },
    mpwtloss: { name: "MedlinePlus: Weight loss - unintentional", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/003107.htm" },
    mplab: { name: "MedlinePlus Lab Tests", short: "MedlinePlus", url: "https://medlineplus.gov/lab-tests/" },
    mpency: { name: "MedlinePlus Medical Encyclopedia (normal results for the blood count, liver and kidney tests)", short: "MedlinePlus", url: "https://medlineplus.gov/encyclopedia.html" },
    msd: { name: "MSD Manual, Consumer Version", short: "MSD Manual", url: "https://www.msdmanuals.com/home" },
    // 3.46: Indian sources first (opened and checked 28 Dec 2026)
    icmrt2: { name: "ICMR Standard Treatment Workflow: Type 2 diabetes", short: "ICMR", url: "https://www.icmr.gov.in/icmrobject/uploads/STWs/1726567245_diabetes_mellitus_type_2.pdf", india: true },
    icmrthy: { name: "ICMR Standard Treatment Workflow: Hypothyroidism", short: "ICMR", url: "https://www.icmr.gov.in/icmrobject/uploads/STWs/1726567243_hypothyroidism.pdf", india: true },
    icmrckd: { name: "ICMR Standard Treatment Workflow: Chronic kidney disease", short: "ICMR", url: "https://www.icmr.gov.in/icmrobject/uploads/STWs/1784807344_chronickidneydisease-updated.pdf", india: true },
    msdgout: { name: "MSD Manual: Gout", short: "MSD Manual", url: "https://www.msdmanuals.com/home/bone-joint-and-muscle-disorders/gout-and-calcium-pyrophosphate-arthritis/gout" },
    mpalt: { name: "MedlinePlus: Alanine transaminase (ALT) blood test", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/003473.htm" },
    msdneut: { name: "MSD Manual: Neutropenia", short: "MSD Manual", url: "https://www.msdmanuals.com/home/blood-disorders/white-blood-cell-disorders/neutropenia" },
    msdlymph: { name: "MSD Manual: Lymphocytopenia", short: "MSD Manual", url: "https://www.msdmanuals.com/home/blood-disorders/white-blood-cell-disorders/lymphocytopenia" },
    msdmono: { name: "MSD Manual: Monocyte disorders", short: "MSD Manual", url: "https://www.msdmanuals.com/home/blood-disorders/white-blood-cell-disorders/monocyte-disorders" },
    msdeos: { name: "MSD Manual: Eosinophilic disorders", short: "MSD Manual", url: "https://www.msdmanuals.com/home/blood-disorders/white-blood-cell-disorders/eosinophilic-disorders" },
    msdanemia: { name: "MSD Manual: Evaluation of anemia", short: "MSD Manual", url: "https://www.msdmanuals.com/professional/hematology-and-oncology/approach-to-the-patient-with-anemia/evaluation-of-anemia" },
    msdplt: { name: "MSD Manual: Overview of platelet disorders", short: "MSD Manual", url: "https://www.msdmanuals.com/professional/hematology-and-oncology/thrombocytopenia-and-platelet-dysfunction/overview-of-platelet-disorders" },
    msdbaso: { name: "MSD Manual: Basophilic disorders", short: "MSD Manual", url: "https://www.msdmanuals.com/home/blood-disorders/white-blood-cell-disorders/basophilic-disorders" },
    mpdiff: { name: "MedlinePlus: Blood differential test", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/003657.htm" },
    mphb: { name: "MedlinePlus: Hemoglobin", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/003645.htm" },
    mpcreat: { name: "MedlinePlus: Creatinine blood test", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/003475.htm" },
    mpphos: { name: "MedlinePlus: Phosphorus in diet", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/002424.htm" },
    mpsugar: { name: "MedlinePlus: Blood sugar test", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/003482.htm" }
  };
  for (const r of Object.values(REF)) if (/nin\.res\.in|icmr\.gov\.in/.test(r.url)) r.india = true;
  // 3.46: where a source comes from. Indian sources are listed first, then international ones (WHO, MSD Manual),
  // then the rest; MedlinePlus (run by the US National Library of Medicine) is marked "US source".
  const origin = r => r.india || /nin\.res\.in|icmr\.gov\.in/.test(r.url) ? "in" : /medlineplus\.gov/.test(r.url) ? "us" : "intl";
  const RANK = { in: 0, intl: 1, us: 2 };
  const usTag = r => r && origin(r) === "us" ? ' <span class="srcus">(US source)</span>' : "";
  const byOrigin = rs => rs.map((r, i) => [r, i]).sort((a, b) => RANK[origin(a[0])] - RANK[origin(b[0])] || a[1] - b[1]).map(x => x[0]);
  // Which sources back each habit. "meds" follows the user's own prescription, so it has none.
  const HABIT_REF = {
    water: ["nin", "mpwater"], sun: ["mpvitd", "nin"], walk: ["whopa", "mpdiabex"], chai: ["whodiet", "nin"],
    sleep: ["mpsleep", "nin"], protein: ["nin", "mpprotein"], nuts: ["mphdl", "nin"], dinner: ["mpsleephab", "whoalc"],
    strength: ["whopa", "nin"], plate: ["nin", "whodiet"], nofried: ["nin", "whodiet"], screens: ["mpsleephab", "nin"],
    weigh: ["nin"], millet: ["nin"], b12food: ["mpb12"], noalcohol: ["whoalc"], calcium: ["mpcalcium", "nin"], ironfood: ["mpiron"]
  };
  const refsFor = id => byOrigin((HABIT_REF[id] || []).map(k => REF[k]));
  // MedlinePlus page for each test: what it is, why it is done, what results mean.
  const LAB = {
    vitd: "vitamin-d-test", b12: "vitamin-b-test", hba1c: "hemoglobin-a1c-hba1c-test", glucose: "blood-glucose-test",
    chol: "cholesterol-levels", hdl: "cholesterol-levels", ldl: "cholesterol-levels", tg: "triglycerides-test",
    alt: "alt-blood-test", ast: "ast-test", ggt: "gamma-glutamyl-transferase-ggt-test", crp: "c-reactive-protein-crp-test",
    esr: "erythrocyte-sedimentation-rate-esr", calcium: "calcium-blood-test", phosphorus: "phosphate-in-blood-test",
    tsh: "tsh-thyroid-stimulating-hormone-test", creatinine: "creatinine-test", egfr: "estimated-glomerular-filtration-rate-egfr-and-gfr-tests",
    uric: "uric-acid-test", hb: "hemoglobin-test", iron: "iron-tests", ferritin: "ferritin-blood-test",
    rbc: "red-blood-cell-rbc-count", wbc: "white-blood-count-wbc", plt: "platelet-tests", hct: "hematocrit-test",
    mcv: "complete-blood-count-cbc", mch: "complete-blood-count-cbc", mchc: "complete-blood-count-cbc", rdw: "rdw-red-cell-distribution-width", mpv: "mpv-blood-test",
    neut: "blood-differential", lymph: "blood-differential", mono: "blood-differential", eos: "blood-differential", baso: "blood-differential",
    bili: "bilirubin-blood-test", dbili: "bilirubin-blood-test", ibili: "bilirubin-blood-test", alp: "alkaline-phosphatase",
    tprot: "total-protein-and-albumin-globulin-a-g-ratio", alb: "albumin-blood-test", glob: "globulin-test", agratio: "total-protein-and-albumin-globulin-a-g-ratio",
    bun: "bun-blood-urea-nitrogen", urea: "bun-blood-urea-nitrogen",
    ft4: "thyroxine-t4-test", t4: "thyroxine-t4-test", ft3: "triiodothyronine-t3-tests", t3: "triiodothyronine-t3-tests", antitpo: "thyroid-antibody-tests",
    tibc: "iron-tests", tsat: "iron-tests", uibc: "iron-tests",
    sodium: "sodium-blood-test", potassium: "potassium-blood-test", chloride: "chloride-blood-test", bicarb: "carbon-dioxide-co2-in-blood", mg: "magnesium-blood-test",
    ppbs: "blood-glucose-test", rbs: "blood-glucose-test", insulin: "insulin-in-blood-test", cpep: "c-peptide-test",
    lpa: "lipoprotein-a-blood-test", homocys: "homocysteine-test", ck: "creatine-kinase-test", ldh: "lactate-dehydrogenase-ldh-test",
    testo: "testosterone-levels-test", fsh: "follicle-stimulating-hormone-fsh-levels-test", lh: "luteinizing-hormone-lh-levels-test", e2: "estrogen-levels-test",
    prl: "prolactin-levels", cortisol: "cortisol-test", pth: "parathyroid-hormone-pth-test", amylase: "amylase-test", lipase: "lipase-tests",
    pt: "prothrombin-time-test-and-inr-ptinr", inr: "prothrombin-time-test-and-inr-ptinr", aptt: "partial-thromboplastin-time-ptt-test"
  };
  // 3.39: the MedlinePlus Medical Encyclopedia page that gives the default range (labOnly tests have none)
  const ENCY = { rbc: "003644", wbc: "003643", plt: "003647", hct: "003646", mcv: "003648", mch: "003648", mchc: "003648",
    neut: "003657", lymph: "003657", mono: "003657", eos: "003657", baso: "003657", bili: "003479", dbili: "003479", ibili: "003479",
    alp: "003470", tprot: "003483", alb: "003480", bun: "003474",
    ft4: "003517", ft3: "003687", t3: "003687", tibc: "003489", tsat: "003489", sodium: "003481", potassium: "003484", chloride: "003485",
    bicarb: "003469", mg: "003487", rbs: "003482", cpep: "003701", folate: "003686",
    lpa: "007262", apob: "003502", ck: "003503", ldh: "003471", testo: "003707", fsh: "003710", lh: "003708", e2: "003711", prl: "003718",
    cortisol: "003693", pth: "003690", amylase: "003464", lipase: "003465", pt: "003652", inr: "003652", aptt: "003653", fibrinogen: "003650" };
  // batch 2: tests shown on a MedlinePlus page with a wider name
  const LABNAME = { mpv: "MPV blood", ppbs: "Blood glucose", rbs: "Blood glucose", tibc: "Iron", tsat: "Iron", uibc: "Iron", antitpo: "Thyroid antibody", bicarb: "Carbon dioxide (CO2)", t3: "T3", ft3: "T3", t4: "T4", ft4: "T4", insulin: "Insulin", folate: "Folic acid",
    lpa: "Lipoprotein (a)", ck: "Creatine kinase", ldh: "Lactate dehydrogenase (LDH)", testo: "Testosterone levels", fsh: "Follicle-stimulating hormone (FSH) levels",
    lh: "Luteinizing hormone (LH) levels", e2: "Estrogen levels", prl: "Prolactin levels", pth: "Parathyroid hormone (PTH)", amylase: "Amylase", lipase: "Lipase",
    pt: "Prothrombin time (PT/INR)", inr: "Prothrombin time (PT/INR)", aptt: "Partial thromboplastin time (PTT)", cortisol: "Cortisol", homocys: "Homocysteine" };
  const testRefs = k => {
    const out = [];
    if (LAB[k]) out.push({ name: "MedlinePlus: " + (LABNAME[k] || CATALOG[k].name.replace(/ \(.*\)/, "")) + " test", short: "MedlinePlus", url: "https://medlineplus.gov/lab-tests/" + LAB[k] + "/" });
    if (ENCY[k]) out.push({ name: "MedlinePlus: " + CATALOG[k].name.replace(/ \(.*\)/, "") + ", normal results", short: "MedlinePlus", url: "https://medlineplus.gov/ency/article/" + ENCY[k] + ".htm" });
    if (k === "hb") out.push(REF.whohb);
    if (k === "hdl") out.push(REF.msdms);
    if (["chol", "ldl", "tg", "hdl"].includes(k)) out.push(REF.msdlip);
    if (["hba1c", "glucose", "ppbs", "rbs"].includes(k)) out.push(REF.icmrt2);
    if (["tsh", "ft4", "t4"].includes(k)) out.push(REF.icmrthy);
    if (["creatinine", "egfr"].includes(k)) out.push(REF.icmrckd);
    if (k === "uric") out.push(REF.msdgout);
    if (["anc", "alc", "amc", "aec", "abc"].includes(k)) out.push(REF.mpdiff);
    const ABSREF = { anc: "msdneut", alc: "msdlymph", amc: "msdmono", aec: "msdeos", abc: "msdbaso" };
    if (ABSREF[k]) out.push(REF[ABSREF[k]]);
    return byOrigin(out);
  };

  const RETEST = {
    vitd: { weeks: 13, text: "Recheck after about 3 months to make sure treatment is working.", src: "fpin" },
    calcium: { weeks: 13, text: "Recheck with vitamin D after about 3 months.", src: "fpin" },
    phosphorus: { weeks: 13, text: "Recheck with vitamin D after about 3 months.", src: "fpin" },
    b12: { weeks: 9, text: "Recheck B12 and a blood count after 2–3 months of treatment.", src: "gpn" },
    crp: { weeks: 2, text: "Repeat in about 2 weeks, when you are well; heart risk is judged on the average of two tests.", src: "ahacdc" },
    esr: { weeks: 2, text: "Repeat with hs-CRP in about 2 weeks.", src: "ahacdc" },
    hba1c: { weeks: 52, text: "In the prediabetes range, test at least once a year.", src: "ada", diabetes: "In the diabetes range, a repeat test is needed to confirm; your doctor will set the schedule." },
    glucose: { weeks: 52, text: "With raised sugar, test at least once a year.", src: "ada" },
    ldl: { weeks: 12, text: "On a statin or after a dose change: 4–12 weeks, then every 3–12 months.", src: "acc" },
    hdl: { weeks: 12, text: "Recheck the lipid profile after about 3 months of changes.", src: "acc" },
    tg: { weeks: 12, text: "Recheck the lipid profile after about 3 months of changes.", src: "acc" },
    chol: { weeks: 12, text: "Recheck the lipid profile after about 3 months of changes.", src: "acc" },
    alt: { weeks: 13, text: "For mild rises, repeat liver tests over 3–6 months.", src: "acg" },
    ast: { weeks: 13, text: "For mild rises, repeat liver tests over 3–6 months.", src: "acg" },
    ggt: { weeks: 13, text: "Repeat with other liver tests over 3–6 months.", src: "acg" },
    hb: { weeks: 4, text: "On iron: a blood count after about 4 weeks to check the response.", src: "nhsiron" },
    iron: { weeks: 4, text: "On iron: a blood count after about 4 weeks to check the response.", src: "nhsiron" },
    ferritin: { weeks: 4, text: "On iron: a blood count after about 4 weeks; treatment usually continues 3 months after anaemia clears.", src: "nhsiron" },
    tsh: { weeks: 13, text: "Repeat after 3 months to confirm; on treatment, every 3 months until stable.", src: "nice" },
    egfr: { weeks: 13, text: "Repeat to confirm; a kidney problem counts as long-term only if it lasts 3 months.", src: "kdigo" },
    creatinine: { weeks: 13, text: "Repeat with eGFR to confirm; long-term only if it lasts 3 months.", src: "kdigo" }
  };
  const addDaysIso = (d, n) => { const [y, m, dd] = d.split("-").map(Number); const x = new Date(y, m - 1, dd + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };

  // Next blood test: items due (each with its own date), the earliest date, and what to repeat together.
  // 3.46: where an Indian guideline gives its own cut-off, compare it with the lab's range. The lab's range still
  // decides OK / high / low; the note only says when the lab's range reaches into what ICMR calls prediabetes.
  // ICMR Standard Treatment Workflow, Type 2 diabetes: prediabetes = HbA1c 5.7-6.4%, fasting glucose 100-125 mg/dL;
  // diabetes = HbA1c 6.5% or more, fasting glucose 126 mg/dL or more.
  const INDIA = { hba1c: { high: 5.7, band: "5.7 to 6.4", dia: 6.5, src: "icmrt2" }, glucose: { high: 100, band: "100 to 125", dia: 126, src: "icmrt2" } };
  function indiaNote(t0) {
    if (!t0 || !INDIA[t0.key] || unitState(t0.key, t0.unit) === "unknown") return null;
    const t = std(t0), g = INDIA[t.key], hi = t.high, v = Number(t.value), u = CATALOG[t.key].unit;
    if (hi == null || !(hi > g.high + 1e-9) || !isFinite(v)) return null;
    const st = status(t);
    const kind = st !== "ok" ? "lab" : v >= g.dia ? "dia" : v >= g.high ? "gap" : "lab";
    const range = (t.low != null ? `${t.low}–${hi}` : `up to ${hi}`) + " " + u;
    const text = kind === "dia" ? `Your result is inside your lab's range (${range}), but ICMR's guideline for Indians counts ${g.dia} ${u} or more as diabetes. Please see your doctor.`
      : kind === "gap" ? `Your result is inside your lab's range (${range}), but ICMR's guideline for Indians counts ${g.band} ${u} as prediabetes. Ask your doctor what this means for you.`
      : `Your lab's healthy range goes up to ${hi} ${u}. ICMR's guideline for Indians counts ${g.band} ${u} as prediabetes. Ask your doctor which applies to you.`;
    return { kind, flag: kind === "gap" || kind === "dia", text, short: kind === "dia" ? "ICMR: diabetes range" : kind === "gap" ? "ICMR: prediabetes range" : "", src: REF[g.src] };
  }

  function retest(reports, today) {
    if (!reports || !reports.length) return null;
    const L = latest(reports), items = [], doctor = [];
    for (const [k, t] of Object.entries(L)) {
      // 3.39: a test without a checked interval that is out of range: the doctor decides when to test again
      if (t.phase === "active" && otherSide(t)) { doctor.push({ key: k, text: "Ask your doctor when to test this again.", src: REF.mplabres }); continue; }
      if (live(t) && !RETEST[k] && t.phase === "active" && NEWT.includes(k)) { doctor.push({ key: k, text: "Ask your doctor when to test this again.", src: REF.mplabres }); continue; }
      if (!live(t) || !RETEST[k]) continue;
      const rt = RETEST[k];
      if (k === "hba1c" && t.value >= 6.5) { doctor.push({ key: k, text: rt.diabetes, src: SRC[rt.src] }); continue; }
      items.push({ key: k, due: addDaysIso(t.date, rt.weeks * 7), from: t.date, text: t.phase === "maintain" ? "Back in range: one more test confirms it. " + rt.text : rt.text, src: SRC[rt.src], phase: t.phase });
    }
    items.sort((a, b) => (a.due < b.due ? -1 : 1));
    if (!items.length) {
      if (doctor.length) return { routine: false, due: null, together: [], later: [], doctor, all: [] };
      const last = [...reports].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      return { routine: true, due: addDaysIso(last.date, 365), together: [], later: [], doctor, all: [] };
    }
    // repeat everything due within 4 weeks of the first date (or of today, if that date has passed) in one blood draw
    const first = items[0].due, anchor = today && today > first ? today : first, window = addDaysIso(anchor, 28);
    const together = items.filter(i => i.due <= window);
    return { routine: false, due: first, overdue: !!(today && first < today), together, later: items.filter(i => i.due > window), doctor, all: items };
  }

  // 3.52: the reports that count for results and the plan: your own once you have one; the sample reports only while you have none
  function counted(reports) { const all = reports || [], own = all.filter(r => !r.sample); return own.length ? own : all; }
  window.ResetRules = { floorLo, counted, ABS, INDIA, indiaNote, PDIR, otherSide, origin, byOrigin, usTag, BATCH1, BATCH2, BATCH4, BATCH5, NEWT, otherAbout, promote, labStatus, setSex, std, stdReport, unitState, verdict, SOON, trend, daysApart, starts, EASE_IDS, REF, HABIT_REF, refsFor, testRefs, CATALOG, EXTRA, RULES, NEED, MAINT, RETEST, SRC, keyFor, status, latest, plan, apply, effects, phasePlan, removedReason, retest, addDaysIso };
})();
