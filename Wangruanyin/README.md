# 网软音 · Wangruanyin (Chrome Extension)

A Chrome extension that adds **pinyin** (Romanized pronunciation) and **translations** to Chinese text on any webpage. It works on both pinyin rendering (annotations over the page) and on-demand text selection translation.

## Features

- **Pinyin annotations** (toggle): renders each Chinese character with its pinyin directly underneath, plus a whole-sentence translation row below the character group.
- **Translate selection** (toggle): select any Chinese text on a page → a floating popup appears showing the **Chinese**, **Pinyin**, and **Translation** of the selection.
- **Target language selector**: choose the language the translations are shown in (English is the default; Spanish, French, German, Italian, Portuguese, Russian, Japanese, Korean, Dutch, Polish, Turkish also available).
- **HSK colour coding** (Off / HSK 2.0 / HSK 3.0): use the **HSK colour coding toggle** to highlight all Chinese characters on the page by their HSK level directly. HSK 2.0 uses levels 1–6; HSK 3.0 uses levels 1–9. The colours appear both in the page annotations and in the selection popup. Level data was generated from the official HSK syllabus PDF (HSK 3.0) and the official HSK 2010/2012 word lists (HSK 2.0). In HSK 3.0 the official standard lists levels 7–9 as one band; those characters are subdivided into three tiers (7 / 8 / 9) so they can be colour-coded distinctly.
- **Per-level colour toggles**: in the popup's legend you can tap the colour swatch of a specific HSK level (1–9) to hide/show the colouring of that level only. Hidden levels keep their real HSK level on hover (\*colour hidden\*), so you can focus on exactly the levels you are currently studying.

## Installation (Developer / Unpacked)

> These instructions load the extension in "developer mode" (i.e. not from the Chrome Web Store). This is fine for personal / testing use.

### 1. Get the extension folder
Make sure you have the whole `Wangruanyin` folder, containing at least:
```
Wangruanyin/
├── manifest.json
├── background.js
├── content.js
├── pinyin-data.js
├── pinyin-dict-characters.js
├── hsk2-char-levels.js
├── hsk3-char-levels.js
├── popup.html
├── popup.js
└── styles.css
```

> The `pinyin-dict-characters.js` file is the large character→pinyin dictionary. It is **required** — without it the pinyin will not display correctly.

### 2. Open Chrome's extension page
- Launch **Google Chrome**.
- Go to: `chrome://extensions/`  (or click the puzzle-piece menu → “Extensions”)
- **Enable “Developer mode”** using the toggle at the top-right.

### 3. Load the extension
- Click the **“Load unpacked”** (Carregar descomprimida) button.
- In the file picker, select the **`Wangruanyin`** folder itself (the one that contains `manifest.json`).
- Click **Select Folder**.
- The extension **“网软音 (Wangruanyin)”** should now appear in the list.

### 4. Pin it to the toolbar (optional but recommended)
- Click the puzzle-piece icon (Extensions) in the top-right.
- Find **网软音 (Wangruanyin)** and click the **pin 📌** so its icon stays visible in the toolbar.

---

### Usage

1. Open a web page that contains Chinese text (for example `zh.wikipedia.org`).
2. Click the **网软音** icon in the toolbar to open the popup.
3. In the popup:
   - Toggle **“Pinyin annotations”** ON → the page gets pinyin under each Chinese character and a sentence translation below.
   - Toggle **“Translate selection”** ON → then select any Chinese text on the page; a popup appears with Chinese/pinyin/translation.
   - Change **“Translation language”** → the annotations and selection translations switch to that language.
4. Toggle **Pinyin annotations** off to restore the original page (removes the annotations).

---

### License

**Dual license.** This project is released under the **MIT License** (see `LICENSE`)
for personal, educational, and non-commercial use. If you or your organisation use
it in any **commercial / revenue-generating** context (SaaS, paid product,
white-label resale, internal business tooling), you must obtain a **paid commercial
license** first. See `COMMERCIAL_LICENSE.md` for the commercial terms and how a
royalty / license fee is arranged.

> Copyright holder: **Jan Victor Zamboni** (janzamboni@hotmail.com).

### Notes / Troubleshooting

- **No pinyin displayed?** Make sure `pinyin-dict-characters.js` is present in the folder. If you recently edited the dictionary, reload the extension: `chrome://extensions/` → refresh it or re-“Load unpacked”.
- **Selection popup not appearing?** Make sure the **Translate selection** toggle is ON. If the content script was injected before, try reloading the page.
- **Reload after editing**: after any code change in VS Code, click the **↻** (reload) on the extension card in `chrome://extensions/`, then refresh the target web page.
- Translation uses the free Google Translate endpoint (`translate.googleapis.com`) — it needs an internet connection.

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
