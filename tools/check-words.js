#!/usr/bin/env node
// Word-bank QA. Run after touching any tier file:
//
//   node tools/check-words.js
//
// The tier files are plain browser scripts (no modules), so they're evaluated
// here in a shared context and inspected through the globals they register.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const wordsDir = path.join(__dirname, "..", "js", "words");
const tierFiles = fs.readdirSync(wordsDir).filter((f) => f.startsWith("tier-") && f.endsWith(".js"));

tierFiles.concat(["index.js"]).forEach((f) => {
  vm.runInThisContext(fs.readFileSync(path.join(wordsDir, f), "utf8"), { filename: f });
});
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "js", "variants.js"), "utf8"), { filename: "variants.js" });

const problems = [];
const warnings = [];
const seen = new Map(); // word -> tier it first appeared in
const VALID_WORD = /^[a-z][a-z'-]*$/;
const KNOWN_TAGS = new Set([
  "silent-letter", "double-letter", "ie-ei", "ough", "homophone",
  "suffix", "prefix", "vowel-team", "soft-c-g", "borrowed",
]);

let total = 0;

Words.TIERS.forEach((tier) => {
  const words = Words.tierWords(tier.key);
  if (!words.length) {
    warnings.push(`${tier.key}: no words yet`);
    return;
  }
  total += words.length;

  if (words.length < 200) warnings.push(`${tier.key}: only ${words.length} words (target ~250)`);

  words.forEach((rec, i) => {
    const where = `${tier.key}[${i}]`;
    const w = rec && rec.w;

    if (!w || typeof w !== "string") { problems.push(`${where}: missing word`); return; }
    if (!VALID_WORD.test(w)) problems.push(`${where} "${w}": must be lowercase a-z (apostrophe/hyphen allowed)`);
    if (!rec.d || typeof rec.d !== "string") problems.push(`${where} "${w}": missing meaning (d)`);
    if (!rec.s || typeof rec.s !== "string") problems.push(`${where} "${w}": missing sentence (s)`);

    // The meaning is displayed on screen, so it must never contain the answer.
    if (rec.d && new RegExp(`\\b${w}`, "i").test(rec.d)) {
      problems.push(`${where} "${w}": the meaning gives the word away — "${rec.d}"`);
    }
    // The sentence is what gets read aloud, so it has to actually use the word.
    if (rec.s && !new RegExp(`\\b${w.slice(0, Math.max(4, w.length - 3))}`, "i").test(rec.s)) {
      problems.push(`${where} "${w}": sentence doesn't use the word — "${rec.s}"`);
    }
    if (rec.t) {
      if (!Array.isArray(rec.t)) problems.push(`${where} "${w}": tags must be an array`);
      else rec.t.forEach((tag) => { if (!KNOWN_TAGS.has(tag)) problems.push(`${where} "${w}": unknown tag "${tag}"`); });
    }

    if (seen.has(w)) problems.push(`"${w}": duplicate — in both ${seen.get(w)} and ${tier.key}`);
    else seen.set(w, tier.key);
  });
});

// A word must not be reachable as its own American variant, or the checker
// would score a correct answer as a near-miss.
seen.forEach((tier, w) => {
  if (Variants.US_TO_UK[w] && seen.has(Variants.US_TO_UK[w])) {
    problems.push(`"${w}" (${tier}): both it and its British form "${Variants.US_TO_UK[w]}" are in the bank`);
  }
});

console.log(`\n  SpellBee word bank — ${total} words across ${Words.TIERS.length} tiers\n`);
Words.TIERS.forEach((t) => {
  const n = Words.tierWords(t.key).length;
  const bar = "█".repeat(Math.round(n / 10)).padEnd(28, "·");
  console.log(`  ${String(t.num)}. ${t.name.padEnd(12)} ${bar} ${String(n).padStart(4)}  ${t.cambridge}`);
});

if (warnings.length) {
  console.log(`\n  ${warnings.length} warning(s):`);
  warnings.forEach((w) => console.log(`    ! ${w}`));
}

if (problems.length) {
  console.log(`\n  ${problems.length} problem(s):`);
  problems.slice(0, 60).forEach((p) => console.log(`    x ${p}`));
  if (problems.length > 60) console.log(`    … and ${problems.length - 60} more`);
  console.log("");
  process.exit(1);
}

console.log("\n  All checks passed.\n");
