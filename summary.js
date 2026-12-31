// Report summary: a plain-language walkthrough of one report, built from fixed content (no AI).
(function () {
  const R = window.ResetRules;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(window.I18N&&I18N.loc, { day: "numeric", month: "short", year: "numeric" }); };

  // Per result: common causes, what it can lead to, one action, foods, things to cut, tests to ask about.
  const INFO = {
    vitd: { why: "Too little direct sun (indoor work, travel by car, winter smog) and few vitamin D foods.", risk: "Muscle weakness and aches, bone pain, and weaker bones over time; many people also feel tired.", act: "Daily midday sun and a vitamin D course from your doctor.", eat: ["Fatty fish (salmon, mackerel, tuna)", "Egg yolks", "Mushrooms", "Fortified milk"], tests: ["PTH and phosphorus", "Repeat vitamin D after 3 months"] },
    b12: { why: "B12 comes mainly from animal foods, so a mostly vegetarian diet, acidity medicines, metformin or poor absorption can lower it.", risk: "Tiredness, poor memory and focus, tingling or numbness in hands and feet; long-term nerve damage.", act: "B12 foods daily; ask your doctor about tablets or injections.", eat: ["Eggs", "Curd, milk, paneer", "Fish and chicken"], tests: ["Homocysteine or methylmalonic acid if borderline"] },
    hba1c: { why: "Insulin resistance: cells respond poorly to insulin, usually from belly fat, refined carbs, sugar and sitting a lot.", risk: "Prediabetes can become type 2 diabetes within a few years. Lifestyle changes at this stage can delay or prevent it.", act: "Walk after meals, cut sugar and refined carbs, lose some belly fat.", eat: ["Millets: jowar, bajra, ragi", "Dal, rajma, chana, sprouts", "Half a plate of vegetables"], avoid: ["Sugar in tea, sweets, cold drinks, juice", "Maida, white bread, big portions of white rice"], tests: ["Fasting insulin (HOMA-IR)", "Repeat HbA1c after 3 months"] },
    glucose: { why: "Insulin resistance, a carb-heavy dinner the night before, poor sleep or stress.", risk: "Repeated high readings point toward diabetes.", act: "Walk after dinner and keep dinner light and early.", eat: ["High-fibre foods", "Protein at every meal"], avoid: ["Late heavy dinners", "Sugary drinks"], tests: ["HbA1c"] },
    chol: { why: "Diet high in saturated and trans fats, genetics, low activity.", risk: "Builds up in arteries over the years.", act: "Cut fried food; walk daily.", eat: ["Oats", "Nuts", "Fish"], avoid: ["Fried and bakery food", "Vanaspati and reused oil"], tests: ["Repeat lipid profile after 3 months"] },
    hdl: { why: "Little exercise, belly fat, refined carbs, smoking and genetics.", risk: "Less cholesterol is cleared from artery walls, which raises heart risk.", act: "Regular brisk walking and some strength training.", eat: ["Walnuts and almonds", "Flaxseed or chia", "Fish twice a week", "Mustard or olive oil in moderation"], avoid: ["Smoking"], tests: [] },
    ldl: { why: "Saturated and trans fats, fried food, genetics.", risk: "Plaque in arteries over years.", act: "Cut fried and bakery food.", eat: ["Oats", "Dal and beans", "Nuts"], avoid: ["Fried snacks", "Bakery items", "Ghee and butter in large amounts"], tests: ["Repeat lipid profile after 3 months"] },
    tg: { why: "Extra sugar, refined carbs, alcohol and late meals; a hallmark of insulin resistance.", risk: "Raises heart risk and fatty liver risk. Responds to diet within weeks.", act: "Cut sugar and alcohol; eat dinner early.", eat: ["Fish", "Vegetables", "Whole grains"], avoid: ["Added sugar", "Alcohol", "Late heavy dinners"], tests: [] },
    alt: { why: "Most often fatty liver, linked to sugar, belly fat and triglycerides. Alcohol, some medicines and supplements also raise it.", risk: "Long-standing fatty liver can lead to scarring (fibrosis) and cirrhosis. Losing 5–10% of body weight reduces liver fat.", act: "No alcohol, less sugar, early dinner, lose some weight.", eat: ["Vegetables", "Whole grains and millets"], avoid: ["Alcohol", "Sugar, sweets and refined flour (maida)", "Unneeded painkillers"], tests: ["Ultrasound of the abdomen (fatty liver)"] },
    ast: { why: "Liver stress, or muscle strain after heavy exercise.", risk: "Read together with ALT.", act: "Avoid alcohol; recheck with ALT.", avoid: ["Alcohol"], tests: [] },
    ggt: { why: "Alcohol, fatty liver, some medicines.", risk: "Points to liver stress, especially from alcohol.", act: "Stop alcohol for at least 3 months.", avoid: ["Alcohol"], tests: [] },
    crp: { why: "A recent cold, fever, injury or tooth problem; also belly fat, fatty liver and low vitamin D.", risk: "Long-term inflammation damages blood vessels. One reading can be temporary.", act: "Repeat in 2–4 weeks when you are well.", eat: ["Vegetables and fruit"], avoid: ["Ghee, butter and vanaspati", "Charred or burnt grilled meat"], tests: ["Repeat hs-CRP and ESR in 2–4 weeks"] },
    esr: { why: "Any inflammation or infection; it is a non-specific test.", risk: "Meaningful only with other results.", act: "Repeat with hs-CRP.", tests: ["Repeat ESR with hs-CRP"] },
    calcium: { why: "Usually low vitamin D, which you need to absorb calcium.", risk: "Muscle cramps, tingling, and bone loss over time.", act: "Calcium foods daily; fix vitamin D.", eat: ["Curd, milk, paneer", "Ragi", "Til (sesame)", "Green leafy vegetables"], tests: ["Albumin, PTH"] },
    phosphorus: { why: "Low vitamin D or raised PTH; also varies with meals and time of day.", risk: "Weak bones and muscles if it stays low.", act: "Fix vitamin D; repeat fasting.", eat: ["Dairy", "Eggs", "Meat and fish"], tests: ["Repeat fasting phosphorus", "PTH"] },
    tsh: { why: "An under- or over-active thyroid.", risk: "Affects weight, energy, cholesterol and mood.", act: "See your doctor; don't start thyroid medicine on your own.", tests: ["Free T3 and T4", "Thyroid antibodies"] },
    creatinine: { why: "Reduced kidney filtering, dehydration, high muscle mass or protein supplements.", risk: "Needs a doctor's review if it stays high.", act: "Drink enough water; see your doctor.", avoid: ["Unneeded painkillers", "Unproven health supplements"], tests: ["Repeat with eGFR", "Urine protein"] },
    egfr: { why: "Reduced kidney filtering.", risk: "Needs a doctor's review before supplements or new medicines.", act: "See your doctor.", avoid: ["Unneeded painkillers", "Unproven health supplements"], tests: ["Urine albumin"] },
    uric: { why: "Purine-rich food, alcohol (especially beer), sugary drinks, dehydration.", risk: "Gout and kidney stones.", act: "More water; less alcohol and sugary drinks.", eat: ["Low-fat dairy"], avoid: ["Beer and alcohol", "Sugary drinks", "Red meat, organ meat and shellfish"], tests: [] },
    hb: { why: "Low iron, B12 or folate, or blood loss.", risk: "Tiredness, breathlessness and paleness (anaemia).", act: "Iron foods with vitamin C; see your doctor.", eat: ["Dal, rajma, greens", "Eggs and meat", "Lemon or amla with meals"], avoid: ["Tea or coffee with meals"], tests: ["Ferritin", "B12 and folate"] },
    iron: { why: "Low iron intake or absorption, or blood loss.", risk: "Can lead to anaemia.", act: "Iron foods with vitamin C.", eat: ["Dal, rajma, greens", "Eggs and meat", "Lemon or amla with meals"], avoid: ["Tea or coffee with meals"], tests: ["Ferritin"] },
    ferritin: { why: "Low iron stores.", risk: "Tiredness, even before anaemia shows.", act: "Iron foods with vitamin C; ask your doctor about iron.", eat: ["Dal, greens", "Eggs and meat", "Vitamin C with meals"], avoid: ["Tea or coffee with meals"], tests: ["Haemoglobin"] },
    // 3.39, batch 1: from the MedlinePlus Medical Encyclopedia and Lab Tests pages (normal results, what abnormal results mean).
    // Only possible causes, never a diagnosis; no habits change for these tests.
    rbc: { why: "Low: anaemia, blood loss, or too little iron, folic acid or vitamin B12; kidney disease and pregnancy can also lower it. High: dehydration, smoking, living at a high altitude, and some heart, lung and bone marrow conditions.", risk: "A low count can make you tired and short of breath. Many causes are easy to treat once found.", act: "Ask your doctor what is behind it. Drink enough water before a repeat test." },
    wbc: { why: "Low: some viral infections, some medicines, and problems with the bone marrow, liver or spleen. High: most often an infection or inflammation; smoking, stress and some medicines also raise it.", risk: "A one-off change during an infection is common. A count that stays out of range needs your doctor to look into it.", act: "Ask your doctor whether to repeat it once you are well." },
    plt: { why: "Low: some medicines, infections, autoimmune conditions and problems with the bone marrow, spleen or liver. High: iron deficiency, after some infections or surgery, inflammation, and some bone marrow conditions.", risk: "A very low count (under 50,000) raises the risk of bleeding.", act: "Ask your doctor what is behind it. If the count is low, ask how to prevent bleeding and what to do if you bleed." },
    hct: { why: "Low: anaemia, blood loss, long-term illness, kidney disease, or too little iron, folate or B12. High: dehydration, smoking, high altitude, and some heart, lung and bone marrow conditions.", risk: "It usually moves with haemoglobin and red blood cells.", act: "Ask your doctor what it means together with your haemoglobin." },
    mcv: { why: "Small cells (low): often low iron, sometimes thalassaemia or lead. Large cells (high): low folate or vitamin B12, some medicines, or liver disease.", risk: "It helps tell different kinds of anaemia apart.", act: "Ask your doctor what it means together with your haemoglobin, iron and B12." },
    mch: { why: "Low: often low iron. High: low folate or vitamin B12, or liver disease.", risk: "It helps tell different kinds of anaemia apart.", act: "Ask your doctor what it means together with your haemoglobin and iron." },
    mchc: { why: "Low: often low iron. A value outside the range can also come from how the sample was handled.", risk: "It helps tell different kinds of anaemia apart.", act: "Ask your doctor what it means together with your haemoglobin." },
    mpv: { why: "High: your platelets are larger than usual. This may mean your bone marrow is making many new platelets. It can go with a low platelet count, some bone marrow conditions, heart disease, diabetes and some kinds of anaemia. Low: your platelets are smaller than usual. This may mean your bone marrow isn't making enough new platelets. It can go with some infections, autoimmune conditions, some medicines and heavy drinking.", risk: "An MPV result alone can't diagnose a condition. Your doctor reads it together with your platelet count.", act: "Ask your doctor what it means together with your platelet count." },
    rdw: { why: "High: your red blood cells vary in size more than usual. It can go with anaemia, and with long-term liver, heart or kidney disease, diabetes and some cancers.", risk: "A low RDW is not a sign of anaemia and isn't usually something to worry about.", act: "Ask your doctor what it means together with your other blood count results." },
    neut: { why: "High: an infection, inflammation, stress or smoking. Low: viral infections such as flu, some medicines, and some bone marrow conditions.", risk: "These cells fight infection, so a low count can make infections more likely.", act: "Ask your doctor whether to repeat it once you are well." },
    lymph: { why: "High: viral infections and some long-term infections. Low: steroids, some infections, severe illness and ageing.", risk: "A rise or fall in one kind of white blood cell changes the percentage of the others.", act: "Ask your doctor whether to repeat it once you are well." },
    mono: { why: "High: viral infections, long-term inflammation, tuberculosis and some parasite infections.", risk: "A rise or fall in one kind of white blood cell changes the percentage of the others.", act: "Ask your doctor what it means for you." },
    eos: { why: "High: allergies and infections with worms or other parasites; less often other conditions.", risk: "A rise or fall in one kind of white blood cell changes the percentage of the others.", act: "Ask your doctor whether you need a stool test or allergy check." },
    baso: { why: "High: allergic reactions, and less often some blood conditions.", risk: "These cells are rare, so small changes are common.", act: "Ask your doctor what it means for you." },
    anc: { why: "High: an infection, inflammation, stress or smoking. Low: viral infections such as flu, some medicines, and some bone marrow conditions.", risk: "These cells fight infection, so a low count can make infections more likely.", act: "Ask your doctor whether to repeat it once you are well." },
    alc: { why: "High: viral infections and some long-term infections. Low: steroids, some infections, severe illness and ageing.", risk: "Your doctor reads it together with the rest of the blood count.", act: "Ask your doctor whether to repeat it once you are well." },
    amc: { why: "High: viral infections, long-term inflammation, tuberculosis and some parasite infections.", risk: "Your doctor reads it together with the rest of the blood count.", act: "Ask your doctor what it means for you." },
    aec: { why: "High: allergies and infections with worms or other parasites; less often other conditions.", risk: "Your doctor reads it together with the rest of the blood count.", act: "Ask your doctor whether you need a stool test or allergy check." },
    abc: { why: "High: allergic reactions, and less often some blood conditions.", risk: "These cells are rare, so small changes are common.", act: "Ask your doctor what it means for you." },
    bili: { why: "High: red blood cells breaking down faster than usual, liver problems (hepatitis, scarring), Gilbert syndrome (harmless and common), or a blocked bile duct, for example by gallstones.", risk: "High levels can cause jaundice: yellow skin and eyes.", act: "Ask your doctor what is behind it. See a doctor soon if your skin or eyes turn yellow." },
    dbili: { why: "High: the liver or bile ducts aren't clearing bilirubin well, for example with hepatitis or gallstones.", risk: "It helps your doctor tell liver and bile duct problems apart from red blood cells breaking down.", act: "Ask your doctor what it means together with your other liver tests." },
    ibili: { why: "High: red blood cells breaking down faster than usual, or Gilbert syndrome (harmless and common).", risk: "It is usually worked out from the total and direct bilirubin.", act: "Ask your doctor what it means together with your other liver tests." },
    alp: { why: "High: liver or bile duct problems, bone conditions, a healing fracture, or an over-active thyroid. Growing children and pregnant women normally have higher levels. Low: malnutrition, low zinc or an under-active thyroid.", risk: "Your doctor can tell from other tests whether it comes from the liver or the bones.", act: "Ask your doctor what it means together with your other liver tests and vitamin D." },
    tprot: { why: "High: long-term inflammation or infection, and some blood conditions. Low: liver or kidney disease, poor nutrition or poor absorption of food.", risk: "It is made up of albumin and globulins, which say more.", act: "Ask your doctor what it means together with your albumin." },
    alb: { why: "Low: liver disease, kidney disease, a low-protein diet, or problems absorbing food. High: usually dehydration.", risk: "Low albumin can let fluid leak out of blood vessels and cause swelling.", act: "Ask your doctor what is behind it." },
    glob: { why: "High: infection, inflammation, immune conditions or some cancers. Low: liver or kidney disease, or malnutrition.", risk: "Dehydration, pregnancy and some medicines can also change it.", act: "Ask your doctor what it means for you." },
    agratio: { why: "It changes when albumin or globulin changes.", risk: "Your doctor reads it together with albumin and globulin.", act: "Ask your doctor what it means together with your albumin and globulin." },
    bun: { why: "High: dehydration, kidney disease, a lot of protein in the diet, bleeding in the stomach or gut, or heart failure. Low: liver disease, a low-protein diet or drinking a lot of water.", risk: "It is read together with creatinine and eGFR to check the kidneys.", act: "Ask your doctor what it means together with your creatinine and eGFR. Drink enough water before a repeat test." },
    urea: { why: "High: dehydration, kidney disease, a lot of protein in the diet, or bleeding in the stomach or gut. Low: liver disease or a low-protein diet.", risk: "It is read together with creatinine and eGFR to check the kidneys.", act: "Ask your doctor what it means together with your creatinine and eGFR. Drink enough water before a repeat test." },
    ft4: { why: "High: an overactive thyroid (such as Graves disease), thyroiditis, a toxic goiter or nodules, or too much thyroid medicine. Low: an underactive thyroid (such as Hashimoto disease), a severe illness, fasting or some medicines.", risk: "It is read together with TSH and other thyroid tests. Pregnancy, the contraceptive pill and liver problems can also change it.", act: "Ask your doctor what it means together with your TSH." },
    ft3: { why: "High: an overactive thyroid (such as Graves disease), a toxic nodular goiter, or thyroid medicines and some supplements. Low: an underactive thyroid, thyroiditis (such as Hashimoto disease), a severe or long illness, or starvation.", risk: "Normal T3 alone does not rule out a thyroid problem. It is read together with TSH and T4.", act: "Ask your doctor what it means together with your TSH and T4." },
    t3: { why: "High: an overactive thyroid (such as Graves disease), a toxic nodular goiter, thyroid medicines and some supplements, pregnancy or the contraceptive pill. Low: an underactive thyroid, thyroiditis, a severe or long illness, or starvation.", risk: "Normal T3 alone does not rule out a thyroid problem. It is read together with TSH and T4.", act: "Ask your doctor what it means together with your TSH and T4." },
    t4: { why: "High: an overactive thyroid (such as Graves disease), thyroiditis or a toxic goiter. Low: an underactive thyroid (such as Hashimoto disease), thyroiditis, or treatment for an overactive thyroid.", risk: "Total T4 also changes with the proteins that carry it, so doctors usually read free T4 and TSH with it.", act: "Ask your doctor what it means together with your TSH." },
    antitpo: { why: "A raised level may mean Hashimoto's disease or, less often, Graves' disease: the immune system attacking the thyroid.", risk: "The more thyroid antibodies, the more likely an autoimmune thyroid problem. If one is found, there are medicines to manage it.", act: "Ask your doctor what it means together with your TSH and T4." },
    tibc: { why: "High: the body is short of iron (iron deficiency anaemia) or late pregnancy. Low: red blood cells breaking down too fast, low protein in the blood, inflammation, liver disease, malnutrition, or some kinds of anaemia.", risk: "It is read together with iron, ferritin and transferrin saturation.", act: "Ask your doctor what it means together with your iron and ferritin." },
    tsat: { why: "Low: often the body is short of iron. High: the body may have too much iron.", risk: "It is read together with iron, ferritin and TIBC.", act: "Ask your doctor what it means together with your iron and ferritin." },
    uibc: { why: "High: often the body is short of iron. Low: the iron-carrying protein is mostly full, which can happen with too much iron.", risk: "It is read together with iron, TIBC and ferritin.", act: "Ask your doctor what it means together with your iron and ferritin." },
    sodium: { why: "High: losing fluid (heavy sweating, diarrhoea, burns), not drinking enough, too much salt, adrenal gland problems, or some medicines. Low: heart, kidney or liver problems, very high blood sugar or triglycerides, some medicines (such as water pills), or drinking a very large amount of water.", risk: "A very high or very low level can affect the brain and needs a doctor soon.", act: "Ask your doctor what is behind it. Don't change how much salt or water you take before you ask." },
    potassium: { why: "High: kidney problems, some blood pressure medicines (ACE inhibitors, ARBs, some water pills), injury to muscles, or too much potassium in the diet. Low: vomiting, diarrhoea, some water pills, or too little potassium in the diet.", risk: "Potassium that is too high or too low can affect the heartbeat, so a result far out of range needs a doctor soon.", act: "Ask your doctor what is behind it, especially if you take blood pressure medicines or water pills." , eat: ["Beans and lentils", "Banana", "Dry fruits", "Coconut water", "Fresh vegetables and fruit"], foodSide: "low" },
    chloride: { why: "High: diarrhoea, kidney disease or too much acid in the blood. Low: vomiting, heavy sweating, dehydration, heart failure or some hormone problems.", risk: "It is read together with sodium, potassium and bicarbonate.", act: "Ask your doctor what it means together with your other salts." },
    bicarb: { why: "Low: too much acid in the blood, for example from kidney disease, diarrhoea or uncontrolled diabetes (ketoacidosis). High: vomiting, dehydration, heavy sweating or some hormone problems.", risk: "It shows the acid balance of the blood and is read together with your other salts.", act: "Ask your doctor what it means together with your other salts." },
    mg: { why: "Low: heavy alcohol use, uncontrolled diabetes, long-lasting diarrhoea, kidney disease, pancreatitis, or some medicines (acid reflux medicines, water pills). High: kidney failure, dehydration or some medicines.", risk: "Magnesium works with calcium and potassium.", act: "Ask your doctor what is behind it, and whether any of your medicines can change it." , eat: ["Dal and other pulses", "Green leafy vegetables"], foodSide: "low" },
    ppbs: { why: "High: the body is not handling the sugar from food well, as in prediabetes or diabetes.", risk: "Doctors confirm diabetes with a fasting sugar, HbA1c or a glucose tolerance test, not with one after-meal reading.", act: "Ask your doctor what it means together with your fasting sugar and HbA1c." },
    rbs: { why: "High: diabetes that is not found yet or not well controlled, stress from illness, or some other conditions. A random level of 200 mg/dL or higher often means diabetes.", risk: "Your doctor will order a fasting sugar, HbA1c or a glucose tolerance test to check.", act: "Ask your doctor what it means together with your fasting sugar and HbA1c." },
    insulin: { why: "High with normal sugar: the body may be making extra insulin because the cells don't respond to it well (insulin resistance). Low with high sugar: the pancreas may not be making enough insulin.", risk: "An insulin result alone is usually not enough: it is read together with your blood sugar.", act: "Ask your doctor what it means together with your blood sugar." },
    cpep: { why: "High: the body is making a lot of insulin, as in type 2 diabetes, or kidney failure. Low: the body is not making enough insulin, as in type 1 diabetes and some cases of type 2.", risk: "It is not used to diagnose diabetes. It depends on your age, health and medicines.", act: "Ask your doctor what it means together with your blood sugar." },
    folate: { why: "Low: too little folate in the diet, a gut problem that stops it being absorbed (such as celiac disease), or malnutrition.", risk: "Low folate can cause a kind of anaemia with large red blood cells.", act: "Ask your doctor what is behind it before you take any supplement.", eat: ["Green leafy vegetables", "Beans, dal and other pulses", "Fresh fruit"] },
    // batch 4 (MedlinePlus Medical Encyclopedia and Lab Tests pages, checked Dec 2026)
    lpa: { why: "High: your Lp(a) level is mostly inherited. A high level is linked to a higher risk of hardened arteries (atherosclerosis), stroke and heart attack.", risk: "It is not changed by weight, diet or exercise, so your doctor reads it with your other heart risks.", act: "Ask your doctor what it means for your heart risk together with your cholesterol." },
    apob: { why: "High: high fats in the blood (hyperlipidemia), sometimes inherited (familial hypercholesterolemia).", risk: "A high level may mean a higher risk of heart disease, even when your cholesterol is at its target with treatment.", act: "Ask your doctor what it means together with your cholesterol and LDL." },
    homocys: { why: "High: often too little vitamin B12 or folic acid; also kidney disease, an underactive thyroid, or a rare inherited condition (homocystinuria). It also goes up with age and smoking.", risk: "A high level may mean a higher risk of heart disease and stroke, but it doesn't always mean a condition that needs treatment.", act: "Ask your doctor what it means together with your B12 and folate." },
    ck: { why: "High: most often injury or stress to the muscles (an accident, burns, extreme exercise, muscle diseases); also a heart attack, a brain injury or stroke, or an underactive or overactive thyroid.", risk: "Your doctor may check which form of CK is high (such as CK-MB for the heart) to find the tissue affected. Intense exercise and alcohol in the days before the test can raise it.", act: "Ask your doctor what is behind it, and tell them about any recent injury or hard exercise." },
    ldh: { why: "High: tissue damage somewhere in the body, for example the liver, muscles, heart, lungs or blood cells (haemolytic anaemia), or some infections and cancers.", risk: "LDH shows that tissue is damaged but not where, so your doctor may order other tests to find out.", act: "Ask your doctor what it means together with your other results." },
    testo: { why: "Low: a long-term illness, pituitary or thyroid problems, too much body fat, sleep apnoea, problems of the testicles, or age. High: some conditions of the ovaries or adrenal glands, or medicines and supplements that raise it.", risk: "Low testosterone can affect sex drive, mood and muscle in men. The normal level depends on your age and sex.", act: "Ask your doctor what it means for you before you take any supplement." },
    fsh: { why: "In women, high: menopause (also early menopause) or some pituitary problems; low: being very underweight, not ovulating, pregnancy or pituitary problems. In men, high: the testicles may not be working well; low: pituitary or brain problems.", risk: "FSH is read together with LH and your other hormones.", act: "Ask your doctor what it means together with your other hormone results." },
    lh: { why: "In women, high: not ovulating, polycystic ovary syndrome (PCOS) or menopause. In men, high: the testicles may not be working well. Low: the pituitary gland not making enough hormone.", risk: "LH is read together with FSH and your other hormones. In women it changes through the cycle.", act: "Ask your doctor what it means together with your other hormone results." },
    e2: { why: "Abnormal levels are linked to early puberty in girls, breast growth in men, missed periods, ovaries that work less, some inherited conditions, rapid weight loss or low body fat.", risk: "The normal level changes with sex, age, the menstrual cycle and menopause.", act: "Ask your doctor what it means together with your other hormone results." },
    prl: { why: "High: an underactive thyroid, kidney disease, a pituitary tumour that makes prolactin (prolactinoma), stress, recent exercise or a high-protein meal, or some medicines.", risk: "A high result is often tested again in the early morning after an 8-hour fast.", act: "Ask your doctor what it means and whether any of your medicines can raise it. Don't stop a medicine on your own." },
    cortisol: { why: "High: Cushing syndrome, a tumour of the pituitary or adrenal gland, stress or a sudden illness. Low: Addison disease, a pituitary problem, or steroid medicines (tablets, creams, inhalers, injections).", risk: "Cortisol changes through the day, so the time the blood was taken matters.", act: "Ask your doctor what it means. Don't stop a steroid medicine on your own." },
    pth: { why: "High: long-term kidney disease, too little calcium or vitamin D, or swelling of the glands (primary hyperparathyroidism). Low: the glands removed or damaged in neck surgery, or too much calcium for a long time.", risk: "PTH is read together with your calcium, phosphorus and vitamin D.", act: "Ask your doctor what it means together with your calcium and vitamin D." },
    amylase: { why: "High: pancreatitis, a blocked pancreas or bile duct, an inflamed gallbladder, salivary gland infection (such as mumps), a blocked intestine or some cancers. Low: damage or scarring of the pancreas, heart failure or pregnancy.", risk: "It is read together with lipase.", act: "Ask your doctor what it means together with your lipase." },
    lipase: { why: "High: pancreatitis, a blocked pancreas or bile duct, pancreatic cancer, a blocked bowel, celiac disease, kidney failure or a perforated ulcer.", risk: "It is read together with amylase.", act: "Ask your doctor what it means together with your amylase." },
    pt: { why: "Longer than normal, if you don't take a blood thinner: a bleeding disorder, liver disease or too little vitamin K.", risk: "If you take warfarin, your doctor keeps it longer on purpose and checks it often. Ask your doctor what result is right for you.", act: "Ask your doctor what it means. Don't change a blood thinner on your own." },
    inr: { why: "Above 1.1, if you don't take a blood thinner: your blood clots more slowly than normal, as with a bleeding disorder, liver disease or too little vitamin K.", risk: "If you take warfarin, your doctor usually keeps your INR between 2 and 3. Above 3 raises the risk of bleeding; below 2, the risk of a clot.", act: "Ask your doctor what it means. Don't change a blood thinner on your own." },
    aptt: { why: "Longer than normal: a bleeding disorder, liver disease, poor absorption of food, too little vitamin K, or a blood thinner such as heparin.", risk: "It is usually read together with PT.", act: "Ask your doctor what it means, especially if you take a blood thinner." },
    fibrinogen: { why: "Abnormal: the body using up fibrinogen (DIC), too little from birth, heavy bleeding, or an infection or inflammation.", risk: "It is read together with your other clotting tests.", act: "Ask your doctor what it means together with your other clotting tests." }
  };

  const HABITS = [
    { keys: ["vitd", "calcium", "phosphorus"], habit: "Sunlight on bare arms and legs", target: "20–30 min, 11 am–1 pm, 4–5 days a week" },
    { keys: ["hba1c", "glucose", "hdl", "tg", "alt", "crp"], habit: "Brisk walking", target: "30–45 min, 5 days a week" },
    { keys: ["hba1c", "hdl"], habit: "Strength training", target: "2–3 days a week" },
    { keys: ["hba1c", "tg", "alt", "crp"], habit: "Waist size", target: "Under 90 cm for men, 80 cm for women" },
    { keys: ["hba1c", "glucose", "crp"], habit: "Sleep", target: "7+ hours" },
    { keys: ["uric", "creatinine"], habit: "Water", target: "2.5–3 litres a day" }
  ];

  // close to the edge of the healthy range (inside it)
  function near(t) {
    const c = R.CATALOG[t.key], lo = t.low ?? c.low ?? R.floorLo(t), hi = t.high ?? c.high, v = t.value;
    if (t.status !== "ok") return false;
    const span = (hi ?? lo * 2) - (lo || 0);
    if (c.dir !== "low" && hi != null && v >= hi - span * 0.1) return true;
    if (c.dir !== "high" && lo && v <= lo + span * 0.1) return true;
    return false;
  }
  // how far outside the range, as a fraction of the limit (for ordering)
  // weights: small changes matter more for some results (HbA1c), less for one-off ones (hs-CRP)
  const WEIGHT = { anc: 0.3, alc: 0.3, amc: 0.3, aec: 0.3, abc: 0.3, ck: 0.5, ldh: 0.5, e2: 0.3, fsh: 0.3, lh: 0.3, fibrinogen: 0.5, inr: 1.5, pt: 1.2, t3: 0.5, t4: 0.5, uibc: 0.3, tsat: 0.5, chloride: 0.5, bicarb: 0.5, insulin: 0.5, cpep: 0.5, sodium: 1.5, potassium: 1.5, ft4: 1.5, neut: 0.3, lymph: 0.3, mono: 0.3, eos: 0.3, baso: 0.3, mcv: 0.3, mch: 0.3, mchc: 0.3, rdw: 0.3, tprot: 0.3, glob: 0.3, agratio: 0.3, ibili: 0.3, plt: 1.5, wbc: 1.2, vitd: 1.5, b12: 1.5, hba1c: 6, glucose: 3, crp: 0.3, esr: 0.3, tsh: 2, egfr: 3, creatinine: 2, hb: 3 };
  function severity(t) {
    const c = R.CATALOG[t.key], lo = t.low ?? c.low ?? R.floorLo(t), hi = t.high ?? c.high, v = t.value, w = WEIGHT[t.key] || 1;
    if (t.status === "low") return w * (lo - v) / lo;
    if (t.status === "high") return w * (v - hi) / hi;
    return 0;
  }
  function label(t) {
    const v = t.value;
    if (t.key === "vitd" && t.status === "low") return v < 10 ? "Severe deficiency" : v < 20 ? "Deficient" : "Insufficient";
    if (t.key === "hba1c" && t.status === "high") return v >= 6.5 ? "Diabetes range" : "Prediabetes";
    if (t.key === "crp" && t.status === "high") return v > 10 ? "Very high" : "High heart-risk band";
    return t.status === "low" ? "Below range" : t.status === "high" ? "Above range" : "Close to the limit";
  }
  const uniq = a => [...new Set(a)];

  // ---------- The big picture: group out-of-range results by root cause ----------
  const ROOTS = [
    { id: "a", cls: "ra", title: "Low sunlight and nutrient gaps", sub: "Little direct sun, few animal foods, poor absorption",
      keys: ["vitd", "calcium", "phosphorus", "b12", "hb", "iron", "ferritin"],
      leads: [{ keys: ["vitd", "calcium", "phosphorus"], text: "Weak bones, aches, fatigue" }, { keys: ["b12"], text: "Tingling, low energy, poor focus" }, { keys: ["hb", "iron", "ferritin"], text: "Tiredness, breathlessness" }] },
    { id: "b", cls: "rb", title: "Insulin resistance", sub: "Belly fat, refined carbs and sugar, sitting a lot, poor sleep",
      keys: ["hba1c", "glucose", "tg", "hdl", "ldl", "chol", "alt", "ggt", "ast", "crp", "esr", "uric"],
      leads: [{ keys: ["hba1c", "glucose"], text: "Type 2 diabetes later" }, { keys: ["tg", "hdl", "ldl", "chol", "crp", "esr"], text: "Higher heart risk" }, { keys: ["alt", "ggt", "ast"], text: "Fatty liver" }, { keys: ["uric"], text: "Gout, kidney stones" }] },
    { id: "c", cls: "rc", title: "Needs a doctor's check", sub: "These have causes the app can't work on by itself",
      keys: ["tsh", "egfr", "creatinine"], leads: [{ keys: ["tsh", "egfr", "creatinine"], text: "Discuss with your doctor" }] }
  ];
  const SHORTN = { anc: "Neutrophils (count)", alc: "Lymphocytes (count)", amc: "Monocytes (count)", aec: "Eosinophils (count)", abc: "Basophils (count)", lpa: "Lp(a)", apob: "ApoB", homocys: "Homocysteine", ck: "CK", ldh: "LDH", testo: "Testosterone", fsh: "FSH", lh: "LH", e2: "Estradiol", prl: "Prolactin", cortisol: "Cortisol", pth: "PTH", amylase: "Amylase", lipase: "Lipase", pt: "PT", inr: "INR", aptt: "APTT", fibrinogen: "Fibrinogen", ft4: "Free T4", ft3: "Free T3", t3: "T3", t4: "T4", antitpo: "Anti-TPO", tibc: "TIBC", tsat: "Iron saturation", uibc: "UIBC", sodium: "Sodium", potassium: "Potassium", chloride: "Chloride", bicarb: "Bicarbonate", mg: "Magnesium", ppbs: "Sugar after a meal", rbs: "Random sugar", insulin: "Insulin", cpep: "C-peptide", folate: "Folate", vitd: "Vitamin D", b12: "B12", hba1c: "HbA1c", glucose: "Fasting sugar", chol: "Cholesterol", hdl: "HDL", ldl: "LDL", tg: "Triglycerides", alt: "ALT", ast: "AST", ggt: "GGT", crp: "hs-CRP", esr: "ESR", calcium: "Calcium", phosphorus: "Phosphorus", tsh: "TSH", creatinine: "Creatinine", egfr: "eGFR", uric: "Uric acid", hb: "Haemoglobin", iron: "Iron", ferritin: "Ferritin", rbc: "RBC", wbc: "WBC", plt: "Platelets", hct: "Haematocrit", mcv: "MCV", mch: "MCH", mchc: "MCHC", rdw: "RDW", neut: "Neutrophils", lymph: "Lymphocytes", mono: "Monocytes", eos: "Eosinophils", baso: "Basophils", bili: "Bilirubin", dbili: "Direct bilirubin", ibili: "Indirect bilirubin", alp: "ALP", tprot: "Total protein", alb: "Albumin", glob: "Globulin", agratio: "A/G ratio", bun: "BUN", urea: "Urea" };
  function bigPicture(bad) {
    if (bad.length < 2) return "";
    const has = k => bad.find(t => t.key === k);
    const groups = ROOTS.map(r => ({ r, items: bad.filter(t => r.keys.includes(t.key)) })).filter(g => g.items.length);
    if (!groups.length) return "";
    const n = groups.filter(g => g.r.id !== "c").length;
    const link = has("vitd") && (has("crp") || has("esr")) ? `<p class="bp-link"><span aria-hidden="true">↔</span> Low vitamin D can also add to inflammation, so fixing it may help your ${has("crp") ? "hs-CRP" : "ESR"} too.</p>` : "";
    return `<div class="card bp"><span class="eyebrow">The big picture</span>
      <h3 style="margin:4px 0 6px">${n > 1 ? `${n} root causes explain almost everything` : n === 1 ? "One root cause explains most of this" : "What to take to your doctor"}</h3>
      <p class="note">Your ${bad.length} out-of-range results aren't ${bad.length} separate problems. ${n ? "They trace back to " + (n > 1 ? "a few roots" : "one root") + ". Fix the root and most numbers move together." : ""}</p>
      ${groups.map(({ r, items }) => {
        const leads = r.leads.filter(l => l.keys.some(k => items.some(t => t.key === k)));
        return `<div class="bp-g ${r.cls}">
          <div class="bp-root"><b>${esc(r.title)}</b><span>${esc(r.sub)}</span></div>
          <div class="bp-arrow" aria-hidden="true"></div>
          <div class="bp-items">${items.map(t => `<span class="bp-chip">${esc(SHORTN[t.key] || R.CATALOG[t.key].name)} <b>${t.value}</b> ${t.status === "low" ? "↓" : "↑"}</span>`).join("")}</div>
          <div class="bp-arrow" aria-hidden="true"></div>
          <div class="bp-leads"><span class="eyebrow">Can lead to</span>${leads.map(l => `<span class="bp-lead">${esc(l.text)}</span>`).join("")}</div>
        </div>`;
      }).join("")}
      ${link}
    </div>`;
  }

  function build(report, all) {
    const upto = all.filter(r => r.date <= report.date && (r.date < report.date || r.id === report.id));
    const L = R.latest(upto);
    const own = new Set((report.tests || []).map(t => t.key));
    const rows = Object.entries(L).filter(([k]) => own.has(k)).map(([k, t]) => ({ ...t, key: k }));
    const bad = rows.filter(t => t.status === "low" || t.status === "high").sort((a, b) => severity(b) - severity(a));
    const close = rows.filter(t => near(t));
    const ok = rows.filter(t => t.status === "ok" && !near(t)), none = rows.filter(t => t.status === "none");
    return { L, rows, bad, close, ok, none };
  }

  function rangeText(t) {
    const c = R.CATALOG[t.key], lo = t.low ?? c.low ?? R.floorLo(t), hi = t.high ?? c.high;
    if (lo == null && hi == null) return "not given on your report";
    if (hi == null) return `${lo}+`;
    if (c.dir === "high" || !lo) return `under ${hi}`;
    if (c.dir === "low") return `${lo}+`;
    return `${lo}–${hi}`;
  }
  function trendText(t) {
    if (!t.prev) return "";
    const d = t.value - t.prev.value;
    if (Math.abs(d) < 1e-9) return `Same as ${fmtDate(t.prev.date)}.`;
    const k = (R.trend(t) || {}).kind;
    return `${d > 0 ? "Up" : "Down"} from ${t.prev.value} on ${fmtDate(t.prev.date)}${k === "back" ? ", back in range" : k === "out" ? ", now out of range" : ""}.`;
  }

  function html(report, all, barFn) {
    const { rows, bad, close, ok, none } = build(report, all);
    const above = bad.filter(t => t.status === "high").length, below = bad.filter(t => t.status === "low").length;
    // 3.52: the same three counts as Results → Overview and All results (back in range = in range after being out of range)
    const inr = rows.filter(t => t.status === "ok"), back = inr.filter(t => t.phase === "maintain"), normal = inr.filter(t => t.phase !== "maintain");
    const plan = R.plan(all.filter(r => r.date <= report.date));
    const eat = uniq(bad.flatMap(t => infoFor(t).eat || [])).slice(0, 10);
    const avoid = uniq(bad.flatMap(t => infoFor(t).avoid || [])).slice(0, 8);
    const qs = questions(bad, all.filter(r => r.date <= report.date).flatMap(r => r.tests.map(t => t.key)));
    const habits = HABITS.filter(h => h.keys.some(k => bad.some(t => t.key === k)));
    const card = (t, short) => {
      const c = R.CATALOG[t.key], info = infoFor(t);
      return `<div class="mcard st-${t.status === "ok" ? "near" : t.status}">
        <div class="mtop"><span class="nm">${esc(c.name)}<span class="pill2">${t.status === "ok" ? "near" : t.status}</span></span><span class="mval"><b>${t.value}</b> ${esc(t.unit || c.unit)}</span></div>
        ${barFn(t)}
        <span class="note"><b>${esc(label(t))}</b>${t.prev ? ` · <span>${esc(trendText(t))}</span>` : ""}</span>
        ${short ? `<p class="note">${esc(c.about)}</p>` : `<div class="sx">
          <div><b>What it means</b><p>${esc(c.about)}</p>${srcLine(R.testRefs(t.key))}</div>
          <div><b>Why it happens</b><p>${esc(info.why || "")}</p></div>
          <div><b>What it can lead to</b><p>${esc(info.risk || "")}</p></div>
          <div><b>What helps</b><p>${esc(info.act || "")}</p></div></div>`}
      </div>`;
    };
    return `
      <div class="shead"><div><span class="eyebrow">Report summary</span><h2 id="sheetTitle">${esc(fmtDate(report.date))}${report.lab ? " · " + esc(report.lab) : ""}</h2>${window.HealthUI && HealthUI.who ? HealthUI.who(report) : ""}</div><button class="btn" type="button" data-x="close">Done</button></div>
      ${report.sample ? `<p class="testmode">This summary is built from sample results.</p>` : ""}
      <div class="hsum" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="stat"><b style="color:var(--bad)">${bad.length}</b><span>need attention</span>${tileSub("bad", above, below)}</div>
        <div class="stat"><b style="color:var(--done)">${back.length}</b><span>back in range</span></div>
        <div class="stat"><b>${normal.length}</b><span>normal</span>${tileSub("ok", normal.filter(near).length)}</div>
      </div>
      ${none.length ? `<p class="note sumsplit">${esc(T(none.length === 1 ? "Also 1 result with no range on your report." : "Also {n} results with no range on your report.").replace("{n}", none.length))} <span class="nrnames">${none.map(t => `<span>${esc((R.CATALOG[t.key] || {}).name || t.name || t.key)}</span>`).join(", ")}</span></p>` : ""}
      ${bad.length ? `<div class="card"><span class="eyebrow">If you read only one thing</span><h3 style="margin:4px 0 8px">What to fix, in order</h3>
        <ol class="prio">${bad.slice(0, 5).map(t => `<li><b>${esc(R.CATALOG[t.key].name)} is ${t.status} (${t.value}, healthy ${esc(rangeText(t))}).</b> ${esc(infoFor(t).act || "")}</li>`).join("")}</ol></div>`
        : (bad.length + close.length + ok.length) ? `<div class="cheer">Everything the app tracks in this report is in range.</div>` : ""}
      ${bigPicture(bad)}
      ${plan.notes.map(n => `<div class="notice"><span><b>${esc(R.CATALOG[n.key].name)}:</b> ${esc(n.text)}</span></div>`).join("")}
      ${bad.length ? `<div class="sect"><span class="eyebrow">Out of range</span>${bad.map(t => card(t, false)).join("")}</div>` : ""}
      ${close.length ? `<div class="sect"><span class="eyebrow">In range but close to the limit</span>${close.map(t => card(t, true)).join("")}</div>` : ""}
      ${eat.length || avoid.length ? `<div class="cols2">
        ${eat.length ? `<div class="card"><h3 style="color:var(--done);margin-bottom:6px">Eat more</h3><ul class="clean">${eat.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        ${avoid.length ? `<div class="card"><h3 style="color:var(--bad);margin-bottom:6px">Cut down</h3><ul class="clean">${avoid.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}</div>` : ""}
      ${habits.length ? `<div class="card"><h3 style="margin-bottom:6px">Daily habits that help</h3><table><thead><tr><th>Habit</th><th>Target</th></tr></thead><tbody>${habits.map(h => `<tr><td style="color:var(--ink)">${esc(h.habit)}</td><td>${esc(h.target)}</td></tr>`).join("")}</tbody></table>
        <p class="note" style="margin-top:8px">Your Today list already builds these up gradually.</p></div>` : ""}
      ${retestHTML(R.retest(all.filter(r => r.date <= report.date), report.date), report.date)}
      ${questionsHTML(qs, true)}
      ${ok.length ? `<div class="card"><h3 style="margin-bottom:8px">Comfortably normal</h3><div class="chips">${ok.map(t => `<span>${esc(window.I18N ? I18N.t(R.CATALOG[t.key].name) : R.CATALOG[t.key].name)} ${t.value}</span>`).join("")}</div></div>` : ""}
      ${window.ResetUrine && (R.stdReport(report).urine || []).length ? ResetUrine.cardHTML(R.stdReport(report).urine, { card: true }) : ""}
      ${(R.stdReport(report).other || []).length ? `<div class="card"><h3 style="margin-bottom:4px">Also on this report</h3><p class="note" style="margin-bottom:8px">The app doesn't explain these tests yet. They are judged only by the range printed on the report. Ask your doctor what they mean for you.</p><div class="chips">${R.stdReport(report).other.map(o => { const st = R.labStatus(o); return `<span${st === "low" ? ' style="color:var(--sky)"' : st === "high" ? ' class="c-bad"' : ""}><span translate="no">${esc(o.name)} ${esc(o.value)}${o.unit ? " " + esc(o.unit) : ""}</span>${st === "low" || st === "high" ? ` (<span>${st}</span>)` : ""}</span>`; }).join("")}</div></div>` : ""}
      ${none.length ? `<div class="card"><h3 style="margin-bottom:4px">No healthy range on the report</h3><p class="note" style="margin-bottom:8px">The app has no checked range of its own for these, so only the lab's range can say if they are in range. Ask your doctor.</p><div class="chips">${none.map(t => `<span>${esc(window.I18N ? I18N.t(R.CATALOG[t.key].name) : R.CATALOG[t.key].name)} ${t.value}</span>`).join("")}</div></div>` : ""}
      <p class="note">Medicines and doses are your doctor's decision. This summary explains your numbers in plain language and doesn't diagnose anything.</p>
      <div class="sfoot"><button class="btn primary" type="button" data-x="close">Done</button></div>`;
  }

  // "When to test again" block, used by the Health tab and the summary.
  function retestHTML(rt, today, id) {
    if (!rt) return "";
    const nm = k => R.CATALOG[k].name;
    const row = i => `<div class="ntrow"><div class="top"><span>${esc(nm(i.key))}</span><span>${i.due < today ? "overdue since " : "around "}${esc(fmtDate(i.due))}</span></div>
      <span>${esc(i.text)}</span><a href="${esc(i.src.url)}" target="_blank" rel="noopener">Source: ${esc(i.src.name)}</a>${R.usTag(i.src)}</div>`;
    const head = rt.routine ? `<div class="big">Around ${esc(fmtDate(rt.due))}</div><p class="note">Everything the app tracks is in range or has stayed normal on repeat tests. A yearly check-up is common practice.</p>`
      : rt.due ? `<div class="big">${rt.overdue ? "Overdue since " : "Around "}${esc(fmtDate(rt.due))}</div><p class="note">${rt.together.length > 1 ? "Repeat these together in one blood draw." : "The next test due."}</p>` : "";
    return `<div class="card nexttest"${id ? ` id="${id}"` : ""}><span class="eyebrow">When to test again</span>${head}
      ${rt.together.length ? `<div>${rt.together.map(row).join("")}</div>` : ""}
      ${rt.later.length ? `<span class="eyebrow">Later</span><div>${rt.later.map(row).join("")}</div>` : ""}
      ${rt.doctor.map(d => `<div class="ntrow"><div class="top"><span>${esc(nm(d.key))}</span><span>doctor's schedule</span></div><span>${esc(d.text)}</span><a href="${esc(d.src.url)}" target="_blank" rel="noopener">Source: ${esc(d.src.name)}</a>${R.usTag(d.src)}</div>`).join("")}
      <p class="note">Or as your doctor advises: their instructions come first. Intervals were checked against the linked sources in November 2026.</p></div>`;
  }

  // ---------- pieces for the Health tab (live summary of the latest results) ----------
  function sortBad(list) { return [...list].sort((a, b) => severity(b) - severity(a)); }
  function prioHTML(bad, showAll) {
    if (!bad.length) return `<div class="cheer">Everything the app tracks is in range. Keep going.</div>`;
    const list = showAll ? bad : bad.slice(0, 3);
    return `<div class="card"><span class="eyebrow">If you read only one thing</span><h3 style="margin:4px 0 8px">What to fix, in order</h3>
      <ol class="prio">${list.map(t => `<li><b>${esc(R.CATALOG[t.key].name)} is ${t.status} (${t.value}, healthy ${esc(rangeText(t))}).</b> ${esc(infoFor(t).act || "")}</li>`).join("")}</ol>
      ${bad.length > 3 ? `<button class="linkbtn" type="button" data-x="prio">${showAll ? "Show top 3" : `Show all ${bad.length}`}</button>` : ""}</div>`;
  }
  // "Questions for your doctor": one list used by Results → Overview, each report's Summary, the body map and its tour.
  // ts: results with status (and phase when known: no phase counts as active); have: test keys already in the reports,
  // so a test you already have isn't suggested again. Never medicines or doses.
  const HAVE = { "HbA1c": "hba1c", "Haemoglobin": "hb", "Ferritin": "ferritin" };
  function questions(ts, have) {
    const qs = [], got = new Set(have || []);
    // head to toe, the body map's order, so the list reads the same everywhere
    const SYS = (window.BodyMap && BodyMap.SYS) || [], at = k => { const i = SYS.findIndex(s => s.keys.includes(k)); return i < 0 ? 99 : i; };
    ts = [...ts].sort((a, b) => at(a.key) - at(b.key) || (SYS[at(a.key)] ? SYS[at(a.key)].keys.indexOf(a.key) - SYS[at(b.key)].keys.indexOf(b.key) : 0));
    for (const t of ts) {
      const c = R.CATALOG[t.key]; if (!c) continue;
      const v = `${t.value} ${t.unit || c.unit}`;
      if ((t.status === "low" || t.status === "high") && (t.phase == null || t.phase === "active")) {
        qs.push(`My ${c.name} result was ${v}. What could be causing it and when should I test again?`);
        // further tests: skip repeats (asked above) and tests already in the reports
        const more = (infoFor(t).tests || []).filter(x => !/^Repeat /.test(x) && !(HAVE[x] && got.has(HAVE[x])));
        if (more.length) qs.push(`Do I need these tests too: ${more.join(", ")}?`);
      } else if (t.phase === "maintain") qs.push(`My ${c.name} is back in range. When should I test it again?`);
    }
    return uniq(qs);
  }
  // folded card with the questions and a Share button (Results → Overview and report Summary)
  function questionsHTML(qs, open) {
    if (!qs.length) return "";
    return `<details class="card fold qcard"${open ? " open" : ""}><summary><b>Questions for your doctor</b><span class="note">${qs.length} item${qs.length > 1 ? "s" : ""}</span></summary>
      <ol class="bmqs">${qs.map(q => `<li>${esc(q)}</li>`).join("")}</ol>
      <p class="note">Take these to your next appointment. One test can't confirm or rule out a condition, and only your doctor can advise on medicines.</p>
      <div class="row"><button type="button" class="btn" data-qs-share>Share list</button></div></details>`;
  }
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-qs-share]"); if (!b) return;
    const box = b.closest(".qcard"), items = [...box.querySelectorAll(".bmqs li")].map((li, i) => `${i + 1}. ${li.innerText}`);
    const text = `${box.querySelector("summary b").innerText}\n\n${items.join("\n")}`;
    try {
      if (navigator.share) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); window.resetApp.toast("List copied");
    } catch (err) { if (err && err.name !== "AbortError") window.resetApp.toast("Couldn't share. Try again."); }
  });
  function eatAvoidHTML(bad) {
    const eat = uniq(bad.flatMap(t => infoFor(t).eat || [])).slice(0, 10);
    const avoid = uniq(bad.flatMap(t => infoFor(t).avoid || [])).slice(0, 8);
    const sec = (title, cls, items, open) => items.length ? `<details class="card fold"${open ? " open" : ""}><summary><b class="${cls}">${title}</b><span class="note">${items.length} item${items.length > 1 ? "s" : ""}</span></summary><ul class="clean">${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : "";
    return sec("Eat more", "c-good", eat) + sec("Cut down", "c-bad", avoid);
  }
  function srcLine(rs) {
    if (!rs.length) return "";
    return `<p class="srcs">${rs.length > 1 ? "Sources:" : "Source:"} ${R.byOrigin(rs).map(r => `<a href="${esc(r.url)}" target="_blank" rel="noopener" translate="no">${esc(r.name)}</a>${R.usTag(r)}`).join(", ")}</p>`;
  }
  // 3.37: what to eat, in the result panel and in Ask. Sources only where the page backs the food list.
  // 3.46: ICMR–NIN 2024 first wherever it backs the list (iron foods and vitamin C, alcohol and fatty liver,
  // saturated and trans fats and charred meat with inflammation, folate, potassium and magnesium foods),
  // the MSD Manual for gout, ICMR's kidney workflow for painkillers (NSAIDs) and unproven supplements.
  const FOOD_REF = { vitd: ["mpvitd"], b12: ["mpb12"], calcium: ["mpcalcium"], iron: ["nin", "mpiron"], hb: ["nin", "mpiron"], ferritin: ["nin", "mpiron"],
    chol: ["mpchol"], ldl: ["mpchol"], hdl: ["mphdl"], tg: ["mptg"], hba1c: ["nin"], glucose: ["nin"],
    alt: ["nin", "mpalt"], ast: ["nin"], ggt: ["nin"], crp: ["nin"], phosphorus: ["mpphos"], creatinine: ["icmrckd"], egfr: ["icmrckd"],
    uric: ["msdgout"], folate: ["nin"], potassium: ["nin"], mg: ["nin"] };
  const FOOD_NOTE = {
    vitd: "Very few foods have much vitamin D, so food alone is rarely enough. Sun and the course your doctor prescribes matter most.",
    b12: "Plant foods have no B12 unless it is added (fortified).",
    phosphorus: "Phosphorus is in many foods, so a diet too low in it is rare.",
    potassium: "Ask your doctor before you take a potassium supplement." };
  // 3.46: haemoglobin, creatinine and blood sugar are judged on both sides. The other side (a high haemoglobin,
  // a low creatinine or sugar) has its own text, from the MedlinePlus page that gives its causes, and no food list.
  const OTHER = {
    hb: { why: "A high haemoglobin is most often caused by low oxygen in the blood over a long time. Common reasons include smoking, lung or heart disease and dehydration.", risk: "It has several possible causes, and some need a doctor's review.", act: "Ask your doctor what this result means for you. If you smoke, tell your doctor.", src: "mphb" },
    creatinine: { why: "Creatinine depends on muscle mass, so a low result is often linked to less muscle. Poor nutrition can also lower it. Women often have lower values than men.", risk: "A low result does not point to a kidney problem.", act: "Ask your doctor what this result means for you.", src: "mpcreat" },
    glucose: { why: "Low blood sugar (hypoglycaemia). It can follow too little food, heavy exercise, diabetes medicines or insulin, and some liver, kidney or hormone problems.", risk: "Signs of low sugar: shaking, sweating, sudden hunger or confusion.", act: "If you take medicines for diabetes, talk to your doctor soon. Ask your doctor what this result means for you.", src: "mpsugar" }
  };
  OTHER.rbs = OTHER.glucose;
  const side = t => t ? (t.phase === "maintain" ? t.wasStatus : t.status) : null;
  const isOther = t => !!(t && R.PDIR[t.key] && (side(t) === "low" || side(t) === "high") && side(t) !== R.PDIR[t.key]);
  const infoFor = t => {
    if (isOther(t)) return { ...OTHER[t.key], eat: [], avoid: [], tests: [] };
    const i = INFO[t.key] || {}, sd = side(t);
    return i.foodSide && (sd === "low" || sd === "high") && sd !== i.foodSide ? { ...i, eat: [], avoid: [] } : i;
  };
  function foodHTML(k, t) {
    if (isOther(t ? { ...t, key: k } : null)) return "";
    const i = INFO[k] || {}, eat = i.eat || [], avoid = i.avoid || [], sd = side(t);
    if (i.foodSide && (sd === "low" || sd === "high") && sd !== i.foodSide) return "";
    if (!eat.length && !avoid.length) return "";
    const list = (title, items) => items.length ? `<div><b>${title}</b><ul class="clean">${items.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
    return `<div class="sx food">${list("What to eat", eat)}${list("Cut down", avoid)}</div>
      ${FOOD_NOTE[k] ? `<p class="note">${esc(FOOD_NOTE[k])}</p>` : ""}${srcLine((FOOD_REF[k] || []).map(id => R.REF[id]).filter(Boolean))}`;
  }
  function detailHTML(t, barFn, trendFn, histFn, reports) {
    const c = R.CATALOG[t.key], info = infoFor(t), maint = t.phase === "maintain";
    const st = maint ? "maint" : t.status;
    const effStatus = maint ? t.wasStatus : t.status, ef = R.effects(t.key, effStatus);
    const habitNames = ef.habits.map(h => window.resetHabitName ? window.resetHabitName(h) : h);
    const planLines = t.status === "ok" && !maint ? [] : [...habitNames.map(h => maint ? `“${h}” continues in a lighter form until one more test confirms it.` : `Your “${h}” habit now shows why it matters for this.`), ...ef.adds.map(a => `Adds a habit: ${a.t}${a.from > 1 ? ` (from day ${a.from})` : ""}.`)];
    const rt = R.retest(reports, null), due = rt && rt.all ? rt.all.find(i => i.key === t.key) : null;
    const bad = t.status === "low" || t.status === "high";
    return `<div class="mcard st-${st}" style="border:0;padding:0;background:none">
      <div class="mtop"><span class="nm" style="font-size:1.15rem">${esc(c.name)}<span class="pill2">${maint ? "back in range" : t.status === "ok" ? "OK" : t.status}</span></span><span class="mval"><b>${t.value}</b> ${esc(t.unit || c.unit)}</span></div>
      ${t.orig ? `<span class="note">${esc(T(`On your report: ${t.orig.value} ${t.orig.unit}`))}</span>` : ""}
      ${barFn(t)}${trendFn(t)}
      ${bad ? `<span class="note"><b>${esc(label(t))}</b></span>` : ""}</div>
      <div class="sx">
        <div><b>What it means</b><p>${esc(c.about)}</p>${srcLine(R.testRefs(t.key))}</div>
        ${bad || maint ? `<div><b>Why it happens</b><p>${esc(info.why || "")}</p></div><div><b>What it can lead to</b><p>${esc(info.risk || "")}</p></div><div><b>What helps</b><p>${esc(info.act || "")}</p>${info.src ? srcLine([R.REF[info.src]]) : ""}</div>` : ""}
      </div>
      ${(() => { const ni = R.indiaNote(t); return ni ? `<div class="notice col"><span>${esc(ni.text)}</span>${srcLine([ni.src])}</div>` : ""; })()}
      ${bad || maint ? foodHTML(t.key, t) : ""}
      ${ef.note && bad ? `<div class="notice"><span>${esc(ef.note)}</span></div>` : ""}
      ${planLines.length ? `<div><b>What changes in your plan</b><ul class="clean">${planLines.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div>` : ""}
      ${due ? `<p class="note"><b>Test again:</b> ${due.text} Around ${esc(fmtDate(due.due))}.</p>` : ""}
      ${histFn(t.key, reports)}`;
  }

  // 3.52: the small line under a count tile ("4 high · 0 low", "1 near the limit"); nothing when there is nothing to say
  function tileSub(kind, a, b) {
    const t = s => window.I18N ? I18N.t(s) : s;
    if (kind === "bad") return a + b ? `<small class="gsub">${esc(t("{h} high · {l} low").replace("{h}", a).replace("{l}", b))}</small>` : "";
    return a ? `<small class="gsub">${esc(t(a === 1 ? "1 near the limit" : "{n} near the limit").replace("{n}", a))}</small>` : "";
  }
  window.ReportSummary = { tileSub, near, html, build, questions, questionsHTML, retestHTML, bigPicture, prioHTML, eatAvoidHTML, foodHTML, detailHTML, sortBad, label, rangeText, srcLine, info: (k, t) => t ? infoFor({ ...t, key: k }) : INFO[k] || {}, infoFor, isOther };
})();
