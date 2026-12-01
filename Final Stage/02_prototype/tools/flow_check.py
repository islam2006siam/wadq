"""flow_check.py - walks the driver's flow and the three other views of the packed app, and checks every outcome.

    python -I tools/flow_check.py            (add  --measure  to print the sharpness of every test photo)

Part 1 runs with the network off: purchase, alert, photos, check, payout, refusals, ledger, desk, districts, checkout.
Part 2 answers the vision service from inside this script (nothing leaves the machine) to check the online reading.
Exit code 1 if any check fails, if the page writes an error, or if part 1 asks for anything from the network.
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

PROTO = Path(__file__).resolve().parent.parent
PAGE = (PROTO / "dist" / "wadq.html").as_uri()
EXPECTED = {"sill": ("approved", 1, 1500), "bonnet": ("approved", 2, 5000), "roof": ("approved", 3, 10000),
            "jeddah_underpass": ("approved", 3, 10000), "jeddah_swept": ("approved", 3, 10000), "below_sill": ("rejected", None, 0)}
results, problems = [], []


def ok(name, cond, detail=""):
    results.append((name, bool(cond), detail))
    print(("PASS  " if cond else "FAIL  ") + name + (f"   [{detail}]" if detail else ""))


JS_HELPERS = """
window.T = {
  screen: () => document.querySelector('#view-stage .screen').getAttribute('data-screen'),
  start: (ev) => { WadqApp.load(ev); WadqApp.act.reset(); },
  buy: () => { if (!WadqApp.state.flow.toggled) WadqApp.act.toggle(); WadqApp.act.buy(); },
  trig: () => WadqApp.replay().trigIndex,
  mine: () => { const r = WadqApp.current().driver.result; return r ? { decision: r.decision, tier: r.tier, payout: r.payout, message: r.message } : null; },
  ledger: () => { const L = WadqApp.current().ledger; return { n: L.length, types: L.map(r => r.type), ok: Wadq.ledgerVerify(L) }; },
  claim: async (caseId, opts) => {
    opts = opts || {};
    WadqApp.act.toPhotos(); WadqApp.act.pickCase(caseId);
    if (opts.blur) WadqApp.act.toggleBlur();
    if (opts.same) { const f = WadqApp.state.flow; f.photos = [f.photos[0], f.photos[0]]; }
    await WadqApp.act.runCheck();
    const R = WadqApp.state.flow.result, out = { quality_ok: R.quality_ok, same: R.same, usedBefore: R.usedBefore, reading: R.reading, tier: R.tier === undefined ? 'review' : R.tier,
                                                 sharp: [R.a.sharpness, R.b.sharpness], modelError: R.modelError || null, reason: R.reason || null };
    if (opts.plate === false) WadqApp.act.setSwitch('plate');
    if (opts.place === false) WadqApp.act.setSwitch('place');
    const before = (WadqApp.state.drivers[WadqApp.state.eventId] || { claims: [] }).claims.length;
    WadqApp.act.submit();
    out.sent = WadqApp.state.drivers[WadqApp.state.eventId].claims.length > before;
    return out;
  }
};
"""

with sync_playwright() as p:
    # ------------------------------------------------------------------ part 1: no network
    browser = p.chromium.launch(channel="chrome", headless=True)
    ctx = browser.new_context(viewport={"width": 1600, "height": 900}, offline=True)
    page = ctx.new_page()
    page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
    page.on("request", lambda r: problems.append(f"network request: {r.url[:80]}") if not r.url.startswith(("file:", "data:")) else None)
    page.goto(PAGE); page.wait_for_function("window.WadqApp && document.fonts.status === 'loaded'"); page.evaluate(JS_HELPERS)

    if "--measure" in sys.argv:
        rows = page.evaluate("""(async () => { const out = []; for (const p of WadqPhoto.PHOTOS) { const row = { id: p.id };
            for (const v of ['wide', 'close']) { const c = await WadqPhoto.check(p[v]); row[v] = [c.sharpness, c.brightness]; }
            for (const px of [2, 4, 6]) { const c = await WadqPhoto.check(await WadqPhoto.blurred(p.close, px)); row['blur' + px] = c.sharpness; }
            out.push(row); } return out; })()""")
        print("sharpness and brightness of the test photos (limits:", page.evaluate("WadqPhoto.LIMITS"), ")")
        for r in rows:
            print(f"   {r['id']:18s} wide {r['wide']}  close {r['close']}  blurred close: 2px {r['blur2']}, 4px {r['blur4']}, 6px {r['blur6']}")

    # the main path, by clicking as a presenter would
    ok("opens on the add-on screen", page.evaluate("T.screen()") == "add")
    page.click("#view-stage .screen .toggle"); page.click("#view-stage .screen .cta")
    ok("buying the add-on writes a policy record and shows the cover", page.evaluate("T.screen()") == "home" and page.evaluate("T.ledger().types") == ["policy"])
    page.click("#view-stage [data-role=play]")
    page.wait_for_function("!WadqApp.state.playing && WadqApp.state.i === WadqApp.replay().trigIndex", timeout=60000)
    ok("the replay stops on the driver's alert", page.evaluate("T.screen()") == "alert", page.inner_text("#view-stage .clock"))
    page.click("#view-stage .screen .cta"); page.click("#view-stage .screen .thumb[data-case=bonnet]"); page.click("#view-stage .screen .cta")
    page.wait_for_selector("#view-stage .screen .tier.on")
    ok("the check reads tier 2 for the bonnet case", "5,000" in page.inner_text("#view-stage .screen .tier.on"))
    page.click("#view-stage .screen .cta")
    paid = page.evaluate("T.mine()")
    ok("the engine pays SAR 5,000 and the phone shows it", page.evaluate("T.screen()") == "paid" and paid["payout"] == 5000 and "5,000" in page.inner_text("#view-stage .screen .amount"))
    page.evaluate("WadqApp.seek(WadqApp.replay().n - 1)")
    led = page.evaluate("T.ledger()")
    ok("whole-event ledger: policy, trigger, 3 alerts, 2 payouts, 1 refusal, and it verifies",
       led["ok"] and sorted(led["types"]) == sorted(["policy", "trigger", "alert", "alert", "alert", "payout", "payout", "rejection"]), str(led["types"]))
    page.click("#view-stage .btn.danger"); page.click("#view-stage .controls .btn:has-text('تحقق من السجل')")
    ok("a changed record is caught", "لا يطابق" in page.inner_text("#view-stage .verdict"))

    # a photo already paid for is refused in another storm
    page.evaluate("WadqApp.load('JED-2009'); T.buy(); WadqApp.seek(T.trig() + 1)")
    dup = page.evaluate("T.claim('bonnet')")
    ok("a photo that already earned a payout is refused in another storm", dup["usedBefore"] and not dup["sent"])

    # every test case
    for case, (decision, tier, amount) in EXPECTED.items():
        page.evaluate("T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 2)")
        c = page.evaluate(f"T.claim('{case}')"); r = page.evaluate("T.mine()")
        ok(f"case {case}: {decision}" + (f", tier {tier}, SAR {amount}" if tier else ", sent to human review"),
           c["sent"] and r["decision"] == decision and r["tier"] == tier and r["payout"] == amount and c["reading"] == "prepared", f"sharpness {c['sharp']}")
    ok("the refusal is recorded with its reason, and the ledger still verifies", "مراجعة بشرية" in page.evaluate("T.mine().message") and page.evaluate("T.ledger().ok"))

    page.evaluate("T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 2)")
    b = page.evaluate("T.claim('sill', { blur: true })")
    ok("a blurred photo is stopped by the quality gate, nothing is sent", not b["quality_ok"] and not b["sent"], f"sharpness {b['sharp']}")
    page.evaluate("WadqApp.act.retake()")
    s = page.evaluate("T.claim('sill', { same: true })")
    ok("two identical photos are refused", s["same"] and not s["sent"])
    page.evaluate("WadqApp.act.retake()")
    pl = page.evaluate("T.claim('sill', { plate: false })"); r = page.evaluate("T.mine()")
    ok("plate mismatch: refused by the engine, sent to human review", pl["sent"] and r["decision"] == "rejected" and "اللوحة" in r["message"] and page.evaluate("T.screen()") == "rejected")
    page.evaluate("WadqApp.act.setSwitch('plate'); WadqApp.act.retake()")
    again = page.evaluate("T.claim('sill')"); r = page.evaluate("T.mine()")
    ok("a second attempt inside the deadline is paid", again["sent"] and r["decision"] == "approved" and r["payout"] == 1500 and page.evaluate("T.ledger().ok"))

    # a photo that is not in the test set, through the file input
    page.evaluate("T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 2); WadqApp.act.toPhotos()")
    page.set_input_files("#view-stage .screen label.shot >> nth=0 >> input", str(PROTO / "photos" / "tier1_door_sill.jpg"))
    page.wait_for_selector("#view-stage .screen label.shot.filled")
    page.set_input_files("#view-stage .screen label.shot >> nth=1 >> input", str(PROTO / "photos" / "tier2_bonnet.jpg"))
    page.wait_for_function("WadqApp.state.flow.photos[0] && WadqApp.state.flow.photos[1]")
    page.click("#view-stage .screen .cta"); page.wait_for_function("WadqApp.state.flow.result")
    own = page.evaluate("({ reading: WadqApp.state.flow.result.reading, q: WadqApp.state.flow.result.quality_ok })")
    page.click("#view-stage .screen .cta"); r = page.evaluate("T.mine()")
    ok("a photo from the camera or a file has no reading offline and goes to human review", own["reading"] == "none" and own["q"] and r["decision"] == "rejected" and "شريحة" in r["message"])

    # timing rules
    page.evaluate("T.start('JED-2022'); WadqApp.seek(T.trig() + 1); T.buy()")
    ok("cover bought after the trigger gets no alert for this storm", page.evaluate("T.screen()") == "home" and "بعد تحقق المحفّز" in page.inner_text("#view-stage .screen"))
    page.evaluate("T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 73)")
    ok("after 72 hours the photo step is closed", page.evaluate("T.screen()") == "alert" and page.is_disabled("#view-stage .screen .cta"))
    page.evaluate("T.start('JED-2011'); T.buy(); WadqApp.seek(WadqApp.replay().n - 1)")
    ok("26 January 2011: the index misses, no alert and no claim step", page.evaluate("T.screen()") == "home" and page.evaluate("T.ledger().types") == ["policy"] and "دون العتبة" in page.inner_text("#view-stage .screen"))

    # the insurer's desk
    page.evaluate("T.start('JED-2022'); WadqApp.show('insurer'); WadqApp.seek(WadqApp.replay().n - 1)")
    desk = page.evaluate("""(() => { const k = WadqReplay.desk(WadqApp.replay(), WadqApp.state.i), N = WADQ_DATA.numbers;
        return { k, sum: k.tiers.reduce((s, t) => s + t.amount, 0), counts: k.tiers.reduce((s, t) => s + t.count, 0), mean: N.mean_payout, share: N.damage_share }; })()""")
    k = desk["k"]
    ok("desk: tier amounts add up, and the average payout matches the pricing assumption",
       desk["sum"] == k["paid"] and desk["counts"] == k["arrived"] == k["expected"] and abs(k["paid"] / k["arrived"] - desk["mean"]) < 15,
       f"{k['policies']:,} policies in the city, {k['expected']:,} confirmations, SAR {k['paid']:,} = {100 * k['share_of_premium']:.0f}% of the year's premium")
    ok("desk shows the figures", f"{k['policies']:,}" in page.inner_text("#view-insurer") and "DEMO-002" in page.inner_text("#view-insurer"))
    page.evaluate("WadqApp.seek(WadqApp.replay().trigIndex - 1)")
    ok("desk is empty before the trigger", page.evaluate("WadqReplay.desk(WadqApp.replay(), WadqApp.state.i).alerts") == 0)

    # the regulator's districts
    page.evaluate("WadqApp.show('regulator'); WadqApp.seek(WadqApp.replay().trigIndex)")
    line = page.inner_text("#view-regulator .districts p.note")
    over = page.evaluate("document.querySelectorAll('#view-regulator .districts tr.hit').length")
    want = page.evaluate("(() => { const r = WadqApp.current().roll; return WADQ_DATA.districts.filter(d => r >= d.threshold).length; })()")
    ok("districts: 25 listed, and those past their threshold are marked", page.evaluate("document.querySelectorAll('#view-regulator .districts tbody tr').length") == 25 and over == want and over > 0, line)

    # the partner's checkout
    page.evaluate("T.start('JED-2022'); WadqApp.show('partner')")
    ok("checkout: payment is closed until the add-on is ticked", page.is_disabled("#view-partner .checkout .btn.primary"))
    page.check("#addon-tick"); page.click("#view-partner .checkout .btn.primary")
    ok("checkout: paying issues the policy and returns its ledger reference",
       page.evaluate("WadqApp.state.drivers['JED-2022'].active_from !== null") and "DEMO-001" in page.inner_text("#view-partner .receipt")
       and "صدر الملحق" in page.inner_text("#view-partner .receipt") and page.evaluate("document.querySelector('#view-partner .receipt .ltr').textContent.length") > 8)
    ok("partner tab: only the checkout, no proposed API left", "/v1/" not in page.inner_text("#view-partner") and page.evaluate("document.querySelectorAll('#view-partner pre, #view-partner .endpoint').length") == 0)
    page.evaluate("WadqApp.show('stage')")
    ok("the phone follows the purchase made at the partner's page", page.evaluate("T.screen()") == "home")
    offline_problems = list(problems)
    ctx.close(); browser.close()

    # ------------------------------------------------------------------ part 2: the online reading, answered here
    browser = p.chromium.launch(channel="chrome", headless=True, args=["--host-resolver-rules=MAP * 127.0.0.1"])     # nothing can reach a real host
    ctx = browser.new_context(viewport={"width": 1600, "height": 900})
    page = ctx.new_page(); seen = []
    page.on("pageerror", lambda e: problems.append(f"online: page error: {e}"))
    answer = {"mode": "ok", "line": "above_air_intake"}

    def service(route):
        req = route.request
        cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS"}
        if req.method == "OPTIONS":
            return route.fulfill(status=204, headers=cors)
        seen.append({"headers": req.headers, "body": json.loads(req.post_data)})
        if answer["mode"] == "fail":
            return route.fulfill(status=529, headers=cors, content_type="application/json", body=json.dumps({"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}))
        reply = {"vehicle_visible": True, "water_line": answer["line"], "reason": "الماء يغطي غطاء المحرك والنوافذ ظاهرة."}
        body = {"id": "msg_test", "type": "message", "role": "assistant", "model": "claude-opus-5-5", "stop_reason": "end_turn",
                "content": [{"type": "thinking", "thinking": "", "signature": "x"}, {"type": "text", "text": json.dumps(reply, ensure_ascii=False)}], "usage": {"input_tokens": 1, "output_tokens": 1}}
        route.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps(body, ensure_ascii=False))

    page.route("https://api.anthropic.com/**", service)
    page.goto(PAGE); page.wait_for_function("window.WadqApp"); page.evaluate(JS_HELPERS)
    page.evaluate("WadqApp.show('about')"); page.fill("#view-about input.key", "test-key-not-real"); page.click("#view-about .btn.primary")
    ok("the key is taken from the notes view and the field is cleared", page.evaluate("WadqPhoto.hasKey()") and page.input_value("#view-about input.key") == "")
    page.evaluate("WadqApp.show('stage'); T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 2)")
    m = page.evaluate("T.claim('sill')"); r = page.evaluate("T.mine()")
    ok("online: the model's reading sets the tier", m["reading"] == "model" and m["tier"] == 2 and r["payout"] == 5000 and len(seen) == 1, str(m["reason"]))
    if seen:
        h, bdy = seen[0]["headers"], seen[0]["body"]; blocks = bdy["messages"][0]["content"]
        ok("online: the request has the expected shape",
           h.get("anthropic-version") == "2026-10-21" and h.get("anthropic-dangerous-direct-browser-access") == "true" and h.get("x-api-key") == "test-key-not-real"
           and bdy["model"] == "claude-opus-5-5" and bdy["output_config"]["format"]["type"] == "json_schema" and bdy["fallbacks"] == "default"
           and blocks[0]["type"] == "image" and blocks[0]["source"]["media_type"] == "image/jpeg" and len(blocks[0]["source"]["data"]) > 1000 and blocks[1]["type"] == "text",
           f"image of {len(blocks[0]['source']['data']) * 3 // 4 // 1024} KB sent")
    answer["line"] = "unclear"
    page.evaluate("T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 2)")
    u = page.evaluate("T.claim('roof')"); r = page.evaluate("T.mine()")
    ok("online: an unclear reading goes to human review, not to the prepared answer", u["reading"] == "model" and u["tier"] == "review" and r["decision"] == "rejected")
    answer["mode"] = "fail"
    page.evaluate("T.start('JED-2022'); T.buy(); WadqApp.seek(T.trig() + 2)")
    f = page.evaluate("T.claim('roof')"); r = page.evaluate("T.mine()")
    ok("online: when the service fails the app says so and falls back", f["reading"] == "prepared" and f["modelError"] and r["payout"] == 10000, str(f["modelError"]))
    answer.update(mode="ok", line="above_door_sill"); n0 = len(seen)
    page.evaluate("WadqApp.show('about')"); page.click("#view-about [data-role=read-all]")
    page.wait_for_function("document.querySelector('#view-about').innerText.includes('لا قياس دقة')", timeout=30000)
    ok("online: the six test photos are read one by one and counted", len(seen) - n0 == 6 and "في 1 من 6" in page.inner_text("#view-about"))
    ok("the key is nowhere in the page or its storage", page.evaluate("!document.documentElement.outerHTML.includes('test-key-not-real') && !JSON.stringify(Object.assign({}, localStorage, sessionStorage)).includes('test-key')"))
    ctx.close(); browser.close()

for line in problems:
    print("PROBLEM", line)
failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)} of {len(results)} checks passed; page problems: {len(problems)} (of which with the network off: {len(offline_problems)})")
sys.exit(1 if failed or problems else 0)
