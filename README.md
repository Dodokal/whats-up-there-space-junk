# What's Up There?

A space-junk explorer for young learners (about 9–13 years old). Every tracked object around Earth (about 35,000) is drawn on a live 3D globe. Seven short chapters explain what the objects are, how high they fly, how it got so crowded since 1957, who owns them, how junk is made, what rules exist, and how we might clean up. The site ends with a quiz.

It's built for space education with the astronomy club in Malawi. The site comes in **English, Chichewa, Amharic and Nepali**. It has a **Lite mode** for slow connections, works **offline** after one visit, shows **"Tonight's sky"** (bright satellite passes over Lilongwe, Blantyre, Addis Ababa and Kathmandu), and includes a printable **teacher's guide** (`teacher.html`, `teacher-guide.pdf`). The site has no backend: it's static HTML, CSS and JavaScript plus small JSON files that a notebook refreshes every day.

## Run it on your computer

```bash
cd site
python -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` by double-clicking won't work, because the browser blocks `fetch()` from `file://`. Use the local server.

## Update the data

Open `notebooks/update_data.ipynb` in Jupyter and run all cells (about 30 s). It downloads:

| Data | Source | Used for |
|---|---|---|
| Active satellites (TLEs) | CelesTrak `GROUP=active` | exact positions of working satellites |
| Full catalogue (SATCAT) | CelesTrak `satcat.csv` | debris, rocket parts, old satellites, owners, launch years, debris events |
| Country outlines | Natural Earth 1:110m (`world-atlas`) | the globe and the "whose are they" map |

The notebook writes `site/data/objects.json`, `stats.json` and `world.json`. If CelesTrak is down, it falls back to public GitHub mirrors of the same files.

**Honesty notes (the site also says these on screen):**
- Working satellites use their real orbit (TLE) and are drawn where they really are.
- Junk, rocket parts and old satellites only have height and tilt in SATCAT, so their spot along the orbit is estimated with a fixed random seed per object.
- Positions use simple Kepler + J2 maths, not SGP4. They're fine for teaching, but they're not for real spaceflight.
- Small satellites released from the ISS carry the ISS's 1998 launch date in SATCAT, so the notebook re-dates them from neighbouring catalogue numbers.

## Languages

All words live in `site/lang/<code>.json` (`en`, `ny` Chichewa, `am` Amharic, `ne` Nepali). Each line is `"key": "text"`, and placeholders like `{n}` or `<b data-stat="…">` must stay as they are. A missing key falls back to English. To add a language, copy `en.json`, translate it, and add the code to `LANGS` in `js/i18n.js` and to the menu in `index.html`.

**The Chichewa, Amharic and Nepali files are first drafts and need checking by native speakers before use with children.** Chippo can check Chichewa, Kalid Amharic and Aagya Nepali. Each non-English page shows a "draft translation" note until you empty `ui.draft` in that language file.

The language and Lite setting are kept in the address, so you can share a direct link, e.g. `…/#ny-lite` for Chichewa Lite.

## Slow internet and offline use

- **Lite mode** loads `objects-lite.json` instead of `objects.json`. That's about 1.3 MB instead of 3.6 MB (about 0.35 MB instead of 0.9 MB over the network, since GitHub Pages compresses files). It holds all working satellites except most Starlinks, plus a fixed 1-in-5 sample of everything else. All the numbers on the page stay complete. Lite turns on by itself when the phone reports a slow connection or "data saver".
- **Offline:** `sw.js` stores the pages, code, language files and lite data on the first visit, so the site then opens with no internet (on the real website, not in previews). When you change site files, bump `VERSION` in `sw.js`.
- three.js and satellite.js are in `site/vendor/`, so nothing needs a CDN except the Google fonts. Without them the browser falls back to Georgia or Times.

## Tonight's sky

`js/passes.js` predicts passes with SGP4 (satellite.js) from real TLEs in `data/bright.json`. That file uses CelesTrak's "visual" group when it's reachable, plus the ISS, Tiangong, Hubble and other bright satellites. A pass counts as visible when the satellite is more than 10° up, the Sun is more than 6° below the horizon, and the satellite is still in sunlight. Times show in the town's own time zone. Predictions are good for a few days after the data date, and the daily Action keeps them fresh. To add a town, add a line to `CITIES` in `passes.js` and a `city.<key>` name to each language file.

## Teacher's guide

`site/teacher.html` holds eight one-page lesson plans (40 min each, each with an activity that needs no screen) plus a cover page. Print it from the browser, or use `teacher-guide.pdf`. To rebuild the PDF after editing, open the page in Chrome and choose Print → Save as PDF (A4).

## Put it online (GitHub Pages)

1. Push this folder to a GitHub repo (e.g. `whats-up-there`).
2. In the repo, go to **Settings → Pages → Source: GitHub Actions**.
3. `pages.yml` deploys `site/` on every push. `update-data.yml` reruns the notebook every day at 03:17 UTC and commits fresh data, which triggers a new deploy.
4. The site will be at `https://<user>.github.io/whats-up-there/`.

## Project structure

```
site/
  index.html        story text for all chapters (edit words here)
  css/style.css     look and layout (desktop and phone)
  js/main.js        loads data, switches globe "modes" as you scroll, info card
  js/globe.js       three.js scene: Earth texture, dots, rings, drag/zoom, tap-to-pick
  js/orbit.js       orbit maths (Kepler + J2 → Earth-fixed positions)
  js/ui.js          charts, owner bars, Africa list, debris events, rules timeline, quiz
  js/i18n.js        language loading, t() helper, dates in each language
  js/passes.js      Tonight's sky: SGP4 pass predictions and visibility
  lang/*.json       all text, one file per language
  vendor/           three.js and satellite.js (local copies, for offline use)
  sw.js             offline support
  teacher.html      printable teacher's guide (+ teacher-guide.pdf)
  data/*.json       generated by the notebook (don't edit by hand)
notebooks/update_data.ipynb
.github/workflows/  daily data refresh + Pages deploy
```

Each chapter in `index.html` has a `data-mode` (`intro`, `types`, `zones`, `years`, `owners`, `events`, `rules`, `clean`, `quiz`). `setMode()` in `main.js` sets what the globe shows for each mode.

## Suggested team split

| Who | Owns | First tasks |
|---|---|---|
| Front-end (HTML/CSS) | `index.html`, `style.css` | test on real phones and slow networks; fonts; accessibility pass |
| Globe & data | `globe.js`, `orbit.js`, `passes.js`, notebook | turn on GitHub Pages and the daily Action; check Tonight's sky against Heavens-Above |
| Content & teaching | `lang/*.json`, `teacher.html` | native-speaker review; try the lesson plans with a teacher |
| Malawi link & proposal | outreach | test Lite/offline on school devices; ethics/consent **before** any testing with children |

## Still to do

- Native-speaker review of the Chichewa, Amharic and Nepali text, then empty `ui.draft` in each.
- Translate the teacher's guide. It's English only for now.
- Ethics and consent approval before any testing with children.
- Pick a licence.

## Sources

- CelesTrak (Dr T.S. Kelso), based on US Space Force tracking: https://celestrak.org
- ESA Space Environment Report 2025: https://www.esa.int/Space_Safety/Space_Debris/ESA_Space_Environment_Report_2025
- UN space treaties: https://www.unoosa.org/oosa/en/ourwork/spacelaw/treaties.html
- UN space debris guidelines (2007): https://www.unoosa.org/documents/pdf/spacelaw/sd/COPUOS_space_debris_mitigation_guidelines.pdf
- FCC 5-year rule (2022): https://www.fcc.gov/document/fcc-adopts-new-5-year-rule-deorbiting-satellites-0
- UN resolution 77/41 on ASAT tests (2022): https://digitallibrary.un.org/record/3997622
- Zero Debris Charter: https://www.esa.int/Space_Safety/Clean_Space/The_Zero_Debris_Charter
- Astroscale ADRAS-J: https://astroscale.com/en/news/astroscales-adras-j-achieves-historic-15-meter-approach-to-space-debris
- Natural Earth / world-atlas: https://github.com/topojson/world-atlas
- three.js r160: https://threejs.org
- satellite.js (SGP4): https://github.com/shashwatak/satellite-js

The team still needs to pick a licence before going public (MIT is a common choice for code). CelesTrak data has its own terms of use.
