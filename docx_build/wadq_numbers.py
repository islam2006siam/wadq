"""wadq_numbers.py - one place that reads the analysis outputs for both documents.

The Arabic Word file (build_docx.py) and the English LaTeX file
(../latex_build/build_tex.py) import this module, so the two documents always
carry the same numbers. Nothing here is typed by hand except figures quoted
from published sources (market report, census, press), each tied to a source key.
"""
import csv, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT, FIG = ROOT / "analysis" / "outputs", ROOT / "analysis" / "figures"


def rcsv(name):
    with open(OUT / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def rjson(name):
    return json.load(open(OUT / name, encoding="utf-8"))


def get(rows, **kw):
    out = [r for r in rows if all(str(r[k]) == str(v) for k, v in kw.items())]
    assert len(out) == 1, (kw, len(out))
    return out[0]


def f0(x): return f"{float(x):,.0f}"
def f1(x): return f"{float(x):,.1f}"
def f2(x): return f"{float(x):,.2f}"
def pct(x, d=0): return f"{100 * float(x):.{d}f}%"
def mil(x, d=1): return f"{float(x) / 1e6:,.{d}f}"


# ---------------------------------------------------------------- analysis outputs
rc = rcsv("reality_check.csv"); rl = rcsv("return_levels.csv"); par = rcsv("gev_params.csv")
pot = rcsv("pot_check.csv"); trend = rcsv("trend_tests.csv"); pu = rcsv("trigger_p_uncertainty.csv")
freq = rcsv("trigger_frequency.csv"); pricing = rcsv("pricing.csv"); port = rcsv("portfolio_results.csv")
jm = rcsv("jeddah_makkah_joint.csv"); cor = rcsv("copula_correlation.csv"); bsi = rcsv("basis_station_vs_index.csv")
rs = rcsv("replay_summary.csv"); cvs = rcsv("portfolio_cv_sensitivity.csv"); bt = rcsv("engine_backtest.csv")
hwp = rcsv("homogeneity_within_period.csv"); spread = {r["date"]: r for r in rcsv("basis_points_spread.csv")}
burn = rjson("burn_summary.json"); basis = rjson("basis_summary.json"); choice = rjson("index_choice.json")
hom = rjson("homogeneity_summary.json"); price = rjson("price.json"); soc = rjson("society.json"); cov = rjson("coverage.json")
tests_txt = open(OUT / "tests_result.txt", encoding="utf-8").read().strip()
replay_log = open(OUT / "replay_log_JED-2022.txt", encoding="utf-8").read().splitlines()

# second pass: index comparison, rule for index misses, price options, platform, districts
icmp = {r["cand"]: r for r in rcsv("index_compare.csv")}; idec = rjson("index_decision.json"); ipair = {r["cand"]: r for r in rcsv("index_compare_paired.csv")}
miss = rjson("miss_rule.json"); mdes = rcsv("miss_rule_designs.csv"); mdoc = rcsv("miss_rule_documented.csv"); mcity = {r["city"]: r for r in rcsv("miss_rule_by_city.csv")}
mband = {r["near_from"]: r for r in rcsv("miss_rule_band_sensitivity.csv")}
popt = {r["option"]: r for r in rcsv("price_options.csv")}; pfix = {r["city"]: r for r in rcsv("price_fix_thresholds.csv")}
plat = {r["stage"]: r for r in rcsv("platform_breakeven.csv")}; platj = rjson("platform.json")
drel = rcsv("district_relativities.csv"); dadv = rcsv("district_adverse_selection.csv"); dthr = rcsv("district_thresholds.csv"); dj = rjson("district.json")
CANDS = ["P24", "P6", "P3", "P6+24", "ERA5", "CHIRPS"]
for _r in icmp.values(): _r["total_hits"] = int(_r["station_hits"]) + int(_r["doc_hits"])
assert idec["winner"] == "P24"                          # the text says the current index stays

SS, SI, D24 = "POWER-hourly", "24h rolling", "24h (calendar day)"
PW, ERA, STN = "NASA POWER (0.5°)", "ERA5 grid (0.25°)", "Station KAIA (Meteostat)"
M24, DAY = "max 24 h rolling", "calendar-day total"
assert choice["chosen"] == PW and choice["chosen_metric"] == M24
CITIES = ["Jeddah", "Makkah", "Riyadh", "Madinah", "Dammam", "Abha"]
CITY_AR = {"Jeddah": "جدة", "Makkah": "مكة المكرمة", "Riyadh": "الرياض", "Madinah": "المدينة المنورة", "Dammam": "الدمام", "Abha": "أبها"}
EVS = ("JED-2009", "JED-2011", "JED-2022", "JED-2025")
EV_AR = {"JED-2009": "25 نوفمبر 2009", "JED-2011": "26 يناير 2011", "JED-2022": "24 نوفمبر 2022", "JED-2025": "9 ديسمبر 2025"}
EV_EN = {"JED-2009": "25 Nov 2009", "JED-2011": "26 Jan 2011", "JED-2022": "24 Nov 2022", "JED-2025": "9 Dec 2025"}


def RL(src, idx, city, T): return get(rl, source=src, index=idx, city=city, T=T)
def P(port_, sc="base", cop="gauss"): return get(port, portfolio=port_, scenario=sc, copula=cop)


# ---------------------------------------------------------------- derived numbers
PRICE = int(price["price_recommended"]); AP = price["at_recommended_price"]; HB = price["historical_basis_at_recommended_price"]
DB = price["design_basis_at_recommended_price"]; PRICE_OLD = int(price["first_pass_price"])
assert price["price_option"] == "B_index"              # the text describes option B (5-year thresholds, priced at the observed frequency)
PER_MONTH = PRICE / 12
TPL_VEHICLES = 8.25e6                                   # 11.0 million insured vehicles x 75% (estimate from the market report)
FEE = price["platform_fee"]
tests_n = int(re.search(r"(\d+) expectations", tests_txt).group(1)); tests_fail = int(re.search(r"(\d+) failed", tests_txt).group(1))
y29 = P("y2029"); yt, yh = P("y2029", cop="t"), P("y2029", cop="hist")
p_design = get(pricing, basis="Design p = 20%", scenario="base")
p_burn = [r for r in pricing if r["basis"].startswith("Historical burn") and r["scenario"] == "base"][0]
ev_rp = {e: get(rc, event_id=e, source=PW, metric=M24)["rp_own_record"] for e in EVS}
ev_mm = {e: get(rc, event_id=e, source=PW, metric=M24)["value_mm"] for e in EVS}
v11 = get(rc, event_id="JED-2011", source=PW, metric=M24); s11 = get(rc, event_id="JED-2011", source=STN, metric=DAY)
rps = sorted(float(ev_rp[e]) for e in EVS if float(ev_rp[e]) >= 5)


def share_range(src, met):
    return sorted(float(r["share_of_cited"]) for r in rc if r["source"] == src and r["metric"] == met and r["share_of_cited"] not in ("", "NA"))


she, shp, shs = share_range(ERA, DAY), share_range(PW, M24), share_range(STN, DAY)
rl5 = {c: float(RL(SS, SI, c, 5)["est"]) for c in CITIES}
shape = {c: float(get(par, source=SS, index=SI, city=c)["shape"]) for c in CITIES}
potd = {c: abs(float(get(pot, set="SETTLE", city=c)["rl5_pot"]) / float(get(pot, set="SETTLE", city=c)["rl5_gev"]) - 1) for c in CITIES}
pot_ok = [c for c in CITIES if potd[c] <= 0.05]; pot_far = [c for c in CITIES if potd[c] > 0.05]
trs = {c: get(trend, source=SS, index=SI, city=c) for c in CITIES}
sig = [c for c in CITIES if float(trs[c]["p_value"]) < 0.05]
tjl, tml = get(trend, source="POWER", index=D24, city="Jeddah"), get(trend, source="POWER", index=D24, city="Makkah")
pu_lo = min(float(get(pu, set="SETTLE", city=c)["p_q05"]) for c in CITIES); pu_hi = max(float(get(pu, set="SETTLE", city=c)["p_q95"]) for c in CITIES)
bf = sorted(float(r["burn_freq"]) for r in freq)
fj = get(freq, city="Jeddah"); pj = get(par, source=SS, index=SI, city="Jeddah")
ab = {r["half"]: r for r in hwp if r["city"] == "Abha"}
assert int(ab["2001-2012"]["trigger_years"]) == 0 and int(ab["2013-2025"]["trigger_years"]) == 6
cj = get(cor, city="Jeddah")["Makkah"]; jh, jg = get(jm, source="historical years"), get(jm, source="Gaussian copula")
cv05, cv10, cv15 = get(cvs, cv="0.5"), get(cvs, cv="1"), get(cvs, cv="1.5")
st_tot = basis["station_index_total"]
r22 = get(rs, event_id="JED-2022"); r11 = get(rs, event_id="JED-2011")
assert abs(float(r22["threshold_24h"]) - rl5["Jeddah"]) < 1e-9          # the engine and the threshold table use the same threshold
maxsec = max(float(r["compute_seconds"]) for r in rs)
bt_ev, bt_yr, bt_h = sum(int(r["events"]) for r in bt), sum(int(r["trigger_years"]) for r in bt), sum(int(r["hours"]) for r in bt)
pk = {r["event_id"]: float(r["max_roll24"]) / float(r["threshold_24h"]) for r in rs}
gap_long = [1 - float(RL("POWER", D24, x, 5)["est"]) / rl5[x] for x in ("Jeddah", "Makkah", "Madinah")]
MARKET = {"tam": TPL_VEHICLES * PRICE, "y2029": 250000 * PRICE, "y2030": 500000 * PRICE, "maturity": 825000 * PRICE}
PORT_KEYS = ["prototype", "sandbox", "y2029", "y2030", "maturity"]
PRICE_BASES = ["Design p = 20%", p_burn["basis"], "Burn 95% interval, lower", "Burn 95% interval, upper",
               "Every trigger event pays (events per year)", "Caution: long-record thresholds, years 2001-2025 only"]


def price_row(b):
    rb = get(pricing, basis=b, scenario="base"); rlo = get(pricing, basis=b, scenario="low"); rhi = get(pricing, basis=b, scenario="high")
    return [pct(rb["p"], 1), f1(rb["pure"]), pct(rlo["lr_at_price"]), pct(rb["lr_at_price"]), pct(rhi["lr_at_price"])]


def replay_rows():
    """Rows (time, text) of the 24 Nov 2022 replay log, alerts to the 2nd and 3rd demo policy left out."""
    rows = []
    for line in replay_log[2:]:
        m = re.match(r"\[(.+?)\] (.*)", line)
        if not m: continue
        when, what = m.group(1), m.group(2)
        if what.startswith("تنبيه إلى DEMO-002") or what.startswith("تنبيه إلى DEMO-003"): continue
        rows.append((when.replace("2022-", ""), what))
    return rows


# ---------------------------------------------------------------- sources (key, Arabic name, English name, URL)
SRC = [
    ("ia_report", "هيئة التأمين، تقرير سوق التأمين السعودي 2025 (يوليو 2026)", "Insurance Authority, The Saudi Insurance Market Report 2025 (July 2026)", "https://www.ia.gov.sa/SectorReports/The%20Saudi%20Insurance%20Market%20Report%202025.pdf"),
    ("ia_strategy", "هيئة التأمين، الاستراتيجية الوطنية لقطاع التأمين", "Insurance Authority, National Insurance Sector Strategy", "https://www.ia.gov.sa/en/about-ia/national-insurance-sector-strategy"),
    ("ia_approval", "هيئة التأمين، إقرار الاستراتيجية الوطنية لقطاع التأمين (20 يناير 2026)", "Insurance Authority, approval of the National Insurance Sector Strategy (20 January 2026)", "https://www.ia.gov.sa/en/media-center/news/92"),
    ("ia_sandbox", "هيئة التأمين، إطار البيئة التنظيمية التجريبية (مختبر التأمين)", "Insurance Authority, Insurance Regulatory Sandbox Framework (Insurance Lab)", "https://www.ia.gov.sa/Regulations/Insurance%20Regulatory%20Sandbox%20Framework%20%28Insurance%20Lab%29.pdf"),
    ("ia_lab", "هيئة التأمين، إطلاق مختبر الابتكار والتسجيل في البيئة التجريبية (10 أغسطس 2026)", "Insurance Authority, Innovation Lab launch and sandbox registration (10 August 2026)", "https://www.ia.gov.sa/en/media-center/news/119"),
    ("okaz_tpl", "عكاظ، وثيقة ضد الغير لا تغطي أضرار الأمطار", "Okaz, third-party policies do not cover rain damage (in Arabic)", "https://www.okaz.com.sa/local/na/1591810"),
    ("madina_natcat", "المدينة، إلزام التأمين الشامل بتغطية الكوارث الطبيعية منذ يناير 2018", "Al-Madina, natural-catastrophe cover compulsory in comprehensive motor policies from January 2018 (in Arabic)", "https://www.al-madina.com/ampArticle/549982"),
    ("sg_rain", "Saudi Gazette، جدة تسجل ثاني أعلى هطول منذ 2022 (11 ديسمبر 2025)", "Saudi Gazette, Jeddah records second-highest rainfall since 2022 (11 December 2025)", "https://cdn.saudigazette.com.sa/article/657327/SAUDI-ARABIA/Jeddah-records-second-highest-rainfall-since-2022"),
    ("wiki_2009", "ويكيبيديا، سيول جدة 2009، استناداً إلى وكالة الأنباء الفرنسية وSaudi Gazette (26 نوفمبر 2009)", "Wikipedia, 2009 Jeddah floods, citing AFP and Saudi Gazette (26 November 2009)", "https://en.wikipedia.org/wiki/2009_Jeddah_floods"),
    ("an_2011", "Arab News، الملك يأمر بإجراءات عاجلة لتخفيف آثار السيول (26 يناير 2011)", "Arab News, King orders urgent action to mitigate floods (26 January 2011)", "https://www.arabnews.com/node/366466"),
    ("mee", "Middle East Eye، سيول جدة: السكان يحصون خسائرهم (26 نوفمبر 2022)", "Middle East Eye, Jeddah floods: residents count losses (26 November 2022)", "https://www.middleeasteye.net/news/saudi-arabia-jeddah-floods-scrap-yards-residents-count-losses"),
    ("aleqt_2009", "الاقتصادية، صرف 20 مليون ريال لـ6697 أسرة متضررة حتى الآن (10 ديسمبر 2009)", "Al-Eqtisadiah, SAR 20 million paid to 6,697 affected families so far (10 December 2009, in Arabic)", "https://www.aleqt.com/2009/12/10/article_314149.html"),
    ("sg_cd", "Saudi Gazette، الدفاع المدني يطلق موقعاً لطلبات تعويض سيول جدة (28 نوفمبر 2022)", "Saudi Gazette, Civil Defense launches website for Jeddah flood compensation requests (28 November 2022)", "https://saudigazette.com.sa/article/627419/SAUDI-ARABIA/Civil-Defense-launches-website-to-receive-Jeddah-flood-compensation-requests"),
    ("gre", "Global Reinsurance، تحديث سيول الخليج من «غاي كاربنتر»", "Global Reinsurance, Gulf floods update from Guy Carpenter", "https://www.globalreinsurance.com/home/gulf-floods-update-from-guy-carpenter-cat-resource-center/1451757.article"),
    ("agbi", "AGBI، شركات التأمين الإماراتية بعد السيول (أبريل 2024)", "AGBI, UAE insurers face severe impact after flooding (April 2024)", "https://www.agbi.com/analysis/finance/2024/04/uae-insurers-face-severe-impact-after-flooding/"),
    ("aleqt", "الاقتصادية، خسائر تأمين المركبات مستمرة.. من الأكثر حساسية بين الشركات؟ (10 سبتمبر 2026)", "Al-Eqtisadiah, Motor insurance losses continue: which insurers are most exposed? (10 September 2026, in Arabic)", "https://www.aleqt.com/تقارير-وتحليلات/خسائر-تأمين-المركبات-مستمرة-من-الأكثر-حساسية-بين-الشركات-14067"),
    ("muraba", "المربع نت، توثيق حادثة أضرار الأمطار", "Al-Muraba, how rain-damage claims are documented (in Arabic)", "https://www.almuraba.net/?p=243937"),
    ("dla", "DLA Piper، أنظمة حماية البيانات: المملكة العربية السعودية", "DLA Piper, Data protection laws of the world: Saudi Arabia", "https://www.dlapiperdataprotection.com/index.html?c=SA&t=law"),
    ("floodflash", "InsuranceNewsNet، FloodFlash تبدأ عملها في الولايات المتحدة", "InsuranceNewsNet, FloodFlash launches in the U.S.", "https://insurancenewsnet.com/oarticle/groundbreaking-insurtech-company-floodflash-officially-launches-in-u-s"),
    ("artemis", "Artemis، FloodFlash تصرف مطالبة بارامترية في أقل من عشر ساعات", "Artemis, FloodFlash pays parametric claim in under ten hours", "https://www.artemis.bm/news/floodflash-pays-parametric-insurance-claim-in-under-ten-hours/"),
    ("raincoat", "News is my Business، Raincoat تجمع 6.5 مليون دولار", "News is my Business, Raincoat raises $6.5M", "https://newsismybusiness.com/raincoat-raises-6-5m-to-invest-in-post-climate-disaster-financial-resiliency"),
    ("bajaj", "Outlook Money، تأمين ClimateSafe البارامتري من باجاج أليانز", "Outlook Money, Bajaj Allianz ClimateSafe parametric insurance", "https://www.outlookmoney.com/personal-finance/bajaj-allianz-unveils-climatesafe-parametric-insurance-key-details-to-know"),
    ("insurer", "The Insurer، ميونخ ري تدعم تأميناً بارامترياً للكوارث في الإمارات (2025)", "The Insurer, Munich Re backs parametric catastrophe insurance in the UAE (2025)", "https://www.theinsurer.com/parametric-insurer/news/munich-re-backs-parametric-catastrophe-insurance-in-united-arab-emirates-2025-05-23"),
    ("blink", "Intelligent Insurer، منتج بارامتري متوافق مع الشريعة من Blink Parametric", "Intelligent Insurer, Blink Parametric Sharia-compliant insurance", "https://www.intelligentinsurer.com/news/insurtech-blink-parametric-to-launch-sharia-compliant-insurance-in-new-market-31038"),
    ("sanad", "الخفجي نيوز، سند بلس", "Al-Khafji News, Sanad Plus (in Arabic)", "https://www.alkhafji.news/?p=440148"),
    ("tawuniya", "التعاونية، تأمين التنقل والتعاونية درايف", "Tawuniya, mobility insurance and Tawuniya Drive", "https://tawuniya.com/inv/our_business_lines/mobility_insurance.html"),
    ("najm", "FinTech Global، برنامج نجم لقياس سلوك القيادة (2024)", "FinTech Global, Najm telematics scheme (2024)", "https://fintech.global/2024/07/10/najm-launches-advancedd-telematics-scheme-to-imrpove-road-safety-in-saudi-arabia/"),
    ("census", "تعداد السعودية 2022 بحسب المدن، الهيئة العامة للإحصاء، كما جمعه موقع citypopulation.de", "Saudi Census 2022 by city, General Authority for Statistics, as compiled by citypopulation.de", "https://www.citypopulation.de/en/saudiarabia/cities/"),
    ("om_docs", "Open-Meteo، وثائق واجهة بيانات الطقس التاريخية", "Open-Meteo, Historical Weather API documentation", "https://open-meteo.com/en/docs/historical-weather-api"),
    ("om_terms", "Open-Meteo، شروط الاستخدام", "Open-Meteo, Terms of use", "https://open-meteo.com/en/terms"),
    ("power", "NASA POWER، دليل الواجهة والإسناد", "NASA POWER, API and referencing guide", "https://power.larc.nasa.gov/docs/referencing/"),
    ("meteostat", "Meteostat، البيانات والترخيص (CC BY 4.0)", "Meteostat, bulk data and licence (CC BY 4.0)", "https://dev.meteostat.net/license.html"),
    ("ncar", "NCAR Climate Data Guide، إعادة التحليل MERRA-2 من ناسا", "NCAR Climate Data Guide, NASA's MERRA-2 reanalysis", "https://climatedataguide.ucar.edu/climate-data/nasas-merra2-reanalysis"),
    ("era5", "Hersbach et al. (2020), The ERA5 global reanalysis, QJRMS 146:1999–2049", "Hersbach et al. (2020), The ERA5 global reanalysis, Quarterly Journal of the Royal Meteorological Society 146:1999–2049", "https://doi.org/10.1002/qj.3803"),
    ("merra2", "Gelaro et al. (2017), MERRA-2, Journal of Climate 30:5419–5454", "Gelaro et al. (2017), The Modern-Era Retrospective Analysis for Research and Applications, Version 2 (MERRA-2), Journal of Climate 30:5419–5454", "https://doi.org/10.1175/JCLI-D-16-0758.1"),
    ("extremes", "Gilleland & Katz (2016), extRemes 2.0, Journal of Statistical Software 72(8)", "Gilleland & Katz (2016), extRemes 2.0: An Extreme Value Analysis Package in R, Journal of Statistical Software 72(8)", "https://doi.org/10.18637/jss.v072.i08"),
    ("coles", "Coles (2001), An Introduction to Statistical Modeling of Extreme Values, Springer", "Coles (2001), An Introduction to Statistical Modeling of Extreme Values, Springer", "https://doi.org/10.1007/978-1-4471-3675-0"),
    ("park", "Park, Baek, Sohn & Kim (2021), Computer Vision–Based Estimation of Flood Depth in Flooded-Vehicle Images, Journal of Computing in Civil Engineering 35(2)", "Park, Baek, Sohn & Kim (2021), Computer Vision–Based Estimation of Flood Depth in Flooded-Vehicle Images, Journal of Computing in Civil Engineering 35(2)", "https://doi.org/10.1061/(ASCE)CP.1943-5487.0000956"),
    ("c2pa", "C2PA، المعيار المفتوح لتوثيق مصدر المحتوى الرقمي (Content Credentials)", "C2PA, Coalition for Content Provenance and Authenticity: the open standard for Content Credentials", "https://c2pa.org/"),
    ("gsod", "NOAA NCEI، الملخص اليومي العالمي لمحطات الرصد (GSOD)، بيانات في الملك العام", "NOAA National Centers for Environmental Information, Global Surface Summary of the Day (GSOD), public domain", "https://www.ncei.noaa.gov/data/global-summary-of-the-day/doc/readme.txt"),
    ("chirps", "Funk et al. (2015), The climate hazards infrared precipitation with stations (CHIRPS), Scientific Data 2:150066", "Funk et al. (2015), The climate hazards infrared precipitation with stations: a new environmental record for monitoring extremes (CHIRPS), Scientific Data 2:150066", "https://doi.org/10.1038/sdata.2015.66"),
    ("climateserv", "SERVIR، منصة ClimateSERV لبيانات CHIRPS", "SERVIR, ClimateSERV (access to CHIRPS data)", "https://climateserv.servirglobal.net/"),
    ("cop_dem", "وكالة الفضاء الأوروبية، نموذج الارتفاعات الرقمي Copernicus DEM (GLO-90)", "European Space Agency, Copernicus DEM (GLO-90) digital elevation model", "https://doi.org/10.5270/ESA-c5d3d65"),
    ("om_elev", "Open-Meteo، واجهة بيانات الارتفاعات", "Open-Meteo, Elevation API", "https://open-meteo.com/en/docs/elevation-api"),
    ("youssef", "Youssef et al. (2016), Analysis on causes of flash flood in Jeddah city of 2009 and 2011, Geomatics, Natural Hazards and Risk 7(3)", "Youssef, Sefry, Pradhan & Alfadail (2016), Analysis on causes of flash flood in Jeddah city (Kingdom of Saudi Arabia) of 2009 and 2011 using multi-sensor remote sensing data and GIS, Geomatics, Natural Hazards and Risk 7(3):1018–1042", "https://doi.org/10.1080/19475705.2015.1012750"),
    ("aj_2015", "الجزيرة الإنجليزية، مقتل 12 في سيول بالسعودية (18 نوفمبر 2015)", "Al Jazeera, Twelve killed as flash floods hit Saudi Arabia (18 November 2015)", "https://www.aljazeera.com/news/2015/11/18/twelve-killed-as-flash-floods-hit-saudi-arabia"),
    ("aj_2017", "الجزيرة الإنجليزية، السيول تضرب السعودية (22 نوفمبر 2017)", "Al Jazeera, Floods hit Saudi Arabia (22 November 2017)", "https://www.aljazeera.com/news/2017/11/22/floods-hit-saudi-arabia"),
    ("w_mak2022", "The Watchers، سيول مدمّرة في مكة المكرمة (24 ديسمبر 2022)", "The Watchers, Destructive flash floods hit Mecca (24 December 2022)", "https://watchers.news/2022/12/24/destructive-flash-floods-hit-mecca-saudi-arabia/"),
    ("aj_mak2023", "الجزيرة الإنجليزية، رياح وأمطار شديدة في مكة المكرمة (23 أغسطس 2023)", "Al Jazeera, Extreme weather brings winds, fierce rains to Saudi Arabia's Mecca (23 August 2023)", "https://www.aljazeera.com/news/2023/8/23/extreme-weather-brings-winds-fierce-rains-to-saudi-arabias-mecca"),
    ("gt_2025", "Gulf Today، أمطار غزيرة وبَرَد في مكة المكرمة وجدة (6 يناير 2025)", "Gulf Today, Torrential rain and hailstorms hit Makkah and Jeddah (6 January 2025)", "https://gulftoday.ae/news/2025/01/06/video-torrential-rain-and-hailstorms-hit-makkah-and-jeddah"),
    ("smj_2010", "Saudi Medical Journal 32(3)، الأمطار والسيول في السعودية (2011)", "Saudi Medical Journal 32(3), Rains and floods in Saudi Arabia: crying of the sky or of the people? (2011)", "https://smj.org.sa/content/32/3/311"),
    ("aj_2013", "الجزيرة الإنجليزية، عواصف تجتاح الجزيرة العربية (21 نوفمبر 2013)", "Al Jazeera, Storms rage across the Arabian Peninsula (21 November 2013)", "https://www.aljazeera.com/news/2013/11/21/storms-rage-across-the-arabian-peninsula"),
    ("an_mad2005", "Arab News، ثمانية قتلى في سيول المدينة المنورة (24 يناير 2005)", "Arab News, 8 killed in Madinah floods (24 January 2005)", "https://www.arabnews.com/node/261405"),
    ("aj_2019", "الجزيرة الإنجليزية، 12 قتيلاً على الأقل في سيول بالسعودية (30 يناير 2019)", "Al Jazeera, At least 12 people killed as floods wreak havoc in Saudi Arabia (30 January 2019)", "https://www.aljazeera.com/news/2019/1/30/at-least-12-people-killed-as-floods-wreak-havoc-in-saudi-arabia"),
    ("tn_2024", "The National، إغلاق مدارس في السعودية مع توقع أمطار غزيرة وسيول (29 أبريل 2024)", "The National, Schools closed in Saudi Arabia as heavy rain and floods forecast (29 April 2024)", "https://www.thenationalnews.com/news/gulf/2024/04/29/schools-closed-in-saudi-arabia-as-heavy-rain-and-floods-forecast"),
    ("pen_2017", "The Peninsula، السيول تسبب حادث قطار قرب الدمام (18 فبراير 2017)", "The Peninsula, Floods cause train crash near Dammam in Saudi Arabia (18 February 2017)", "https://thepeninsulaqatar.com/article/18/02/2017/Floods-cause-train-crash-near-Dammam-in-Saudi-Arabia"),
    ("gn_2024", "Gulf News، إزالة أكثر من 5 ملايين متر مكعب من مياه الأمطار في المنطقة الشرقية (أبريل 2024)", "Gulf News, Over 5m cubic metres of rainwater cleared in Saudi region (April 2024)", "https://gulfnews.com/world/gulf/saudi/over-5m-cubic-metres-of-rainwater-cleared-in-saudi-region-1.1713529085006"),
    ("aj_2016", "الجزيرة الإنجليزية، أمطار قاتلة في الشرق الأوسط (14 أبريل 2016)", "Al Jazeera, Deadly rains pound the Middle East (14 April 2016)", "https://www.aljazeera.com/news/2016/4/14/deadly-rains-pound-the-middle-east"),
    ("w_2017", "The Watchers، سيول شديدة في السعودية بعد أمطار ثلاثة أشهر في 24 ساعة (16 فبراير 2017)", "The Watchers, Severe floods hit Saudi Arabia after 3 months' worth of rain in 24 hours (16 February 2017)", "https://watchers.news/2017/02/16/saudi-arabia-flood-february-2017/"),
    ("expo", "Arab News، إكسبو 2030: الزيارات والتواريخ", "Arab News, Expo 2030 visits and dates", "https://www.arabnews.pk/node/2266046"),
]
SRC_BY_KEY = {k: (ar, en, url) for k, ar, en, url in SRC}


class Cites:
    """Numbers sources in the order they are first cited."""
    def __init__(self): self.order = []
    def num(self, key):
        assert key in SRC_BY_KEY, key
        if key not in self.order: self.order.append(key)
        return self.order.index(key) + 1
