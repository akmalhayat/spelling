#!/usr/bin/env python3
"""Word-bank QA. Run after touching any tier file:

    python3 tools/check_words.py

Parses the tier-*.js files with a regex rather than a JS engine (this dev
machine has no Node), which works fine because every word record is written
as a single-line object literal: { w: "...", d: "...", s: "...", t: [...] }.
If that formatting convention ever changes, this script needs to change too.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORDS_DIR = ROOT / "js" / "words"

RECORD_RE = re.compile(
    r'\{\s*w:\s*"([^"]*)"\s*,\s*d:\s*"((?:[^"\\]|\\.)*)"\s*,\s*s:\s*"((?:[^"\\]|\\.)*)"'
    r'(?:\s*,\s*t:\s*\[([^\]]*)\])?\s*\}'
)
VALID_WORD = re.compile(r"^[a-z][a-z'-]*$")
KNOWN_TAGS = {
    "silent-letter", "double-letter", "ie-ei", "ough", "homophone",
    "suffix", "prefix", "vowel-team", "soft-c-g", "borrowed",
}

TIER_ORDER = [
    ("starters", "Bee Cadet", "Pre A1 Starters"),
    ("movers", "Bee Scout", "A1 Movers"),
    ("flyers", "Bee Explorer", "A2 Flyers"),
    ("key", "Bee Ranger", "A2 Key (KET)"),
    ("preliminary", "Bee Captain", "B1 Preliminary (PET)"),
    ("first", "Bee Champion", "B2 First (FCE)"),
    ("advanced", "Bee Master", "C1 Advanced (CAE)"),
    ("proficiency", "Bee Legend", "C2 Proficiency (CPE)"),
]


def parse_tier(path):
    text = path.read_text(encoding="utf-8")
    return [
        {
            "w": m.group(1),
            "d": m.group(2),
            "s": m.group(3),
            "t": [t.strip().strip('"') for t in m.group(4).split(",")] if m.group(4) else [],
        }
        for m in RECORD_RE.finditer(text)
    ]


def main():
    problems = []
    warnings = []
    seen = {}
    total = 0
    counts = {}

    for key, name, cambridge in TIER_ORDER:
        path = WORDS_DIR / f"tier-{key}.js"
        if not path.exists():
            warnings.append(f"{key}: tier-{key}.js not found yet")
            counts[key] = 0
            continue
        words = parse_tier(path)
        counts[key] = len(words)
        total += len(words)
        if len(words) < 200:
            warnings.append(f"{key}: only {len(words)} words parsed (target ~250)")

        for i, rec in enumerate(words):
            where = f"{key}[{i}]"
            w = rec["w"]
            if not w:
                problems.append(f"{where}: missing word")
                continue
            if not VALID_WORD.match(w):
                problems.append(f'{where} "{w}": must be lowercase a-z (apostrophe/hyphen allowed)')
            if not rec["d"]:
                problems.append(f'{where} "{w}": missing meaning (d)')
            if not rec["s"]:
                problems.append(f'{where} "{w}": missing sentence (s)')
            if rec["d"] and re.search(r'\b' + re.escape(w), rec["d"], re.I):
                problems.append(f'{where} "{w}": the meaning gives the word away - "{rec["d"]}"')
            if rec["s"]:
                stem = w[: max(4, len(w) - 3)]
                if not re.search(r'\b' + re.escape(stem), rec["s"], re.I):
                    problems.append(f'{where} "{w}": sentence doesn\'t use the word - "{rec["s"]}"')
            for tag in rec["t"]:
                if tag and tag not in KNOWN_TAGS:
                    problems.append(f'{where} "{w}": unknown tag "{tag}"')

            if w in seen:
                problems.append(f'"{w}": duplicate - in both {seen[w]} and {key}')
            else:
                seen[w] = key

    print(f"\n  SpellBee word bank - {total} words across {len(TIER_ORDER)} tiers\n")
    for i, (key, name, cambridge) in enumerate(TIER_ORDER, 1):
        n = counts.get(key, 0)
        bar = ("#" * round(n / 10)).ljust(28, ".")
        print(f"  {i}. {name.ljust(12)} {bar} {str(n).rjust(4)}  {cambridge}")

    if warnings:
        print(f"\n  {len(warnings)} warning(s):")
        for w in warnings:
            print(f"    ! {w}")

    if problems:
        print(f"\n  {len(problems)} problem(s):")
        for p in problems[:60]:
            print(f"    x {p}")
        if len(problems) > 60:
            print(f"    ... and {len(problems) - 60} more")
        print("")
        sys.exit(1)

    print("\n  All checks passed.\n")


if __name__ == "__main__":
    main()
