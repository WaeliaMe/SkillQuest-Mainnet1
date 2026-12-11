export const PYTHON_EXERCISE_TEST_HARNESSES: Record<string, string> = {
  'exe-py-w1-1': `
def __sq_run_tests__():
    results = []
    fn = globals().get("format_badge")
    if not callable(fn):
        return [{"name": "Define format_badge(raw_name, score_text)", "passed": False, "message": "Function format_badge is missing."}]
    try:
        out1 = fn("  layla hassan ", "84.5")
        expected1 = "Pioneer Layla Hassan · Score: 90.0"
        results.append({
            "name": "Normalizes name & adds +5.5 bonus",
            "passed": out1 == expected1,
            "message": f"Expected {expected1!r}, got {out1!r}" if out1 != expected1 else "Matched exact badge format"
        })
    except Exception as e:
        results.append({"name": "Normalizes name & adds +5.5 bonus", "passed": False, "message": str(e)})
    try:
        out2 = fn("  OMAR ali  ", "90")
        expected2 = "Pioneer Omar Ali · Score: 95.5"
        results.append({
            "name": "Handles uppercase input & integer string score",
            "passed": out2 == expected2,
            "message": f"Expected {expected2!r}, got {out2!r}" if out2 != expected2 else "Passed edge-case formatting"
        })
    except Exception as e:
        results.append({"name": "Handles uppercase input & integer string score", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w1-2': `
def __sq_run_tests__():
    results = []
    d2f = globals().get("dollars_to_float")
    calc = globals().get("calculate_share")
    if not callable(d2f) or not callable(calc):
        return [{"name": "Define dollars_to_float & calculate_share", "passed": False, "message": "One or both required functions are missing."}]
    try:
        v = d2f("$48.50")
        ok = abs(float(v) - 48.5) < 1e-6
        results.append({
            "name": 'dollars_to_float("$48.50") == 48.5',
            "passed": ok,
            "message": "Passed" if ok else f"Expected 48.5, got {v!r}"
        })
    except Exception as e:
        results.append({"name": 'dollars_to_float("$48.50") == 48.5', "passed": False, "message": str(e)})
    try:
        s1 = calc(100.0, 2, 15)
        ok1 = abs(float(s1) - 57.5) < 1e-6
        results.append({
            "name": "calculate_share(100.0, 2, 15) == 57.5",
            "passed": ok1,
            "message": "Passed" if ok1 else f"Expected 57.5, got {s1!r}"
        })
    except Exception as e:
        results.append({"name": "calculate_share(100.0, 2, 15) == 57.5", "passed": False, "message": str(e)})
    try:
        s2 = calc(50.0)
        ok2 = abs(float(s2) - 28.75) < 1e-6
        results.append({
            "name": "Uses default parameters (people=2, tip_percent=15)",
            "passed": ok2,
            "message": "Passed" if ok2 else f"Expected 28.75, got {s2!r}"
        })
    except Exception as e:
        results.append({"name": "Uses default parameters (people=2, tip_percent=15)", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w1-3': `
def __sq_run_tests__():
    results = []
    fn = globals().get("detect_mime_type")
    if not callable(fn):
        return [{"name": "Define detect_mime_type(filename)", "passed": False, "message": "Function detect_mime_type is missing."}]
    cases = [
        ("report.PDF", "application/pdf"),
        (" avatar.jpg ", "image/jpeg"),
        ("photo.jpeg", "image/jpeg"),
        ("logo.PNG", "image/png"),
        ("notes.txt", "text/plain"),
        ("archive.zip", "application/octet-stream"),
    ]
    for sample, exp in cases:
        try:
            got = fn(sample)
            results.append({
                "name": f"detect_mime_type({sample!r}) -> {exp}",
                "passed": got == exp,
                "message": "Passed" if got == exp else f"Expected {exp!r}, got {got!r}"
            })
        except Exception as e:
            results.append({"name": f"detect_mime_type({sample!r})", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w2-1': `
def __sq_run_tests__():
    results = []
    snake = globals().get("to_snake_case")
    sum_inv = globals().get("sum_inventory")
    if not callable(snake) or not callable(sum_inv):
        return [{"name": "Define to_snake_case & sum_inventory", "passed": False, "message": "Missing required function(s)."}]
    try:
        got = snake("firstNameTest")
        ok = got == "first_name_test"
        results.append({
            "name": 'to_snake_case("firstNameTest") == "first_name_test"',
            "passed": ok,
            "message": "Passed" if ok else f"Expected 'first_name_test', got {got!r}"
        })
    except Exception as e:
        results.append({"name": "to_snake_case test", "passed": False, "message": str(e)})
    try:
        got2 = sum_inv(["tea", "coffee", "unknown_item"], {"tea": 1.5, "coffee": 3.0})
        ok2 = abs(float(got2) - 4.5) < 1e-6
        results.append({
            "name": "sum_inventory ignores missing items via .get()",
            "passed": ok2,
            "message": "Passed" if ok2 else f"Expected 4.5, got {got2!r}"
        })
    except Exception as e:
        results.append({"name": "sum_inventory test", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w2-2': `
def __sq_run_tests__():
    results = []
    fn = globals().get("safe_gauge")
    if not callable(fn):
        return [{"name": "Define safe_gauge(fraction_str)", "passed": False, "message": "Function safe_gauge is missing."}]
    cases = [
        ("3/4", "75%"),
        ("1/100", "E"),
        ("99/100", "F"),
        ("4/0", "INVALID"),
        ("cat/dog", "INVALID"),
        ("5/3", "INVALID"),
    ]
    for inp, exp in cases:
        try:
            got = fn(inp)
            results.append({
                "name": f"safe_gauge({inp!r}) == {exp!r}",
                "passed": got == exp,
                "message": "Passed" if got == exp else f"Expected {exp!r}, got {got!r}"
            })
        except Exception as e:
            results.append({"name": f"safe_gauge({inp!r})", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w3-1': `
def __sq_run_tests__():
    results = []
    fn = globals().get("analyze_telemetry")
    if not callable(fn):
        return [{"name": "Define analyze_telemetry(json_text)", "passed": False, "message": "Function analyze_telemetry is missing."}]
    try:
        r1 = fn('{"scores": [80, 90, 100]}')
        ok1 = isinstance(r1, dict) and r1.get("count") == 3 and abs(float(r1.get("mean", -1)) - 90.0) < 0.01 and r1.get("max") == 100
        results.append({
            "name": "Computes count, mean, max on valid JSON",
            "passed": ok1,
            "message": "Passed" if ok1 else f"Got {r1!r}"
        })
    except Exception as e:
        results.append({"name": "Valid JSON telemetry", "passed": False, "message": str(e)})
    try:
        r2 = fn('{invalid_json')
        ok2 = isinstance(r2, dict) and r2.get("count") == 0 and r2.get("max") == 0
        results.append({
            "name": "Handles malformed JSON safely without crashing",
            "passed": ok2,
            "message": "Passed" if ok2 else f"Got {r2!r}"
        })
    except Exception as e:
        results.append({"name": "Malformed JSON guard", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w3-2': `
def __sq_run_tests__():
    results = []
    fn = globals().get("shorten_vowels")
    if not callable(fn):
        return [{"name": "Define shorten_vowels(text)", "passed": False, "message": "Function shorten_vowels is missing."}]
    cases = [
        ("twitter", "twttr"),
        ("AEIOU Python 2026!", " Pythn 2026!"),
    ]
    for inp, exp in cases:
        try:
            got = fn(inp)
            results.append({
                "name": f"shorten_vowels({inp!r}) == {exp!r}",
                "passed": got == exp,
                "message": "Passed" if got == exp else f"Expected {exp!r}, got {got!r}"
            })
        except Exception as e:
            results.append({"name": f"shorten_vowels({inp!r})", "passed": False, "message": str(e)})
    for tname in ("test_lowercase_vowels", "test_uppercase_vowels", "test_preserves_numbers_and_punctuation"):
        tfn = globals().get(tname)
        if not callable(tfn):
            results.append({"name": f"Student test: {tname}()", "passed": False, "message": f"Define {tname}()."})
        else:
            try:
                tfn()
                results.append({"name": f"Student test: {tname}()", "passed": True, "message": "Passed"})
            except Exception as e:
                results.append({"name": f"Student test: {tname}()", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w4-1': `
def __sq_run_tests__():
    results = []
    loc = globals().get("count_effective_loc")
    norm = globals().get("normalize_csv_records")
    if not callable(loc) or not callable(norm):
        return [{"name": "Define count_effective_loc & normalize_csv_records", "passed": False, "message": "Missing required function(s)."}]
    try:
        cnt = loc(["# comment\\n", "   \\n", "x = 1\\n", "  # indented comment\\n", "print(x)\\n"])
        ok1 = cnt == 2
        results.append({
            "name": "count_effective_loc ignores blanks & comments",
            "passed": ok1,
            "message": "Passed" if ok1 else f"Expected 2, got {cnt!r}"
        })
    except Exception as e:
        results.append({"name": "count_effective_loc test", "passed": False, "message": str(e)})
    try:
        out = norm([{"name": "Hassan, Layla", "track": "Python"}])
        ok2 = isinstance(out, list) and len(out) == 1 and out[0].get("first") == "Layla" and out[0].get("last") == "Hassan"
        results.append({
            "name": 'normalize_csv_records splits "Last, First"',
            "passed": ok2,
            "message": "Passed" if ok2 else f"Got {out!r}"
        })
    except Exception as e:
        results.append({"name": "normalize_csv_records test", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w4-2': `
def __sq_run_tests__():
    results = []
    val_ip = globals().get("validate_ipv4")
    conv = globals().get("convert_time_to_24h")
    if callable(val_ip):
        for ip, exp in [("192.168.1.1", True), ("256.1.1.1", False), ("10.0.0", False)]:
            try:
                got = val_ip(ip)
                results.append({
                    "name": f"validate_ipv4({ip!r}) is {exp}",
                    "passed": got is exp,
                    "message": "Passed" if got is exp else f"Expected {exp}, got {got!r}"
                })
            except Exception as e:
                results.append({"name": f"validate_ipv4({ip!r})", "passed": False, "message": str(e)})
    else:
        results.append({"name": "Define validate_ipv4(ip)", "passed": False, "message": "Function validate_ipv4 is missing."})
    if callable(conv):
        try:
            got = conv("9:05 AM to 5:30 PM")
            ok = got == "09:05 to 17:30"
            results.append({
                "name": 'convert_time_to_24h("9:05 AM to 5:30 PM") == "09:05 to 17:30"',
                "passed": ok,
                "message": "Passed" if ok else f"Expected '09:05 to 17:30', got {got!r}"
            })
        except Exception as e:
            results.append({"name": "convert_time_to_24h valid test", "passed": False, "message": str(e)})
        try:
            raised = False
            try:
                conv("9:65 PM to 10:00 PM")
            except ValueError:
                raised = True
            results.append({
                "name": "convert_time_to_24h raises ValueError on invalid minutes",
                "passed": raised,
                "message": "Passed" if raised else "Did not raise ValueError on invalid input"
            })
        except Exception as e:
            results.append({"name": "convert_time_to_24h invalid test", "passed": False, "message": str(e)})
    else:
        results.append({"name": "Define convert_time_to_24h(text)", "passed": False, "message": "Function convert_time_to_24h is missing."})
    return results
`,

  'exe-py-w5-1': `
def __sq_run_tests__():
    results = []
    cls = globals().get("SkillVault")
    if not isinstance(cls, type):
        return [{"name": "Define SkillVault class", "passed": False, "message": "Class SkillVault is missing."}]
    try:
        v = cls(10)
        v.deposit(3)
        ok_str = str(v) == "⚡⚡⚡" and v.size == 3 and v.capacity == 10
        results.append({
            "name": "SkillVault deposit + @property size/capacity + __str__",
            "passed": ok_str,
            "message": "Passed" if ok_str else f"Got size={getattr(v, 'size', None)}, str={str(v)!r}"
        })
        v.withdraw(2)
        ok_wd = v.size == 1
        results.append({
            "name": "SkillVault withdraw updates size accurately",
            "passed": ok_wd,
            "message": "Passed" if ok_wd else f"Expected size 1, got {v.size}"
        })
        over_raised = False
        try:
            v.deposit(50)
        except ValueError:
            over_raised = True
        results.append({
            "name": "Raises ValueError when exceeding capacity",
            "passed": over_raised,
            "message": "Passed" if over_raised else "Expected ValueError on capacity overflow"
        })
    except Exception as e:
        results.append({"name": "SkillVault invariant checks", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w5-2': `
def __sq_run_tests__():
    results = []
    fn = globals().get("summarize_completions")
    if not callable(fn):
        return [{"name": "Define summarize_completions(records)", "passed": False, "message": "Function summarize_completions is missing."}]
    try:
        sample = [
            {"user": "wael", "lesson": "L1", "score": 95},
            {"user": "sara", "lesson": "L1", "score": 72},
            {"user": "wael", "lesson": "L2", "score": 88},
        ]
        out = fn(sample)
        ok = (
            isinstance(out, dict)
            and out.get("unique_users") == ["sara", "wael"]
            and out.get("top_scores") == {"wael": 95}
        )
        results.append({
            "name": "Deduplicates sorted unique_users & filters top_scores >= 80",
            "passed": ok,
            "message": "Passed" if ok else f"Got {out!r}"
        })
    except Exception as e:
        results.append({"name": "summarize_completions test", "passed": False, "message": str(e)})
    return results
`,

  'exe-py-w6-1': `
def __sq_run_tests__():
    results = []
    pt = globals().get("parse_task_line")
    ccr = globals().get("compute_completion_rate")
    if not callable(pt) or not callable(ccr):
        return [{"name": "Define parse_task_line & compute_completion_rate", "passed": False, "message": "Missing required function(s)."}]
    try:
        r = pt("[x] Ship project")
        ok = r == {"done": True, "title": "Ship project"}
        results.append({
            "name": 'parse_task_line("[x] Ship project") returns done=True',
            "passed": ok,
            "message": "Passed" if ok else f"Got {r!r}"
        })
    except Exception as e:
        results.append({"name": "parse_task_line valid test", "passed": False, "message": str(e)})
    try:
        raised = False
        try:
            pt("invalid line")
        except ValueError:
            raised = True
        results.append({
            "name": "parse_task_line raises ValueError on invalid format",
            "passed": raised,
            "message": "Passed" if raised else "Did not raise ValueError"
        })
    except Exception as e:
        results.append({"name": "parse_task_line invalid test", "passed": False, "message": str(e)})
    try:
        empty_rate = ccr([])
        part_rate = ccr([{"done": True}, {"done": False}])
        ok_r = empty_rate == 0.0 and abs(float(part_rate) - 50.0) < 0.01
        results.append({
            "name": "compute_completion_rate handles empty list & 50.0%",
            "passed": ok_r,
            "message": "Passed" if ok_r else f"empty={empty_rate!r}, partial={part_rate!r}"
        })
    except Exception as e:
        results.append({"name": "compute_completion_rate test", "passed": False, "message": str(e)})
    return results
`,
};
