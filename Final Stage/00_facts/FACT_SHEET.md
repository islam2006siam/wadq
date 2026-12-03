# Wadq — fact sheet for the final stage

Every number in the deck, the app, the canvas, the one-page summary and the script must come from this sheet.
It is written by `build_facts.py` from the analysis outputs; do not edit it by hand.

## A. Problem

| Fact | Value | Kind | Source |
|---|---|---|---|
| Insured vehicles in 2025 | 11.0 million | published | Insurance Authority, Saudi Insurance Market Report 2025 |
| Insured for third-party liability only | about 75%, about 8.25 million vehicles | estimate | 11.0 million x 75%, from the same report |
| Third-party cover does not pay for rain or flood damage to the owner's car | not covered; comprehensive only | published | Okaz; Al-Madina (natural catastrophes compulsory in comprehensive since Jan 2018) |
| Jeddah, 24 Nov 2022 | 179 mm in six hours, the highest on record | published | Saudi Gazette, 11 Dec 2025 |
| Jeddah, 9 Dec 2025 | 135 mm | published | Saudi Gazette, 11 Dec 2025 |
| Vehicles counted by Civil Defense within two weeks of the 2009 Jeddah flood | 8,888 | published | Al-Eqtisadiah, 10 Dec 2009 |
| Vehicles damaged in the Jeddah floods of 2009 and 2011 | more than 17,000 | published | submitted file, Table 2 (check the source before putting it on a slide) |
| Vehicles damaged in the UAE floods of April 2024 | 30,000 to 50,000; only comprehensive holders were paid | published | Global Reinsurance / AGBI |
| Insurance complaints in 2025 | more than 440,000; 76% about claims; motor 12.4 per 10,000 insured | published | Insurance Authority, Market Report 2025 |
| Years since 2001 in which Jeddah's index reached the five-year threshold | 7 of 25 | measured from data | analysis/outputs/trigger_frequency.csv |

## B. Product

| Fact | Value | Kind | Source |
|---|---|---|---|
| Payment needs two conditions together | rain index reaches the district threshold over a rolling 24 hours, AND two photos of the car within 72 hours | product rule | product rules (wadq_engine.R) |
| Fixed payout by the visible water line | SAR 1,500 above the door sill; 5,000 above the air intake; 10,000 full submersion or swept away | product rule | product rules; first proposal, to be calibrated on claims |
| Proposed price | SAR 75 a year, about SAR 6 a month | estimate | analysis/outputs/price.json (technical price 70.7) |
| Payout as a multiple of the yearly price | 20 to 133 times | estimate | 1,500/75 and 10,000/75 |
| Five-year threshold by city, mm in 24 hours | جدة: 31.0; مكة المكرمة: 28.1; الرياض: 20.4; المدينة المنورة: 23.1; الدمام: 28.7; أبها: 28.6 | measured from data | extreme-value fit on NASA POWER hourly, 2001-2025 (return_levels.csv) |
| Time the engine takes from reading to payment order | under one second (slowest replay 0.13 s) | measured from data | analysis/outputs/replay_summary.csv |
| Time from damage confirmation to money | target: under 60 minutes | target | project target (Table 8 of the submitted file) |

## C. Evidence

| Fact | Value | Kind | Source |
|---|---|---|---|
| Rain data behind every result | 25 years of hourly data (2001-2025), six cities, 16.2 million people = 50% of the population | measured from data | NASA POWER hourly; census 2022 |
| Whole record through the engine | 1,314,864 hours, 46 trigger events; at least one city triggered in 19 of 25 years | measured from data | analysis/outputs/engine_backtest.csv |
| Automated checks of the engine | 24 checks, 0 failed (re-run 1 Dec 2026) | measured from data | analysis/tests/test_engine.R |
| Browser version of the engine against the R engine | 73 of 73 comparisons identical, over the same 1,314,864 hours and 46 events, and 24 ledger records hash by hash | measured from data | Final Stage/02_prototype/tests/parity_report.json |
| Four documented Jeddah floods replayed | trigger fired in 3 (2009: 37.2 mm, 2022: 62.2 mm, 2025: 48.8 mm against a threshold of 31.0 mm); missed 2011 (6.4 mm) | measured from data | analysis/outputs/reality_check.csv |
| Six candidate indexes against an independent reference | current index caught 29 of 78 events: 22 of 60 heavy station days and 7 of 18 documented floods; more than any other single candidate | measured from data | analysis/outputs/index_compare.csv |
| How often the trigger fired in the record | 25.5% of years (95% interval 15% to 37%), against 20% by design | measured from data | analysis/outputs/burn_summary.json |
| Thresholds inside Jeddah | 26.3 to 37.0 mm across 49 cells of about 5 km | estimate | analysis/outputs/district.json (shows the method works by district; not for live use) |

## D. Price and risk (price basis: observed frequency 25.5%)

| Fact | Value | Kind | Source |
|---|---|---|---|
| Expected claims per policy | SAR 30.6 = 25.5% x 3% x SAR 4,000 | estimate | analysis/outputs/price.json |
| Technical price | SAR 70.7, rounded up to 75 | estimate | analysis/outputs/price.json |
| Expected loss ratio at SAR 75 | 41% | estimate | analysis/outputs/price.json |
| Portfolio of 250,000 policies, one year | premium SAR 18.75 million; expected claims 7.67 million; worst year in 200: 60.6 million, cut to 15.0 million by stop-loss reinsurance | simulation | analysis/outputs/portfolio_results.csv (100,000 simulated years, historical years resampled) |
| Where each SAR 75 goes | claims after reinsurance recovery: 21.7; reinsurance premium: 13.4; cost of capital: 3.8; Wadq platform fee: 11.25; insurer's expenses, commission and margin: 24.9 | estimate | analysis/outputs/price.json |
| Worst year in the record for 250,000 policies | 2005: SAR 26.8 million, 143% of premium; 3 years above 100% | measured from data | analysis/outputs/burn_summary.json |
| Split of claims between the three tiers | 50% tier 1, 35% tier 2, 15% tier 3, which gives an average payout of SAR 4,000 | assumption | submitted file, Table 30 |
| Share of insured vehicles damaged when the trigger fires | 3% (scenarios 1.5% and 6%) | assumption | guided by UAE insurers expecting claims on 2-3% of motor policies after April 2024 |

## E. Market and business model

| Fact | Value | Kind | Source |
|---|---|---|---|
| Whole market | 8.25 million vehicles x SAR 75 = about SAR 619 million a year | estimate | price x third-party-only vehicles |
| Policy targets | 250,000 by end of 2029 (SAR 18.75 million premium); 500,000 by end of 2030 (37.5 million); 825,000 at maturity (61.9 million) | target | project targets |
| Wadq's revenue | 15% of premium = SAR 11.25 a policy: SAR 2.81 million in 2029, 5.6 in 2030, 9.3 at maturity | assumption | fee rate is an assumption; arithmetic from price.json |
| Platform break-even on the rain add-on alone | about 248,000 policies, about 3% of third-party vehicles, reached in 2029; largest yearly deficit about SAR 0.9 million, in the sandbox year | estimate | contribution SAR 9.67 a policy (platform.json); fixed costs SAR 1.0 / 2.4 / 4.5 / 5.5 million by stage, as in Table 26 of the submitted file (all cost figures are assumptions) |
| Platform costs assumed | fixed (team, cloud, data, compliance): SAR 1.0 million in the sandbox year, 2.4 million in 2029, 4.5 in 2030, 5.5 at maturity; variable: about SAR 1.6 a policy | assumption | Table 26 of the submitted file; analysis/outputs/platform.json for the variable cost |
| Road to market | sandbox application March 2027; live test Sept 2027 to Aug 2028 in districts of Jeddah, Makkah and Riyadh, capped at 10,000 policies; graduation Q4 2028; national launch 2029 | target | Insurance Authority sandbox framework; project plan |
| Reach | six cities (50% of the population) to 29 cities of more than 100,000 people (74% of the population, 12 of 13 regions) | measured from data | census 2022 by city |

## F. Impact

| Fact | Value | Kind | Source |
|---|---|---|---|
| Had the product existed 2001-2025 for 250,000 policies | about SAR 191 million paid to about 47,800 vehicle owners, about 1,900 a year; worked out as 250,000 policies x 25.5% (trigger frequency) x 3% (damaged share) x 25 years = about 47,800 vehicles, x SAR 4,000 (average payout) = about SAR 191 million | estimate | analysis/outputs/society.json |
| Had the 8,888 vehicles of 2009 been covered | about SAR 35.6 million, within hours | estimate | 8,888 x average SAR 4,000 |
| Service targets | complaints under 5 per 10,000 policies (motor today: 12.4); report to the Authority within 24 hours of each event | target | project targets |
| National strategy programmes served | the motor insurance programme (protection against rain, a risk excluded from the third-party policy), in line with the programme for uninsured risks; two of the strategy's 11 programmes | published | Insurance Authority, National Insurance Sector Strategy (its own page, read 4 Dec 2026) |

## G. Limits we state ourselves

| Fact | Value | Kind | Source |
|---|---|---|---|
| What the free index misses | 11 of 18 documented floods (61%) and 38 of 60 heavy station days (63%); in 13 of 37 of its events the station stayed dry | measured from data | analysis/outputs/index_compare.csv |
| Photo check in the prototype | a demonstration; detection of forged photos is simulated | product rule | prototype scope (Table 23 of the submitted file) |
| Sharia review of the two-condition payout | not done yet; there is a Sharia-compliant parametric precedent; review by the partner insurer's Sharia committee | target | submitted file, sections 3 and 16 |
| What is new | in public sources up to November 2026 we found no product in the Saudi market that is both a retail parametric product and tied, through a rain index, to a third-party motor policy (the two together, not each alone) | estimate | desk search of public sources |

## H. Reserve for questions

| Fact | Value | Kind | Source |
|---|---|---|---|
| Reference events caught by each candidate index (of 78) | 24-hour total (current): 29; 6-hour: 22; 3-hour: 20; ERA5 daily: 9; CHIRPS daily: 6; 6-hour or 24-hour together: 31, not distinguishable from chance | measured from data | analysis/outputs/index_compare.csv |
| Price under each design | index only: SAR 75 (7 of 18 documented floods paid); raised thresholds: 60 (5 of 18, loses Jeddah 2009); with half payment near the threshold: 85; with the station route: 95 (8 of 18); with both: 100 | estimate | analysis/outputs/price_options.csv |
| Loss ratio at SAR 75 if the damaged share is 1.5% or 6% instead of 3% | 20% and 82% | estimate | analysis/outputs/pricing.csv |
| Jeddah and Makkah together | correlation 0.9 between the two cities' yearly maxima; both triggered in 24% of the years in the record | measured from data | analysis/outputs/copula_correlation.csv, jeddah_makkah_joint.csv |
| Stop-loss reinsurance assumed | pays yearly claims between 80% and 500% of premium; priced at 1.5 times its expected recovery | assumption | submitted file, Table 30; to be priced with a reinsurer |
| Break-even if the platform fee is lower than 15% | at 12.5%: about 308,000 policies; at 10%: about 405,000 | estimate | same cost assumptions as the break-even figure |
| Share of the largest motor insurer in motor premiums | about 18% | published | Al-Eqtisadiah, 10 Sep 2026 (submitted file, section 13) |
| Sandbox timetable in the Authority's framework | review within 40 working days; set-up within 40 working days; live demonstration within 20 working days; live test up to one year, extendable | published | Insurance Authority, Insurance Regulatory Sandbox Framework |
| The same portfolio on the design probability of 20% (figures in the application form) | loss ratio 32%; worst year in 200 SAR 55.2 million | simulation | analysis/outputs/portfolio_results.csv |
| Personal data kept | four fields: national ID number, plate number, district, bank account; location once, at confirmation, with consent; stored inside the Kingdom | product rule | submitted file, section 11 |

## I. Drivers' own words (public posts, each checked at its source on 1 or 4 Dec 2026)

| Fact | Value | Kind | Source |
|---|---|---|---|
| A driver's question posted by the account «اسأل محامي» on X, 9 ديسمبر 2025 (84.2 thousand views) | «سيارتي غرقت في المطر … عليها تأمين ضد الغير … اطالب مين بالضرر» — flooded car with third-party cover only; asks whom to claim from | published | https://x.com/Askmuhami/status/1998407689894772974 |
| A driver's question posted by the account «اسأل جدة» on X, 12 ديسمبر 2022 | «قدمت على اللجنة وإلى الآن ماحد تواصل معي» — applied to the compensation committee two weeks after the flood; no one has been in touch | published | https://x.com/ask__jeddah1/status/1602270433830641666 |
| A driver's question posted by the account «اسأل مكة» on X, 3 سبتمبر 2024 | «غرقت سيارتي وتعطلت هل الأمارة او الدفاع المدني ممكن يعوضني … تأميني ضد الغير» — car flooded and broke down, cover is third-party only; asks whether the Emirate or Civil Defense can compensate (the post does not name the city; it was sent to a Makkah question account) | published | https://x.com/Ask_Makkah_/status/1830925471887814712 |
| What these posts are | examples found by a desk search of public posts; not a sample, not a survey; no willingness-to-pay evidence yet | product rule | owner's search, folder Drivers Voice |

## One way to say each sensitive point

Use these Arabic sentences as they are, in every file and in the answers to questions.

- **Insured for third-party liability only:** نحو 8.25 مليون مركبة مؤمَّنة ضد الغير فقط (تقدير: 11.0 مليون × 75%)
- **Years since 2001 in which Jeddah's index reached the five-year threshold:** بلغ مطر جدة عتبة «مرة كل خمس سنوات» في 7 سنوات من 25 منذ 2001
- **Proposed price:** نحو 75 ريالاً في السنة، أي نحو 6 ريالات في الشهر (تقدير)
- **Time from damage confirmation to money:** خلال دقائق، وبحد أقصى ساعة من تأكيد الضرر
- **Six candidate indexes against an independent reference:** التقط المؤشر ثلاثة من سيول جدة الأربعة الموثقة، و7 من 18 سيلاً موثقاً في المدن الست. هو أفضل مؤشر مجاني من ستة اختبرناها، ولا يكفي للتشغيل الفعلي، ولذلك نطلب رادار المركز الوطني للأرصاد ومحطاته.
- **Expected loss ratio at SAR 75:** معدل الخسارة المتوقع 41% بسعر 75 ريالاً (تقدير بافتراض تضرر 3% من المركبات عند تحقق المحفّز)
- **Portfolio of 250,000 policies, one year:** إعادة تأمين وقف الخسارة تخفض خسارة «1 في 200» من 60.6 إلى 15.0 مليون ريال لمحفظة 250 ألف وثيقة
- **Platform break-even on the rain add-on alone:** تغطي المنصة تكاليفها عند نحو 248,000 وثيقة، أي نحو 3% من مركبات ضد الغير، وهو مستهدف 2029 (تقدير؛ أرقام التكلفة افتراضات)
- **National strategy programmes served:** يدعم برنامج تأمين المركبات في الاستراتيجية الوطنية: حماية من المطر، وهو خطر مستثنى من وثيقة ضد الغير، اتساقاً مع برنامج المخاطر غير المؤمَّن عليها.
- **What is new:** لم نجد في المصادر العلنية حتى نوفمبر 2026 منتجاً بارامترياً للأفراد في السوق السعودي ويربط مؤشر مطر بوثيقة ضد الغير.

## Figures retired from the final-stage material

| Old figure | Where it was | Use instead |
|---|---|---|
| Loss ratio 32% | portfolio table of the submitted file (design probability 20%) | 41% (price basis) |
| Worst year in 200: SAR 55.2 million | application form and portfolio table (design probability 20%) | SAR 60.6 million; the net figure after stop-loss is SAR 15.0 million on both bases |
| Break-even in 2030 at about 465,000 policies, cumulative deficit SAR 3.1 million | risk table of the submitted file; `analysis/outputs/platform.json` (older cost assumptions) | 2029 at about 248,000 policies |
| "Caught three of four floods" said alone | earlier summaries | the full sentence above, with 7 of 18 |
| "First parametric product in the Kingdom" said flatly | earlier summaries | the sentence above: what we searched and did not find |

If a judge quotes an old figure from the application, the answer is: it was computed on the design probability of 20%; the price and everything shown today use the observed frequency of 25.5%, which is the more cautious basis.
