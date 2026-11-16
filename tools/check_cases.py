#!/usr/bin/env python3
"""檢查 cases/ 下所有案例檔是否符合 AGENTS.md §4 的格式。用法:python tools/check_cases.py"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CASES = ROOT / "cases"
TAGS = {"拆批轉出", "跨鏈", "換成 BTC", "市場賣出", "被擋 / 退款", "同秒買入", "迷因幣上線", "交易所兌現"}
ROLES = {"source", "wallet", "group", "service", "btc", "exit", "blocked"}
KINDS = {"flow", "sell", "fail", "link"}
CHAINS = {"sol", "btc", "eth"}
REQUIRED = ["slug", "title", "date", "status", "asof", "summary", "tags", "stats", "nodes", "edges", "timeline", "findings", "caveats", "sources"]
ADDR = {"sol": re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$"), "btc": re.compile(r"^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$"),
        "eth": re.compile(r"^0x[0-9a-fA-F]{40}$")}


def check_case(path: pathlib.Path) -> list:
    errs = []
    try:
        c = json.loads(path.read_text(encoding="utf-8"))
    except ValueError as e:
        return [f"不是合法 JSON:{e}"]
    for k in REQUIRED:
        if k not in c:
            errs.append(f"缺少欄位 {k}")
    if errs:
        return errs
    if c["slug"] != path.stem:
        errs.append(f"slug {c['slug']} 和檔名 {path.stem} 不同")
    if not re.fullmatch(r"[a-z0-9-]+-\d{4}-\d{2}-\d{2}", c["slug"]):
        errs.append("slug 要是 <主題>-<YYYY-MM-DD>,只用小寫英文、數字、連字號")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", c["date"]):
        errs.append("date 格式要是 YYYY-MM-DD")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", c["asof"]):
        errs.append("asof 格式要是 YYYY-MM-DD HH:MM")
    if c["status"] not in ("追蹤中", "已結案"):
        errs.append("status 只能是 追蹤中 / 已結案")
    if not 12 <= len(c["title"]) <= 30:
        errs.append(f"title 長度 {len(c['title'])},要 12~30 字")
    if len(c["summary"]) > 70:
        errs.append(f"summary {len(c['summary'])} 字,超過 60 字太多")
    bad = [t for t in c["tags"] if t not in TAGS]
    if bad or not 2 <= len(c["tags"]) <= 5:
        errs.append(f"tags 要 2~5 個且在標籤表內,不認得:{bad}")
    if not 3 <= len(c["stats"]) <= 6:
        errs.append("stats 要 3~6 個")
    ids = {}
    per_col: dict = {}
    for n in c["nodes"]:
        nid = n.get("id", "?")
        if nid in ids:
            errs.append(f"node id 重複:{nid}")
        ids[nid] = n
        if n.get("role") not in ROLES:
            errs.append(f"node {nid} 的 role 不認得:{n.get('role')}")
        if n.get("chain") not in CHAINS:
            errs.append(f"node {nid} 的 chain 要是 sol / btc / eth")
        if not isinstance(n.get("col"), int) or n["col"] < 0:
            errs.append(f"node {nid} 的 col 要是 0 以上的整數")
        else:
            per_col[n["col"]] = per_col.get(n["col"], 0) + 1
        many = n.get("role") == "group" or n.get("many") or n.get("role") == "blocked"
        if not n.get("addr") and not many:
            errs.append(f"node {nid} 沒有 addr(代表很多地址請加 many: true)")
        for a in [n.get("addr")] + list(n.get("members") or []):
            if a and n.get("chain") in ADDR and not ADDR[n["chain"]].match(a):
                errs.append(f"node {nid} 的地址格式不像 {n['chain']}:{a}")
        if len(n.get("name", "")) > 12:
            errs.append(f"node {nid} 的 name 太長(≤ 10 字)")
        if len(n.get("note", "")) > 20:
            errs.append(f"node {nid} 的 note 太長(≤ 18 字)")
    if len(c["nodes"]) > 20:
        errs.append(f"一張圖 {len(c['nodes'])} 個點,超過 20,請合併成 group")
    for col, k in per_col.items():
        if k > 6:
            errs.append(f"第 {col} 欄有 {k} 個點,超過 6")
    for e in c["edges"]:
        a, b = e.get("from"), e.get("to")
        if a not in ids or b not in ids:
            errs.append(f"edge {a} → {b} 指到不存在的點")
            continue
        if ids[b]["col"] <= ids[a]["col"] and e.get("kind") != "link":
            errs.append(f"edge {a} → {b} 沒有往右流(下游的 col 要比較大)")
        if e.get("kind", "flow") not in KINDS:
            errs.append(f"edge {a} → {b} 的 kind 不認得")
        if len(e.get("label", "")) > 18:
            errs.append(f"edge {a} → {b} 的 label 太長(≤ 16 字)")
    times = [t.get("time", "") for t in c["timeline"]]
    if any(not re.fullmatch(r"\d{2}-\d{2} \d{2}:\d{2}", t) for t in times):
        errs.append("timeline.time 格式要是 MM-DD HH:MM")
    elif times != sorted(times):
        errs.append("timeline 要由舊到新排")
    if any(f.get("type") not in ("fact", "inference") for f in c["findings"]):
        errs.append("findings.type 只能是 fact / inference")
    if not c["caveats"]:
        errs.append("caveats 至少一條")
    if any(not s.get("url", "").startswith("https://") for s in c["sources"]):
        errs.append("sources 要有 https 網址")
    return errs


def main() -> int:
    idx = json.loads((CASES / "index.json").read_text(encoding="utf-8"))["cases"]
    files = sorted(p for p in CASES.glob("*.json") if p.name != "index.json")
    problems = 0
    listed = {x["slug"] for x in idx}
    for p in files:
        errs = check_case(p)
        if p.stem not in listed:
            errs.append("沒有登記在 cases/index.json")
        else:
            entry = next(x for x in idx if x["slug"] == p.stem)
            case = json.loads(p.read_text(encoding="utf-8"))
            for k in ("title", "date", "status", "summary", "tags"):
                if entry.get(k) != case.get(k):
                    errs.append(f"cases/index.json 的 {k} 和案例檔不一致")
        for e in errs:
            print(f"✗ {p.name}:{e}")
        problems += len(errs)
    for slug in listed - {p.stem for p in files}:
        print(f"✗ cases/index.json 登記了 {slug},但沒有 cases/{slug}.json")
        problems += 1
    dates = [x["date"] for x in idx]
    if dates != sorted(dates, reverse=True):
        print("✗ cases/index.json 要新的在前面")
        problems += 1
    print("OK" if not problems else f"{problems} 個問題")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
