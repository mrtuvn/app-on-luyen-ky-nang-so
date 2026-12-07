# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vietnamese-language PWA for civil servants of phường Ô Chợ Dừa (Hà Nội) to self-study and practice digital competency ("năng lực số"). Content follows the Hà Nội framework: 8 competency groups (nhóm) → 20 chuyên đề, questions graded Mức 1–4. All UI text, comments and admin docs are in Vietnamese; keep it that way. `README.md` is the admin deployment guide. `on-luyen-nang-luc-so-tong-hop.md` is the user's survey of a reference app (another commune's): use it for structure and requirements only, do not copy its content.

## Commands

No Node project, no dependencies, no test suite. The only build step is Tailwind CSS.

```bash
python -m http.server 8080                  # run locally → http://localhost:8080 (demo mode when API_URL is empty)
powershell -File tools/tailwind.ps1         # css/input.css → css/app.css (downloads the pinned standalone CLI into tools/bin/ on first run)
powershell -File tools/tailwind.ps1 -Watch  # rebuild on change while developing
for f in js/*.js sw.js; do node --check "$f"; done   # syntax check
python tools/gen_icons.py                   # regenerate icons/ (needs Pillow)
python tools/demo_to_csv.py                 # data/demo.json questions → apps-script/cau-hoi-mau.csv
```

`apps-script/Code.gs` is not run locally. It is pasted into the Apps Script editor bound to the Google Sheet. To syntax-check it, copy it to a `.js` file and run `node --check`.

## Architecture

**Frontend**: static HTML + vanilla ES modules + Tailwind CSS v4, hash router, no framework. The layout follows `mockup/*.png` (screenshots of a reference app): gradient header with A-/A+ font scaling, one centered column of cards, menu rows with chevrons, no tab bar. Use our own identity; never copy the reference app's name, author credits or phone number.
- Styling: `css/input.css` is the source (theme tokens `brand-*`, plus component classes such as `.card`, `.menu-row`, `.btn`, `.btn-primary`, `.opt`, `.chip`, `.qcell`). `css/app.css` is **generated and committed**. Do not edit it by hand; re-run `tools/tailwind.ps1` after changing classes in `index.html` or `js/`. Tailwind only finds class names written out literally, so never build them by string interpolation (`sm:grid-cols-${n}`).
- `js/app.js`: router (`routes` table of regex → render function) and all screens except the quiz. Each render function gets a `ctx` with `alive()` (guards against stale async renders after navigation), `reload()`, and `setCleanup(fn)`. A render may return a cleanup function; the router calls it on the next navigation.
- `js/quiz.js`: one engine for three modes: `practice` (immediate feedback), `wrong` (review stored wrong answers), `exam` (timer, mark-for-review, in-page confirm dialog, results per part and per competency group). `buildExam` picks questions per `CONFIG.EXAMS[].parts`, balanced across groups. When the user ticks it, it also picks from `optionalParts`, which are excluded from the pass rule.
- `js/api.js`: data layer. GET requests to Apps Script are cached in the Cache API (`nls-data-v1`) with stale-while-revalidate, so content opened once works offline. Stats events go to a localStorage queue, then `flush()` POSTs them in batches. **If `CONFIG.API_URL` is empty, everything reads `data/demo.json` and stats are computed locally (`localStats`)**. Both paths must return the same shapes.
- `js/store.js`: all localStorage state (profile, done lessons, history, wrong-answer map storing full question objects, event queue).
- `js/config.js`: API URL, exam definitions, unit and audience lists.
- `sw.js`: precaches the app shell (`SHELL` list). Same-origin only; Apps Script/Drive requests are not intercepted. **Bump `VERSION` in `sw.js` whenever a shelled file changes**, including `js/config.js` and `data/demo.json`, and add new files to `SHELL`.

**Backend**: `apps-script/Code.gs`, a Web App bound to a Google Sheet, executing as the owner with anonymous access.
- `catalog`: walks the Drive folder `ROOT_FOLDER_ID` (Script Property). Level-1 folders are groups and level-2 folders are chuyên đề; ids are parsed from numeric name prefixes (`"01. Foo"` → `"1"`, `"5.3 Bar"` → `"5.3"`, via `normId_`). Rows from the optional `HocLieu` tab are merged in as link lessons (id = `hl-` + md5 of the URL).
- `lesson`: exports a Google Doc to HTML through the Drive v3 API and strips styles in `cleanDocHtml_`. It only serves ids present in the catalog with `source === 'drive'`; this guard stops the endpoint from leaking the owner's other files.
- `questions`: reads the `CauHoi` tab. The question `group`/`topic` must match the folder ids.
- `track` (POST): upserts the `NguoiDung` row per device and appends to `NhatKy`. The client sends `Content-Type: text/plain` + `mode: 'no-cors'` because Apps Script cannot answer CORS preflight. Keep it that way.
- `stats`: aggregates both tabs; returns aggregates only (no per-person data).
- Responses are cached with `CacheService` through `cached_`, which chunks values to fit the 100KB limit.

**Shared contracts**: the catalog shape (`groups[].topics[].lessons[]`, plus `groups[].lessons[]` for group-level files), the question shape (`{id, group, topic, level, q, options[], answer, explain, ref}`), and the stats shape are produced by both `Code.gs` and `data/demo.json`/`localStats`. Change them in both places together.

## Constraints

- Privacy: the user's name stays on the device and is never included in `track()` events. Only a random device id, unit, audience group, and activity/score are sent.
- Lesson HTML goes through `sanitizeHtml` (js/ui.js) before `innerHTML`; everything else is escaped with `esc()`.
- Values written to the Sheet from client input go through `clean_()`, which truncates them and neutralizes formula injection.
- Pass thresholds in `CONFIG.EXAMS` reflect QĐ 3775/QĐ-UBND as reported in the survey file. Treat them as configuration, not hard-coded logic.
- Audience scope: ward staff only (CBCC, viên chức, NLĐ). A track for key ward leaders (own exams, Giỏi/Khá/Đạt grading, leader-tagged questions) is planned only after approval. Keep exam and audience settings in `js/config.js` so it can be added there.
- Use `confirmDialog()` (js/ui.js) instead of `confirm()`/`alert()`.
