# SpellBee 🐝

An interactive spelling game for practising English spelling, built on the
Cambridge English level ladder (Pre A1 Starters → C2 Proficiency) so it grows
with you — usable in lower primary all the way through secondary school.

## Running it

No install, no build step. Just serve the folder and open it:

```bash
python3 -m http.server 8899
```

Then open `http://localhost:8899/`. (Speech and saved scores work more
reliably served over `http://` than opened directly as a `file://` page —
open the built-in Terminal app or an IDE terminal to run the command above.)

## What's inside

- **Four game modes**: Listen & Type, Flash & Recall, Missing Letters, Spot
  the Right One (plus "Surprise Me" which mixes all four in one round).
- **8 difficulty tiers** on the Cambridge English ladder, ~2,000 words total,
  each with a kid-friendly meaning and an example sentence.
- **Player profiles** — everyone keeps their own tier, XP, streak and badges.
- **Versus mode** — 2–4 players take turns on identical words, same device.
- **Daily Challenge**, **Tricky Words** practice, and an unlockable badge set.
- **My Words** — paste in a school spelling list and practise it in any mode.
- Everything is saved in the browser (`localStorage`) — nothing leaves the
  device, no account needed.

## Project layout

```
index.html          all screens
style.css            design system + all screen styles
js/
  words/             word data, one file per tier + index.js (tier metadata)
  variants.js         British/American spelling recognition
  badges.js            badge definitions
  storage.js            players, scores, save/load
  speech.js              Web Speech wrapper
  audio.js                 generated sound effects (no audio files)
  game.js                    round engine, scoring, the four modes
  ui.js                        screen rendering + wiring
tools/
  check_words.py       word-bank QA (run after editing any tier-*.js file)
```

Run `python3 tools/check_words.py` after touching any `js/words/tier-*.js`
file — it checks word counts, duplicate words, meanings that give away the
answer, sentences that don't use the word, and unknown tags.
