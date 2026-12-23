# QA harness

Checks the whole site against the quality gates of the 3D redesign and films the page. It changes nothing in the site.

## Run it

```
node tools/qa/run.js
```

That is all. It starts its own server, opens the site in headless Chromium (with and without 3D, in Uzbek and English,
at up to five screen sizes) and takes about 3 minutes. The last lines on the screen say what passed and where the report is:
`/tmp/qa-out/report.md`.

Needed on the machine: Node 22, Playwright with Chromium (global install), git; for films also ffmpeg. Nothing to install in the repo.

## Read the report

`report.md` starts with one table. Each gate has one result:

- **PASS**: checked and fine. The evidence column says what was measured.
- **FAIL**: something is wrong. The evidence names the element, the page (size, language, 3D on or off) and the numbers.
  "Details" further down lists every finding; `shots/FAIL_*.jpg` shows layout defects.
- **SKIP**: could not be checked, with the reason (for example a stage file that does not exist yet). A SKIP is not a pass.

"Worth a look" lists things that change no result but that a person should see. `report.json` holds the same for programs.
Exit code: 0 = no FAIL, 1 = at least one FAIL, 2 = the harness itself could not run.

## Options

| Option | Meaning |
|---|---|
| `--only G3,G8` | only these gates (much quicker while you fix something) |
| `--base URL` | test a server that is already running; it must serve the same files as `--root` |
| `--root DIR` | another copy of the site (default: this repo) |
| `--out DIR` | where the report goes (default `/tmp/qa-out`; an older report there is replaced) |
| `--shots` | also sharp pictures of the first screen and of whole pages, for people |
| `--strict` | a SKIP also gives exit code 1. Use it before publishing |
| `--ref COMMIT` | what G1 compares the facts with (default `origin/main`). Once the redesign is on `origin/main`, pass a commit from before it |
| `--patterns FILE` | more forbidden words for G2, from a file outside the repo |

## What each gate checks

| Gate | Check |
|---|---|
| G1 | `tools/check_facts.js` finds no changed number or old text, and the server really sends that `app.js` |
| G2 | no forbidden pattern in any published file, file name, picture file, served file or in the finished page |
| G3 | no console error, uncaught error, failed request, request to another site or broken picture on any page that was opened; both 3D stages start |
| G4 | no "undefined", "NaN", "null", no empty or invisible number plate: as loaded, with everything opened, after a language switch, for good and bad incomes, and in the words painted into the 3D scene |
| G5 | at 320, 390, 768, 1280 and 1920 px: no sideways scroll, no text off the screen, cut off, on top of other text or hidden under something |
| G6 | contrast of every visible line of text (4.5, large type 3) and of the chart marks (3), measured on the rendered pixels, also over photos, the poster and the 3D picture. The report lists the 10 weakest |
| G7 | Tab reaches every control, each one shows the yellow focus ring on the screen, and language buttons, calculator and fold-outs work without a mouse |
| G8 | for 4 021 309, 5 357 000, 10 000 000, 1 000 000 and "abc": the plate shows what `DATA` gives, `QN.state()` and the 3D scene agree, the car stands farther for more months |
| G9 | at most 60 draw calls and 140 000 triangles, sharpness cap 2, nothing drawn at rest or out of sight, 3D files asked for only after `load`, first paint does not wait for them, no jump when 3D replaces the poster |
| G10 | with reduced motion nothing moves after settling and changes are cuts; `?3d=off` loads no 3D file |
| E1 | extra: `tools/check_delay.js` against the Study 2 code table, when that table is on the machine |

Not covered: hover colours, letters drawn by CSS (`::before`), contrast while the camera is moving, a lost graphics context, other browsers, real phones.

## Anonymity patterns

`anon-patterns.txt` is public like everything in this repo, so it holds only the OSF id. **Never write a name, a paper title or a
journal into it.** Put those into a private file outside the repo, one regular expression per line, and pass it:
`node tools/qa/run.js --only G2 --patterns /path/outside/the/repo.txt`. Found words are never printed, only file, line and pattern number.

## Film the page

```
node tools/qa/film.js                 # 1280x800, opening move and calculator
node tools/qa/film.js --phone         # the same at 390x844
node tools/qa/film.js --scenario calc --step 66 --out /tmp/calc.mp4
node tools/qa/film.js --scenario tour # all three scenes and one opened row, about 40 s of film
```

Every picture is a screenshot of the real page (HTML over the 3D scene). The page's clock is moved by hand, so the film plays at
normal speed even when this machine needs seconds per picture. `--step 66` takes half as many pictures. `--help` lists all options.

## Does the harness itself work?

```
node tools/qa/selftest.js
```

It breaks a copy of the site on purpose, one gate at a time, and checks that exactly that gate turns red; then it breaks every single
check inside the gates. The table is in `/tmp/qa-selftest/selftest.md`. Takes about 45 minutes; `--only G5,G5b` is quicker. Run it after changing the
harness. The site must have no FAIL of its own, otherwise pass a clean copy with `--site DIR`.

Files: `run.js` (which pages are opened for which gate), `gates.js` (the checks), `probe.js` (runs inside the page and measures),
`lib.js` (server, browser, pixels), `report.js`, `film.js`, `selftest.js`.
