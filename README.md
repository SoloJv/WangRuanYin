# 网软音 · Wangruanyin

Translation and learning service for HSK learners 

**网软音 (Wangruanyin)** adds **pinyin** (Romanized pronunciation) annotations and **translations** to Chinese text, plus **HSK colour coding** and **read-aloud**. It ships in four forms: a **web app** and browser extensions for **Chrome, Edge, Firefox and Safari**.

This is the single, central README. The browser-specific folders each contain their own build, but read **this** file for installation and operation.

---

## Which form should I use?

| Situation | Recommended form |
|---|---|
| You want pinyin + translations **on any website you visit** (Wikipedia, news, forums…) | Browser extension (Chrome / Edge / Firefox / Safari) — or the web app's **website viewer** |
| You want a **standalone tool** — paste text you already have (a PDF, an article, your own notes) and annotate it | **Web app** (works in any browser, no installation) |
| You develop / test locally without distributing | Developer-mode extension, or the web app |

All forms share the same features: pinyin under every Chinese character, a whole-sentence translation row, a target-language selector, HSK colour coding, per-level colour toggles, a selection translation popup, and read-aloud.

---

## Web app (recommended for standalone use)

The **`Wangruanyin-WebApp`** folder is a self-contained single-page app. No installation, no server — just open it (for the **website mode** a simple local HTTP server is needed, see below).

### Install / run

1. Keep the whole **`Wangruanyin-WebApp`** folder together (see “Files you must keep” below).
2. Open **`index.html`** in any modern browser (Chrome, Edge, Firefox, Safari). You can double-click it, or serve it with e.g. `python -m http.server` / VS Code **Live Server**.
3. A sample sentence is pre-loaded. Paste or type your own Chinese text in the left pane — the annotations update live in the right pane.

> **Hosted on GitHub Pages:** this repo ships a GitHub Actions workflow (`.github/workflows/deploy-pages.yml`) that deploys the `Wangruanyin-WebApp` folder. After you push to `main`, enable **Settings → Pages → Source: “GitHub Actions”** once and the web app is live at **`https://solojv.github.io/WangRuanYin/`** (see “Hosting on GitHub Pages” below).

### Operate the web app

- **Pinyin annotations** toggle — show/hide the pinyin under each character.
- **Sentence translation** toggle — show/hide the translation row under each sentence (uses Google Translate; needs internet).
- **Translation language** — switch the translation language (English is the default; Spanish, French, German, Italian, Portuguese, Russian, Japanese, Korean, Dutch, Polish, Turkish are also available).
- **HSK colour coding** — **Off / HSK 2.0 / HSK 3.0**. Colours every Chinese character by its lowest official HSK level (HSK 2.0 = levels 1–6; HSK 3.0 = levels 1–9). Tap a colour in the legend to hide/show that single level.
- **Select any Chinese text** in the output pane → a floating popup shows **Chinese / Pinyin / Translation** (with a **Read aloud** button).
- **Read page aloud** — Play / Pause / Stop / Restart. Reads every annotated sentence with the browser's Chinese voice, highlighting the character being read.
- Settings persist between sessions (localStorage). Use **Clear** to empty the input.

### Use Wangruanyin on any website (in-app website viewer)

The web app **is** the browsing environment: type a website and press **Open website**, and the **real
site always loads first** inside the app — native images, links and scripts, exactly like a browser tab.
Nothing ever opens in a separate tab. Then 网软音's toggles enhance that page: pinyin, sentence
translations and HSK colours are applied automatically when the page can be fetched through the reader;
for sites that can't be fetched (login walls, JS-only news apps like Weibo/ifeng), you simply keep
surfing the real page and a small note explains annotations aren't available there. Clicking links
inside the site keeps you in the app (no new tabs).

1. **Open the app** at `https://solojv.github.io/WangRuanYin/` (or serve it locally: `python -m http.server 8000` in the `Wangruanyin-WebApp` folder, then open `http://localhost:8000/`).
2. Type a website (e.g. `https://zh.wikipedia.org`) in the top box and click **Open website**.
3. The **real site opens in the viewer** and 网软音 annotates it automatically when the reader can reach
   it (pinyin first, translations fill in). The **⚙ tools** panel collapses so the site takes all the
   space; changing any toggle re-annotates instantly. Clicking links navigates the same viewer and each
   new page is enhanced the same way.

**No bookmark needed on mobile (or anywhere):** the viewer is the mobile path — just type the address in
the top box and tap **Open website**; everything stays inside the app. Sites you open appear as
**Recent** chips under the address bar (saved on the device), so revisiting is one tap.

### The extension method (annotate ANY real page, like the browser extension)

The Chrome/Edge/Firefox extension works by having the **browser inject its script into the page you're
viewing** — a privilege ordinary websites don't get automatically. This lives in the app's **tools panel**
(⚙ Hide tools in the header), which collapses along with the annotation toggles: drag the **网软音 ·
Wangruanyin** link to your bookmarks bar **once**, then on any website (Weibo, ifeng, news… — even ones the
in-app reader can't reach) click it and the **same floating 网软音 panel as the extension** appears on that
real page: pinyin, sentence translation, selection popup, HSK, read-aloud. The link carries the app's
logo (the same favicon as the web app).

- **The toggles never get lost:** closing the floating panel leaves a small **网软音** button pinned at the
  bottom-right of the page; click it (or click the bookmark again) to bring the panel straight back with
  all your settings — no need to start from scratch.

> Why can't the web app do it automatically? A website's page is sandboxed by the same-origin policy and
> may not inject scripts into another site's tab — that privilege is granted by the browser only to an
> **installed extension** (via `manifest.json` content_scripts). The web app therefore uses the closest
> legal equivalent: automatic when the in-app reader can fetch the page, otherwise the bookmarklet for
> the real page, otherwise the genuine site without annotations. (On mobile there's no easy bookmarklet,
> which is why the in-app viewer above is the recommended mobile path.)

### Why Weibo can't be shown inside the app

Weibo (and a few other sites) sends the header **`X-Frame-Options: SAMEORIGIN`** (or `frame-ancestors`),
which tells *every* browser: "do not render this site inside any other web page." That's exactly the
`ERR_BLOCKED_BY_RESPONSE` you see — it's enforced by Chrome/Safari themselves, **not by 网软音**, and no
website can override it (it would be a security hole if one could). Weibo additionally requires a login
session, so its content can't be proxied/read either.

What *does* work for Weibo: 网软音 runs **inside** the real Weibo page — via the browser **extension**
(permission granted by the browser), or via the **网软音 bookmarklet** (clicked on the Weibo tab —
desktop). The viewer now shows this clearly instead of a raw blocked-screen error.

### Hosting on GitHub Pages

The web app is published with GitHub Pages (repo **`SoloJv/WangRuanYin`**) and is **live**:

- ✅ Repository **public**
- ✅ Latest app code on `main`
- ✅ GitHub Pages **enabled** (the deploy workflow enables it automatically via the API, or you can set it manually under **Settings → Pages → Source: “GitHub Actions”**)
- ✅ Deployed at **`https://solojv.github.io/WangRuanYin/`**

The included workflow (`.github/workflows/deploy-pages.yml`) runs on every push to `main` (or manually via **Actions → Deploy Web App to GitHub Pages → Run workflow**): it confirms Pages is enabled (auto-enabling it via the REST API if needed), then uploads the `Wangruanyin-WebApp` folder and deploys it. A `.nojekyll` file ships in the folder so Pages serves files raw.

> **How the workflow can auto-enable Pages:** it first tries `POST /repos/{owner}/{repo}/pages` with the workflow token (`permissions: pages: write`). If that succeeds (or Pages is already on) it continues; if not it aborts with an explicit message. If you ever need automatic enabling from a fresh repo, add a repo secret **`PAGES_PAT`** (a classic PAT with the `repo` scope, or a fine-grained PAT with **Pages: write** and **Administration: read**).

> If the repo owner uses a **custom domain**, the app is served at that domain's root instead; `browse.js` computes all script URLs relative to the current page, so it works with any Pages URL (project sub-path or root) without extra configuration.

### Files you must keep

```
Wangruanyin-WebApp/
├── index.html                  (the app UI, incl. website-mode card)
├── styles.css                  (app styles)
├── page-styles.css             (styles injected into fetched/visited pages)
├── app.js                      (paste-text controller: rendering, popup, TTS)
├── annotator.js                (pinyin annotation + HSK engine)
├── translator.js               (Google Translate call)
├── page-runner.js              (injected engine + floating panel)
├── browse.js                   (in-app website viewer: fetch → iframe → annotate + navigate)
├── reader.html                 (redirect shim for old reader.html?url=… links)
├── pinyin-data.js              (pinyin lookup helpers)
├── pinyin-dict-characters.js   (large character→pinyin dictionary — REQUIRED)
├── hsk2-char-levels.js         (HSK 2.0 char→level data)
├── hsk3-char-levels.js         (HSK 3.0 char→level data)
├── .nojekyll                   (tells GitHub Pages to serve files raw)
├── LICENSE
└── COMMERCIAL_LICENSE.md
```

> The **`pinyin-dict-characters.js`** file is the huge character→pinyin dictionary and is **required** — without it the pinyin will not display.

---

## Browser extensions

### Google Chrome

1. Make sure you have the **`Wangruanyin`** folder (the one that contains `manifest.json`).
2. Launch **Chrome** → go to `chrome://extensions/` (or the puzzle-piece menu → **Extensions**).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** → select the **`Wangruanyin`** folder itself → **Select Folder**.
5. The extension **网软音 (Wangruanyin)** appears in the list. Pin 📌 it to the toolbar (optional, recommended).

### Microsoft Edge

1. Make sure you have the **`Wangruanyin-Edge`** folder (the one that contains `manifest.json`).
2. Launch **Edge** → go to `edge://extensions/` (or the ⋯ menu → **Extensions**).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** → select the **`Wangruanyin-Edge`** folder itself → **Select Folder**.
5. The extension **网软音 (Wangruanyin)** appears in the list. Pin it to the toolbar if you like.

### Mozilla Firefox

Firefox installs the add‑on from a packaged **`.xpi`** file (a normal ZIP renamed to `.xpi`). To build it, right‑click the `Wangruanyin-Firefox` folder → *Send to ZIP* (or `Compress`), then rename the resulting `.zip` to `Wangruanyin-Firefox.xpi`.

1. In **Firefox** go to **about:addons** → click the gear (⚙) → **Install Add‑on From File…**.
   > If the gear option is missing: `about:config` → set `xpinstall.signatures.required` to `false`, restart Firefox, and repeat.
2. Pick the **`Wangruanyin-Firefox.xpi`** you just built (the contents of the folder, zipped — not the folder itself).
3. Enable **网软音 – Wangruanyin (Firefox)** on the add‑ons page and pin it to the toolbar.

**Firefox note:** the JavaScript uses the `chrome.*` API namespace — Firefox intentionally supports it for cross‑browser compatibility, so the same scripts run unchanged. All platform differences are handled in `manifest.json`.

### Safari (macOS)

Safari does **not** allow sideloading a plain folder; a Safari Web Extension must be built and signed with **Xcode on macOS** and is normally distributed through the **App Store**. The **`Wangruanyin-Safari`** folder is the ready-to-build source.

1. Open **Xcode** → **File ▸ New ▸ Project…** → choose the **Safari Web Extension** app template.
2. Copy everything in the `Wangruanyin-Safari` folder into the project's `Resources/` folder (keep `manifest.json` at `Resources/` root).
3. Keep `SafariWebExtensionHandler.swift` / `Info.plist` wired to the native extension target.
4. Set your bundle identifier + signing team in Xcode (Safari extensions must be code‑signed).
5. Run (⌘R). Safari will ask to enable the extension in **Safari → Settings → Extensions**.
6. To distribute: archive the App™ and publish through **App Store Connect**.

**Safari note:** this build already uses the **`browser.*`** API namespace (not `chrome.*`). If a state toggle does not persist on an older Safari, adjust the two `browser.storage` calls in `popup.js` / `content.js` to your target Safari's storage methods (`getItem` / `setItem`).

---

## Using any extension

Operation is the same across Chrome and Edge (Firefox and Safari behave identically):

1. Open a page with Chinese text (e.g. `zh.wikipedia.org`).
2. Click the **网软音 / 网软音** toolbar icon to open the extension popup.
3. In the popup:
   - **Pinyin annotations** ON → the page gets pinyin under each Chinese character and a sentence translation below.
   - **Translate selection** ON → select any Chinese text on the page; a popup appears with Chinese / pinyin / translation.
   - **Translation language** → annotations and selection translations switch to that language.
   - **HSK colour coding**: choose **Off / HSK 2.0 / HSK 3.0** to colour all Chinese characters by their lowest HSK level; tap a colour in the legend to hide/show that single level.
   - **Read page aloud**: Play / Pause / Stop / Restart — reads the annotated sentences with a Chinese voice (local Coqui TTS with the browser voice as fallback).
4. Toggle **Pinyin annotations** off to restore the original page.

---

## Troubleshooting

- **No pinyin displayed?** Make sure `pinyin-dict-characters.js` is in the folder. After editing the dictionary, reload the extension (or re-open the web app page) and refresh the page.
- **Selection popup not appearing (extension)?** Make sure **Translate selection** is ON. If the content script was injected before, reload the page.
- **Reload after editing (extension)?** Click the ↻ (reload) on the extension card on the extensions page, then refresh the target web page.
- **Translations not showing?** Translation uses the free Google Translate endpoint (`translate.googleapis.com`) — it needs an internet connection. Check your connection and that nothing is blocking the host.
- **Read-aloud silent?** A Chinese browser voice must be installed (most desktop browsers include one). The web app uses only the browser voice; the extensions first try a local Coqui TTS server (`http://localhost:5002`) and fall back to the browser voice.
- **GitHub Pages URL shows “There isn't a GitHub Pages site here” / 404?** That message means the **Pages feature was not enabled** for the repo. It is now enabled and the app is live at **`https://solojv.github.io/WangRuanYin/`** — the deploy workflow also auto-enables Pages as a safety net, so a fresh clone/rebuild will self-heal.
- **Website viewer: how does it decide between the real page and annotations?** The **real site always opens first** (native images/links/scripts, never a new tab). 网软音 then re-fetches that page through the reader to add pinyin/translations automatically when possible. If a page can't be read (login walls, JS-only news apps), you keep the genuine real page with a small note — no error screen.
- **Website viewer: a site's links open new tabs?** Links stay inside the viewer; the iframe sandbox blocks new windows, so surfing never leaves the app. (If a site itself forces `target="_blank"`, those are suppressed too.)

---

## HSK sources (official vocabulary + pinyin)

Every HSK word shipped with the apps includes its **corresponding pinyin** (tone-marked). The 23 **neutral-tone particles** (了 的 吗 呢 得 着 呀 啦 哇 嘛 们 子 啊 …) are correctly given **no tone mark**. Pinyin is taken from the official lists and krmanik `New HSK (2021)`, cross-checked against the bundled `pinyin-dict-characters.js` (`PINYIN_DICT`, `POLYPHONE_WORDS`, `hsk2-char-levels.js`, `hsk3-char-levels.js`). `hanzi` is **simplified Chinese** (traditional normalized). No fabricated words or pinyin.

### Official sources used

**HSK 2.0 (official, 5,000 words L1–6):**
- `HSK_Vocabulary/Essential-HSK-Vocabulary-Words-Levels-1-6.pdf` — official **HSK 2.0** syllabus (`…_1.pdf` duplicate; **150/150/300/600/1300/2500 = 5000**, `Simplified Traditional Pinyin 词性`). → `hsk2-char-levels.js` + standalone `HSK_QUIZ_BANK` (hsk2). (`HSK2_CHAR_LEVEL`, `HSK2_DICT`.)

**HSK 3.0 / New HSK (official, ~11,092 words L1–9 + `HSK 7-9`):**
- `HSK_Vocabulary/new-hsk-vocabulary-list-band1.pdf` + `HSK_Vocabulary/new-hsk-vocabulary-list-band2.pdf` — New-HSK **band1=500 + band2=772**.
- **Official HSK 3.0 syllabus PDF (downloaded):** `https://hsk.cn-bj.ufileos.com/3.0/新版HSK考试大纲（词汇、汉字、语法）.pdf` — *HSK 考试大纲 Syllabus for the Chinese Proficiency Test*, **2025-11 发布 / 2026-07 实施**, `HSK 词汇大纲` (`序号 等级 词语 拼音 词性`, `HSK（一级）…HSK（七—九级）`). (Mirror: `https://www.marteagency.com/pdf/新版HSK考试大纲词汇.pdf`.) **Official test site:** `https://www.chinesetest.cn`, `https://hsk.hanban.org`.
- **Official HSK 3.0 word lists (downloaded):** `krmanik/HSK-3.0` (GitHub, mirrors the official syllabus, clean OCR), `New HSK (2021)/HSK List/HSK 1.txt…HSK 7-9.txt`, `New HSK (2021)/HSK List (Meaning)/HSK 1.tsv…HSK 7-9.tsv` (traditional / simplified / pinyin / meaning), `New HSK (2021)/standard.json`, `New HSK (2021) Anki xiehanzi` (+zhuyin/audio), `New HSK (2025)/hsk_all_words.json`, `New HSK (2025)/HSK Words`. **Pinned canonical = `New HSK (2021)`.** (`New HSK (2025)` verified same HSK 1–9 + `HSK 7-9` structure.)
- **`hsk3-char-levels.js`** — `HSK3_CHAR_LEVEL`, official **HSK 3.0 char→level 1–9** (`HSK3_DICT` standalone).

### Levels & `HSK 7-9`
- Official HSK 3.0 lists **7, 8, 9 as a single `HSK 7-9` band** (HSK 2.0 has no level 7–9; `populateQuizLevels` exposes L1–9 for HSK 3.0).
- `hsk3-char-levels.js` subdivides `HSK 7-9` into ~equal tiers **7/8/9** for colour coding.
- **`HSK 7-9` is not split strictly 1,287/1,495/1,881** in `HSK_QUIZ_BANK`: krmanik `HSK 7-9.tsv` has **5,615 unique words** vs official **4,663**, and a combined band **does not label which words are officially 7 vs 8 vs 9**; per-word split is not invented.

### `HSK_QUIZ_BANK` (standalone HSK Quiz "Game session")
**15,862 words** (**hsk2 4,907 + hsk3 10,955**); `{id, hskVersion, level, hanzi, pinyin, meaning, exampleZh, exampleEn}`; `hanzi` simplified; **every word has `pinyin`**; `meaning` official / CC-CEDICT-derived (classifier `CL:…` stripped); `exampleZh/exampleEn` retained for original curated words. **No example sentences exist in the official sources and none are fabricated.** (`HSK3_DICT`/`HSK2_DICT` and all `hsk*-char-levels.js` propagated to `Wangruanyin`, `Wangruanyin-Edge`, `Wangruanyin-Firefox`, `Wangruanyin-Safari`, `Wangruanyin-WebApp`, `Archive/Wangruanyin-Android`, `Standalone`.)

## License

**Dual license.** This project is released under the **MIT License** (see `LICENSE`) for personal, educational, and non-commercial use. If you or your organisation use it in any **commercial / revenue-generating** context (SaaS, paid product, white-label resale, internal business tooling), you must obtain a **paid commercial license** first — see `COMMERCIAL_LICENSE.md` for the commercial terms and how a royalty / license fee is arranged.

> Copyright holder: **Jan Victor Zamboni** (janzamboni@hotmail.com).

---

## Project layout

```
WRY/
├── README.md                  ← this unified guide
├── .github/workflows/deploy-pages.yml ← GitHub Pages deployment (web app)
├── Wangruanyin-WebApp/        ← standalone web app (+ .nojekyll)
├── Wangruanyin/               ← Chrome extension source
├── Wangruanyin-Edge/          ← Edge extension source
├── Wangruanyin-Firefox/       ← Firefox add-on source
├── Wangruanyin-Safari/        ← Safari Web Extension source
├── Wangruanyin.zip            ← Chrome/Edge dev-package
└── Wangruanyin-Edge.zip       ← Edge dev-package
```
