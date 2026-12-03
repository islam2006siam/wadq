"""build_facts.py - the one fact sheet for the final stage of the hackathon.

Reads the analysis outputs through docx_build/wadq_numbers.py (the same module the
project files use), adds figures quoted from published sources, and writes

    facts.json      every figure with its unit, status and source (for the app, deck and checks)
    FACT_SHEET.md   the same figures to read, with the one agreed way to say each sensitive point

Nothing in the analysis is changed. Run from anywhere:
    python -X utf8 "Final Stage/00_facts/build_facts.py"
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
V2 = HERE.parent.parent
sys.path.insert(0, str(V2 / "docx_build"))
import wadq_numbers as N  # noqa: E402

F = []          # the facts, in reading order


def add(group, fid, en, value, status, source, ar=None):
    """status: published | measured | simulated | estimate | assumption | target | design"""
    assert status in {"published", "measured", "simulated", "estimate", "assumption", "target", "design"}, status
    assert fid not in {f["id"] for f in F}, fid
    F.append({"id": fid, "group": group, "label": en, "value": value, "status": status, "source": source, "say_ar": ar})


def r1(x): return round(float(x), 1)
def r2(x): return round(float(x), 2)
def mil(x, d=1): return round(float(x) / 1e6, d)


# ------------------------------------------------------------------ figures from the analysis
PRICE = N.PRICE
AP, burn, soc, cov = N.AP, N.burn, N.soc, N.cov
p24, miss, dj, platj = N.icmp["P24"], N.miss, N.dj, N.platj
yh, yg = N.yh, N.y29                                   # 250,000 policies: price basis (historical resample) and design basis
fj = N.fj
jed_years = int(fj["trigger_years"])
assert jed_years == 7 and int(fj["years"]) == burn["n_years"]         # the application form says 7 years of 25

# unit economics of one policy at the proposed price
ue = {"claims_net_of_recovery": AP["expected_claims"] - AP["expected_recovery"], "reinsurance_premium": AP["reinsurance_premium"],
      "capital_cost": AP["capital_cost"], "platform_fee": AP["platform_fee_sar"], "insurer_remainder": AP["insurer_remainder"]}
assert abs(sum(ue.values()) - PRICE) < 0.02, sum(ue.values())

# platform break-even: contribution per policy from the analysis, fixed costs as in the submitted file (Table 26)
contrib = platj["contribution_per_policy"]
FIXED = {"sandbox": 1.0e6, "y2029": 2.4e6, "y2030": 4.5e6, "maturity": 5.5e6}        # assumptions stated in the submitted file
POL = {"sandbox": 10_000, "y2029": 250_000, "y2030": 500_000, "maturity": 825_000}
be = {k: FIXED[k] / contrib for k in FIXED}
res = {k: POL[k] * contrib - FIXED[k] for k in FIXED}
assert round(be["y2029"], -3) == 248_000 and round(be["sandbox"], -3) == 103_000 and round(be["y2030"], -3) == 465_000
assert res["y2029"] > 0 and res["sandbox"] < 0
assert abs(float(yh["var200_net_sl"]) - 0.8 * float(yh["premium"])) < 1          # stop-loss attaches at 80% of premium

# ------------------------------------------------------------------ A. the problem
G = "A. Problem"
add(G, "insured_vehicles_2025", "Insured vehicles in 2025", "11.0 million", "published", "Insurance Authority, Saudi Insurance Market Report 2025")
add(G, "tpl_only", "Insured for third-party liability only", "about 75%, about 8.25 million vehicles", "estimate", "11.0 million x 75%, from the same report",
    "نحو 8.25 مليون مركبة مؤمَّنة ضد الغير فقط (تقدير: 11.0 مليون × 75%)")
add(G, "tpl_no_rain", "Third-party cover does not pay for rain or flood damage to the owner's car", "not covered; comprehensive only", "published", "Okaz; Al-Madina (natural catastrophes compulsory in comprehensive since Jan 2018)")
add(G, "jeddah_2022", "Jeddah, 24 Nov 2022", "179 mm in six hours, the highest on record", "published", "Saudi Gazette, 11 Dec 2025")
add(G, "jeddah_2025", "Jeddah, 9 Dec 2025", "135 mm", "published", "Saudi Gazette, 11 Dec 2025")
add(G, "vehicles_2009", "Vehicles counted by Civil Defense within two weeks of the 2009 Jeddah flood", "8,888", "published", "Al-Eqtisadiah, 10 Dec 2009")
add(G, "vehicles_2009_2011", "Vehicles damaged in the Jeddah floods of 2009 and 2011", "more than 17,000", "published", "submitted file, Table 2 (check the source before putting it on a slide)")
add(G, "uae_2024", "Vehicles damaged in the UAE floods of April 2024", "30,000 to 50,000; only comprehensive holders were paid", "published", "Global Reinsurance / AGBI")
add(G, "complaints_2025", "Insurance complaints in 2025", "more than 440,000; 76% about claims; motor 12.4 per 10,000 insured", "published", "Insurance Authority, Market Report 2025")
add(G, "jeddah_threshold_years", "Years since 2001 in which Jeddah's index reached the five-year threshold", f"{jed_years} of {burn['n_years']}", "measured", "analysis/outputs/trigger_frequency.csv",
    f"بلغ مطر جدة عتبة «مرة كل خمس سنوات» في {jed_years} سنوات من {burn['n_years']} منذ 2001")

# ------------------------------------------------------------------ B. the product
G = "B. Product"
add(G, "two_conditions", "Payment needs two conditions together", "rain index reaches the district threshold over a rolling 24 hours, AND two photos of the car within 72 hours", "design", "product rules (wadq_engine.R)")
add(G, "tiers", "Fixed payout by the visible water line", "SAR 1,500 above the door sill; 5,000 above the air intake; 10,000 full submersion or swept away", "design", "product rules; first proposal, to be calibrated on claims")
add(G, "price", "Proposed price", f"SAR {PRICE} a year, about SAR {round(N.PER_MONTH)} a month", "estimate", "analysis/outputs/price.json (technical price 70.7)",
    f"نحو {PRICE} ريالاً في السنة، أي نحو {round(N.PER_MONTH)} ريالات في الشهر (تقدير)")
add(G, "multiple", "Payout as a multiple of the yearly price", "20 to 133 times", "estimate", "1,500/75 and 10,000/75")
add(G, "thresholds_mm", "Five-year threshold by city, mm in 24 hours", {N.CITY_AR[c]: r1(N.rl5[c]) for c in N.CITIES}, "measured", "extreme-value fit on NASA POWER hourly, 2001-2025 (return_levels.csv)")
add(G, "decision_seconds", "Time the engine takes from reading to payment order", f"under one second (slowest replay {r2(N.maxsec)} s)", "measured", "analysis/outputs/replay_summary.csv")
add(G, "payout_time", "Time from damage confirmation to money", "target: under 60 minutes", "target", "project target (Table 8 of the submitted file)",
    "خلال دقائق، وبحد أقصى ساعة من تأكيد الضرر")

# ------------------------------------------------------------------ C. the evidence
G = "C. Evidence"
add(G, "data", "Rain data behind every result", f"{burn['n_years']} years of hourly data (2001-2025), six cities, {r1(cov['study_population'] / 1e6)} million people = {round(100 * cov['study_share'])}% of the population", "measured", "NASA POWER hourly; census 2022")
add(G, "hours_events", "Whole record through the engine", f"{N.bt_h:,} hours, {N.bt_ev} trigger events; at least one city triggered in {burn['years_with_any_trigger']} of {burn['n_years']} years", "measured", "analysis/outputs/engine_backtest.csv")
add(G, "tests", "Automated checks of the engine", f"{N.tests_n} checks, {N.tests_fail} failed (re-run 1 Dec 2026)", "measured", "analysis/tests/test_engine.R")
parity = json.loads((HERE.parent / "02_prototype" / "tests" / "parity_report.json").read_text(encoding="utf-8"))
assert parity["failed"] == 0 and parity["events"] == N.bt_ev and parity["hours"] == N.bt_h
add(G, "browser_engine", "Browser version of the engine against the R engine", f"{parity['checks']} of {parity['checks']} comparisons identical, over the same {N.bt_h:,} hours and {N.bt_ev} events, and {parity['ledger_records_compared']} ledger records hash by hash", "measured", "Final Stage/02_prototype/tests/parity_report.json")
add(G, "jeddah_replay", "Four documented Jeddah floods replayed", f"trigger fired in 3 (2009: {N.ev_mm['JED-2009']} mm, 2022: {N.ev_mm['JED-2022']} mm, 2025: {N.ev_mm['JED-2025']} mm against a threshold of {r1(N.rl5['Jeddah'])} mm); missed 2011 ({N.ev_mm['JED-2011']} mm)", "measured", "analysis/outputs/reality_check.csv")
add(G, "index_compare", "Six candidate indexes against an independent reference", f"current index caught {p24['total_hits']} of 78 events: {p24['station_hits']} of {p24['station_events']} heavy station days and {p24['doc_hits']} of {p24['doc_events']} documented floods; more than any other single candidate", "measured", "analysis/outputs/index_compare.csv",
    f"التقط المؤشر ثلاثة من سيول جدة الأربعة الموثقة، و{p24['doc_hits']} من {p24['doc_events']} سيلاً موثقاً في المدن الست. هو أفضل مؤشر مجاني من ستة اختبرناها، ولا يكفي للتشغيل الفعلي، ولذلك نطلب رادار المركز الوطني للأرصاد ومحطاته.")
add(G, "trigger_frequency", "How often the trigger fired in the record", f"{r1(100 * burn['weighted_burn_freq'])}% of years (95% interval {round(100 * burn['burn_ci95_lower'])}% to {round(100 * burn['burn_ci95_upper'])}%), against 20% by design", "measured", "analysis/outputs/burn_summary.json")
add(G, "district_thresholds", "Thresholds inside Jeddah", f"{r1(dj['thr_min'])} to {r1(dj['thr_max'])} mm across {dj['land_cells']} cells of about 5 km", "estimate", "analysis/outputs/district.json (shows the method works by district; not for live use)")

# ------------------------------------------------------------------ D. price and risk, all on the price basis
G = "D. Price and risk (price basis: observed frequency 25.5%)"
add(G, "pure_premium", "Expected claims per policy", f"SAR {r1(AP['expected_claims'])} = 25.5% x 3% x SAR 4,000", "estimate", "analysis/outputs/price.json")
add(G, "technical_price", "Technical price", f"SAR {r1(AP['technical_price'])}, rounded up to {PRICE}", "estimate", "analysis/outputs/price.json")
add(G, "loss_ratio", "Expected loss ratio at SAR 75", f"{round(100 * AP['expected_loss_ratio'])}%", "estimate", "analysis/outputs/price.json",
    f"معدل الخسارة المتوقع {round(100 * AP['expected_loss_ratio'])}% بسعر {PRICE} ريالاً (تقدير بافتراض تضرر 3% من المركبات عند تحقق المحفّز)")
add(G, "portfolio_250k", "Portfolio of 250,000 policies, one year", f"premium SAR {mil(yh['premium'], 2)} million; expected claims {mil(yh['el'], 2)} million; worst year in 200: {mil(yh['var200'])} million, cut to {mil(yh['var200_net_sl'])} million by stop-loss reinsurance", "simulated", "analysis/outputs/portfolio_results.csv (100,000 simulated years, historical years resampled)",
    f"إعادة تأمين وقف الخسارة تخفض خسارة «1 في 200» من {mil(yh['var200'])} إلى {mil(yh['var200_net_sl'])} مليون ريال لمحفظة 250 ألف وثيقة")
add(G, "unit_economics", "Where each SAR 75 goes", {"claims after reinsurance recovery": r1(ue["claims_net_of_recovery"]), "reinsurance premium": r1(ue["reinsurance_premium"]), "cost of capital": r1(ue["capital_cost"]),
                                                    "Wadq platform fee": r2(ue["platform_fee"]), "insurer's expenses, commission and margin": r1(ue["insurer_remainder"])}, "estimate", "analysis/outputs/price.json")
add(G, "worst_year", "Worst year in the record for 250,000 policies", f"{burn['burn_250k_max_year']}: SAR {mil(burn['burn_250k_max_payout'])} million, {round(100 * burn['burn_250k_max_lr'])}% of premium; {burn['burn_250k_years_lr_gt_100']} years above 100%", "measured", "analysis/outputs/burn_summary.json")
TIER_MIX = [50, 35, 15]                                                           # assumption of the submitted file (Table 30)
assert sum(m * t for m, t in zip(TIER_MIX, [1500, 5000, 10000])) / 100 == 4000        # it is what gives the average payout of SAR 4,000
add(G, "tier_mix", "Split of claims between the three tiers", "50% tier 1, 35% tier 2, 15% tier 3, which gives an average payout of SAR 4,000", "assumption", "submitted file, Table 30")
add(G, "damage_share", "Share of insured vehicles damaged when the trigger fires", "3% (scenarios 1.5% and 6%)", "assumption", "guided by UAE insurers expecting claims on 2-3% of motor policies after April 2024")

# ------------------------------------------------------------------ E. market and business model
G = "E. Market and business model"
add(G, "market_total", "Whole market", f"8.25 million vehicles x SAR {PRICE} = about SAR {round(N.MARKET['tam'] / 1e6)} million a year", "estimate", "price x third-party-only vehicles")
add(G, "targets", "Policy targets", "250,000 by end of 2029 (SAR 18.75 million premium); 500,000 by end of 2030 (37.5 million); 825,000 at maturity (61.9 million)", "target", "project targets")
add(G, "platform_fee", "Wadq's revenue", f"{round(100 * N.FEE)}% of premium = SAR {platj['fee_per_policy']} a policy: SAR {mil(POL['y2029'] * platj['fee_per_policy'], 2)} million in 2029, {mil(POL['y2030'] * platj['fee_per_policy'])} in 2030, {mil(POL['maturity'] * platj['fee_per_policy'])} at maturity", "assumption", "fee rate is an assumption; arithmetic from price.json")
add(G, "break_even", "Platform break-even on the rain add-on alone", f"about {round(be['y2029'], -3):,.0f} policies, about {round(100 * be['y2029'] / N.TPL_VEHICLES)}% of third-party vehicles, reached in 2029; largest yearly deficit about SAR {abs(mil(res['sandbox']))} million, in the sandbox year", "estimate",
    f"contribution SAR {r2(contrib)} a policy (platform.json); fixed costs SAR 1.0 / 2.4 / 4.5 / 5.5 million by stage, as in Table 26 of the submitted file (all cost figures are assumptions)",
    f"تغطي المنصة تكاليفها عند نحو {round(be['y2029'], -3):,.0f} وثيقة، أي نحو {round(100 * be['y2029'] / N.TPL_VEHICLES)}% من مركبات ضد الغير، وهو مستهدف 2029 (تقدير؛ أرقام التكلفة افتراضات)")
add(G, "platform_costs", "Platform costs assumed", f"fixed (team, cloud, data, compliance): SAR {mil(FIXED['sandbox'])} million in the sandbox year, {mil(FIXED['y2029'])} million in 2029, {mil(FIXED['y2030'])} in 2030, {mil(FIXED['maturity'])} at maturity; variable: about SAR {r1(platj['variable_cost_per_policy'])} a policy", "assumption", "Table 26 of the submitted file; analysis/outputs/platform.json for the variable cost")
add(G, "roadmap", "Road to market", "sandbox application March 2027; live test Sept 2027 to Aug 2028 in districts of Jeddah, Makkah and Riyadh, capped at 10,000 policies; graduation Q4 2028; national launch 2029", "target", "Insurance Authority sandbox framework; project plan")
add(G, "scale", "Reach", f"six cities ({round(100 * cov['study_share'])}% of the population) to {cov['cities_100k']} cities of more than 100,000 people ({round(100 * cov['cities_100k_share'])}% of the population, {cov['cities_100k_regions']} of {cov['regions_total']} regions)", "measured", "census 2022 by city")

# ------------------------------------------------------------------ F. impact
G = "F. Impact"
# the arithmetic slide 8 prints under the figure: it must give the same rounded results as the analysis
_veh = soc["policies"] * burn["weighted_burn_freq"] * 0.03 * soc["years"]
assert soc["policies"] == 250_000 and soc["years"] == 25 and r1(100 * burn["weighted_burn_freq"]) == 25.5
assert round(_veh, -2) == round(soc["vehicles_paid_total"], -2) == 47_800 and round(_veh * 4000 / 1e6) == round(soc["payouts_total"] / 1e6) == 191
add(G, "paid_2001_2025", "Had the product existed 2001-2025 for 250,000 policies", f"about SAR {round(soc['payouts_total'] / 1e6)} million paid to about {round(soc['vehicles_paid_total'], -2):,.0f} vehicle owners, about {round(soc['vehicles_paid_per_year'], -2):,.0f} a year; worked out as 250,000 policies x 25.5% (trigger frequency) x 3% (damaged share) x 25 years = about 47,800 vehicles, x SAR 4,000 (average payout) = about SAR 191 million", "estimate", "analysis/outputs/society.json")
add(G, "paid_2009", "Had the 8,888 vehicles of 2009 been covered", f"about SAR {mil(soc['payout_if_all_covered_2009'])} million, within hours", "estimate", "8,888 x average SAR 4,000")
add(G, "kpi", "Service targets", "complaints under 5 per 10,000 policies (motor today: 12.4); report to the Authority within 24 hours of each event", "target", "project targets")
# The slides no longer claim the strategy's two headline targets (owner, 4 Dec 2026): they name the two programmes instead.
# Programme names as on the Authority's page (ia.gov.sa, national-insurance-sector-strategy, read 4 Dec 2026).
add(G, "strategy", "National strategy programmes served", "the motor insurance programme (protection against rain, a risk excluded from the third-party policy), in line with the programme for uninsured risks; two of the strategy's 11 programmes", "published", "Insurance Authority, National Insurance Sector Strategy (its own page, read 4 Dec 2026)",
    "يدعم برنامج تأمين المركبات في الاستراتيجية الوطنية: حماية من المطر، وهو خطر مستثنى من وثيقة ضد الغير، اتساقاً مع برنامج المخاطر غير المؤمَّن عليها.")

# ------------------------------------------------------------------ G. limits, said the same way every time
G = "G. Limits we state ourselves"
add(G, "index_misses", "What the free index misses", f"{p24['doc_misses']} of {p24['doc_events']} documented floods ({round(100 * miss['miss']['doc_miss_rate_before'])}%) and {p24['station_misses']} of {p24['station_events']} heavy station days ({round(100 * miss['miss']['station_miss_rate_before'])}%); in {p24['false_alarms']} of {p24['cand_events_with_station']} of its events the station stayed dry", "measured", "analysis/outputs/index_compare.csv")
add(G, "photo_check", "Photo check in the prototype", "a demonstration; detection of forged photos is simulated", "design", "prototype scope (Table 23 of the submitted file)")
add(G, "sharia", "Sharia review of the two-condition payout", "not done yet; there is a Sharia-compliant parametric precedent; review by the partner insurer's Sharia committee", "target", "submitted file, sections 3 and 16")
# One claim, the two features together (owner, 4 Dec 2026: "say and instead of or"): parametric for individuals AND tied to a third-party policy.
add(G, "novelty", "What is new", "in public sources up to November 2026 we found no product in the Saudi market that is both a retail parametric product and tied, through a rain index, to a third-party motor policy (the two together, not each alone)", "estimate", "desk search of public sources",
    "لم نجد في المصادر العلنية حتى نوفمبر 2026 منتجاً بارامترياً للأفراد في السوق السعودي ويربط مؤشر مطر بوثيقة ضد الغير.")

# ------------------------------------------------------------------ H. kept ready for the judges' questions
G = "H. Reserve for questions"
hits = {k: v["total_hits"] for k, v in N.icmp.items()}
popt = N.popt
lr_lo, lr_hi = N.price_row(N.p_burn["basis"])[2], N.price_row(N.p_burn["basis"])[4]
var_cost = platj["variable_cost_per_policy"]
be_fee = {f: FIXED["y2029"] / (f * PRICE - var_cost) for f in (0.125, 0.10)}
assert hits["P24"] == 29 and hits["P6"] == 22 and hits["P3"] == 20 and hits["ERA5"] == 9 and hits["CHIRPS"] == 6
add(G, "index_candidates", "Reference events caught by each candidate index (of 78)", f"24-hour total (current): {hits['P24']}; 6-hour: {hits['P6']}; 3-hour: {hits['P3']}; ERA5 daily: {hits['ERA5']}; CHIRPS daily: {hits['CHIRPS']}; 6-hour or 24-hour together: {hits['P6+24']}, not distinguishable from chance",
    "measured", "analysis/outputs/index_compare.csv")
add(G, "price_options", "Price under each design", f"index only: SAR {popt['B_index']['price']} ({popt['B_index']['doc_floods_paid_in_full']} of 18 documented floods paid); raised thresholds: {popt['A_index']['price']} ({popt['A_index']['doc_floods_paid_in_full']} of 18, loses Jeddah 2009); with half payment near the threshold: {popt['B_near']['price']}; with the station route: {popt['B_station']['price']} ({popt['B_station']['doc_floods_paid_in_full']} of 18); with both: {popt['B_station_near']['price']}",
    "estimate", "analysis/outputs/price_options.csv")
add(G, "loss_ratio_range", "Loss ratio at SAR 75 if the damaged share is 1.5% or 6% instead of 3%", f"{lr_lo} and {lr_hi}", "estimate", "analysis/outputs/pricing.csv")
add(G, "jeddah_makkah", "Jeddah and Makkah together", f"correlation {r2(N.cj)} between the two cities' yearly maxima; both triggered in {round(100 * float(N.jh['p_both']))}% of the years in the record", "measured", "analysis/outputs/copula_correlation.csv, jeddah_makkah_joint.csv")
add(G, "stop_loss", "Stop-loss reinsurance assumed", "pays yearly claims between 80% and 500% of premium; priced at 1.5 times its expected recovery", "assumption", "submitted file, Table 30; to be priced with a reinsurer")
add(G, "fee_sensitivity", "Break-even if the platform fee is lower than 15%", f"at 12.5%: about {round(be_fee[0.125], -3):,.0f} policies; at 10%: about {round(be_fee[0.10], -3):,.0f}", "estimate", "same cost assumptions as the break-even figure")
add(G, "largest_insurer", "Share of the largest motor insurer in motor premiums", "about 18%", "published", "Al-Eqtisadiah, 10 Sep 2026 (submitted file, section 13)")
add(G, "sandbox_steps", "Sandbox timetable in the Authority's framework", "review within 40 working days; set-up within 40 working days; live demonstration within 20 working days; live test up to one year, extendable", "published", "Insurance Authority, Insurance Regulatory Sandbox Framework")
add(G, "design_basis_old", "The same portfolio on the design probability of 20% (figures in the application form)", f"loss ratio {round(100 * float(yg['lr']))}%; worst year in 200 SAR {mil(yg['var200'])} million", "simulated", "analysis/outputs/portfolio_results.csv")
add(G, "data_fields", "Personal data kept", "four fields: national ID number, plate number, district, bank account; location once, at confirmation, with consent; stored inside the Kingdom", "design", "submitted file, section 11")

# ------------------------------------------------------------------ I. drivers' own words
# Public posts collected by the owner (folder "Drivers Voice"); each one below was opened at its address
# (the first two on 1 Dec 2026, the third on 4 Dec 2026) and matched word for word. They are examples of a
# question drivers ask, not a sample and not a survey.
# The words between « » are the writers' own, with their spelling; " … " marks words left out.
# Retired on 4 Dec 2026 at the owner's request: the Makkah post of 9 Jan 2025 about a written-off car with
# instalments. A fixed amount of at most SAR 10,000 does not make good a total loss, so it is not our example.
G = "I. Drivers' own words (public posts, each checked at its source on 1 or 4 Dec 2026)"
VOICES = [
    {"id": "voice_tpl", "quote": "سيارتي غرقت في المطر … عليها تأمين ضد الغير … اطالب مين بالضرر", "where": "", "account": "اسأل محامي", "date_ar": "9 ديسمبر 2025",
     "views_k": 84.2, "url": "https://x.com/Askmuhami/status/1998407689894772974", "en": "flooded car with third-party cover only; asks whom to claim from"},
    {"id": "voice_committee", "quote": "قدمت على اللجنة وإلى الآن ماحد تواصل معي", "where": "جدة", "account": "اسأل جدة", "date_ar": "12 ديسمبر 2022",
     "views_k": None, "url": "https://x.com/ask__jeddah1/status/1602270433830641666", "en": "applied to the compensation committee two weeks after the flood; no one has been in touch"},
    {"id": "voice_state", "quote": "غرقت سيارتي وتعطلت هل الأمارة او الدفاع المدني ممكن يعوضني … تأميني ضد الغير", "where": "مكة المكرمة", "account": "اسأل مكة", "date_ar": "3 سبتمبر 2024",
     "views_k": None, "url": "https://x.com/Ask_Makkah_/status/1830925471887814712", "en": "car flooded and broke down, cover is third-party only; asks whether the Emirate or Civil Defense can compensate (the post does not name the city; it was sent to a Makkah question account)"},
]
for v in VOICES:
    assert len(v["quote"].split()) <= 14, v["id"]                       # short quotations only
    add(G, v["id"], "A driver's question posted by the account «" + v["account"] + "» on X, " + v["date_ar"] + (f" ({v['views_k']} thousand views)" if v["views_k"] else ""),
        "«" + v["quote"] + "» — " + v["en"], "published", v["url"])
add(G, "voice_limits", "What these posts are", "examples found by a desk search of public posts; not a sample, not a survey; no willingness-to-pay evidence yet", "design", "owner's search, folder Drivers Voice")

# ------------------------------------------------------------------ the same figures as plain numbers, for the app and the deck
NUM = {
    "price": PRICE, "per_month": round(N.PER_MONTH), "tiers": [1500, 5000, 10000], "multiple": [20, 133],
    "confirm_hours": 72, "payout_target_minutes": 60, "decision_seconds_max": r2(N.maxsec),
    "insured_vehicles": 11.0e6, "tpl_share": 0.75, "tpl_vehicles": N.TPL_VEHICLES,
    "thresholds": {c: r1(N.rl5[c]) for c in N.CITIES},
    "years": burn["n_years"], "cities": len(N.CITIES), "population_m": r1(cov["study_population"] / 1e6), "population_share": round(100 * cov["study_share"]),
    "hours": N.bt_h, "events": N.bt_ev, "years_any_trigger": burn["years_with_any_trigger"], "tests": N.tests_n, "tests_failed": N.tests_fail,
    "jeddah_years": jed_years, "jeddah_mm": {e: float(N.ev_mm[e]) for e in N.EVS},
    "index": {"doc_hits": int(p24["doc_hits"]), "doc_events": int(p24["doc_events"]), "station_hits": int(p24["station_hits"]), "station_events": int(p24["station_events"]),
              "total_hits": p24["total_hits"], "total_events": 78, "dry_station": int(p24["false_alarms"]), "events_with_station": int(p24["cand_events_with_station"])},
    "trigger_frequency": r1(100 * burn["weighted_burn_freq"]), "design_frequency": 20,
    "pure_premium": r1(AP["expected_claims"]), "technical_price": r1(AP["technical_price"]), "loss_ratio": round(100 * AP["expected_loss_ratio"]),
    "damage_share": 3, "mean_payout": 4000, "tier_mix": TIER_MIX,
    "portfolio": {"policies": 250000, "premium_m": mil(yh["premium"], 2), "expected_claims_m": mil(yh["el"], 2), "var200_m": mil(yh["var200"]), "var200_net_m": mil(yh["var200_net_sl"])},
    "unit_economics": {k: (r2(v) if k == "platform_fee" else r1(v)) for k, v in ue.items()},
    "worst_year": {"year": burn["burn_250k_max_year"], "payout_m": mil(burn["burn_250k_max_payout"]), "share_of_premium": round(100 * burn["burn_250k_max_lr"]), "years_above_100": burn["burn_250k_years_lr_gt_100"]},
    "market_m": round(N.MARKET["tam"] / 1e6), "fee_share": round(100 * N.FEE), "fee_per_policy": platj["fee_per_policy"],
    "targets": {"y2029": 250000, "y2030": 500000, "maturity": 825000},
    "revenue_m": {"y2029": mil(POL["y2029"] * platj["fee_per_policy"], 2), "y2030": mil(POL["y2030"] * platj["fee_per_policy"]), "maturity": mil(POL["maturity"] * platj["fee_per_policy"])},
    "break_even": {"policies": int(round(be["y2029"], -3)), "share_of_tpl": round(100 * be["y2029"] / N.TPL_VEHICLES), "year": 2029, "max_deficit_m": abs(mil(res["sandbox"]))},
    "sandbox_policies": 10000, "parity_checks": parity["checks"],
    "voices": {v["id"]: {k: v[k] for k in ("quote", "where", "account", "date_ar", "views_k", "url")} for v in VOICES},
    "voice_views_thousand_floor": int(VOICES[0]["views_k"]),            # "more than 84 thousand", for speech
    "variable_cost_per_policy": r1(var_cost), "contribution_per_policy": r2(contrib),
    "fixed_cost_m": {k: mil(v) for k, v in FIXED.items()},
    "paid_total_m": round(soc["payouts_total"] / 1e6), "vehicles_paid": int(round(soc["vehicles_paid_total"], -2)), "vehicles_paid_per_year": int(round(soc["vehicles_paid_per_year"], -2)),
    "vehicles_2009": soc["vehicles_counted_2009"], "paid_2009_m": mil(soc["payout_if_all_covered_2009"]),
    "cities_100k": cov["cities_100k"], "cities_100k_share": round(100 * cov["cities_100k_share"]),
    "complaints_motor": 12.4, "complaints_target": 5,
}
assert NUM["loss_ratio"] == 41 and NUM["break_even"]["policies"] == 248000 and NUM["portfolio"]["var200_m"] == 60.6 and NUM["portfolio"]["var200_net_m"] == 15.0

# ------------------------------------------------------------------ write
(HERE / "facts.json").write_text(json.dumps({"built_from": "v2/analysis/outputs via docx_build/wadq_numbers.py", "numbers": NUM, "facts": F}, ensure_ascii=False, indent=1), encoding="utf-8")

STATUS = {"published": "published", "measured": "measured from data", "simulated": "simulation", "estimate": "estimate", "assumption": "assumption", "target": "target", "design": "product rule"}
L = ["# Wadq — fact sheet for the final stage", "",
     "Every number in the deck, the app, the canvas, the one-page summary and the script must come from this sheet.",
     "It is written by `build_facts.py` from the analysis outputs; do not edit it by hand.", ""]
for g in dict.fromkeys(f["group"] for f in F):
    L += [f"## {g}", "", "| Fact | Value | Kind | Source |", "|---|---|---|---|"]
    for f in [x for x in F if x["group"] == g]:
        v = f["value"] if isinstance(f["value"], str) else "; ".join(f"{k}: {val}" for k, val in f["value"].items())
        L.append(f"| {f['label']} | {v} | {STATUS[f['status']]} | {f['source']} |")
    L.append("")
L += ["## One way to say each sensitive point", "",
      "Use these Arabic sentences as they are, in every file and in the answers to questions.", ""]
for f in F:
    if f["say_ar"]: L += [f"- **{f['label']}:** {f['say_ar']}"]
L += ["", "## Figures retired from the final-stage material", "",
      "| Old figure | Where it was | Use instead |", "|---|---|---|",
      f"| Loss ratio 32% | portfolio table of the submitted file (design probability 20%) | {round(100 * AP['expected_loss_ratio'])}% (price basis) |",
      f"| Worst year in 200: SAR {mil(yg['var200'])} million | application form and portfolio table (design probability 20%) | SAR {mil(yh['var200'])} million; the net figure after stop-loss is SAR {mil(yh['var200_net_sl'])} million on both bases |",
      f"| Break-even in 2030 at about {round(platj['breakeven_policies_at_2030_cost'], -3):,.0f} policies, cumulative deficit SAR {abs(mil(platj['cumulative_result_to_2030']))} million | risk table of the submitted file; `analysis/outputs/platform.json` (older cost assumptions) | 2029 at about {round(be['y2029'], -3):,.0f} policies |",
      "| \"Caught three of four floods\" said alone | earlier summaries | the full sentence above, with 7 of 18 |",
      "| \"First parametric product in the Kingdom\" said flatly | earlier summaries | the sentence above: what we searched and did not find |", "",
      "If a judge quotes an old figure from the application, the answer is: it was computed on the design probability of 20%; the price and everything shown today use the observed frequency of 25.5%, which is the more cautious basis.", ""]
(HERE / "FACT_SHEET.md").write_text("\n".join(L), encoding="utf-8")
print(f"{len(F)} facts written; Jeddah threshold years = {jed_years}; break-even 2029 = {be['y2029']:,.0f}; result 2029 = {res['y2029']:,.0f}")
