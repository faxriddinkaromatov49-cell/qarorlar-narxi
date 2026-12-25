# Qarorlar narxi

**Site: https://faxriddinkaromatov49-cell.github.io/qarorlar-narxi/** ([O'zbekcha](https://faxriddinkaromatov49-cell.github.io/qarorlar-narxi/uz/), [English](https://faxriddinkaromatov49-cell.github.io/qarorlar-narxi/en/))

A bilingual (Uzbek and English) research site: what economic policy decisions cost ordinary people in Uzbekistan.

Car prices in Uzbekistan and Malaysia in months of income (Chevrolet Cobalt, Proton Saga), and ten policy decisions with the years it took to reverse them. Open data in `data/`.

Plain static site: `index.html`, `css/`, `app.js`, and the 3D scenes in `js/stage/` (they load after the page and only show what the page already says). All figures and their sources are in the `DATA` object at the top of `app.js`.

Before publishing a change run `node tools/check_facts.js origin/main` and `node tools/qa/run.js` (see `tools/qa/README.md`).

`uz/index.html`, `en/index.html`, `sitemap.xml` and the SEO block in `index.html` are generated. After any change to `index.html` or to the texts in `app.js` run `node tools/build_pages.js` (`--check` only tells whether they are up to date). `tools/share_images.js` draws the two link-preview pictures.

Topic pages (`uz/<slug>/`, `en/<slug>/`) come from `tools/topic_pages.js`: one question per page, facts only from the texts and `DATA` in `app.js`.

Never delete `google27e6d3aa103b504b.html` or the `google-site-verification` tag: they keep the site verified in Google Search Console.
