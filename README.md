# Qarorlar narxi

A bilingual (Uzbek and English) research site: what economic policy decisions cost ordinary people in Uzbekistan.

Plain static site, no build step: `index.html`, `css/`, `app.js`, and the 3D scenes in `js/stage/` (they load after the page and only show what the page already says). All figures and their sources are in the `DATA` object at the top of `app.js`.

Before publishing a change run `node tools/check_facts.js origin/main` and `node tools/qa/run.js` (see `tools/qa/README.md`).
