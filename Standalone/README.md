# Wangruanyin — Standalone (portable self-contained HTML)

`wangruanyin-standalone.html` is a single self-contained app (no build, no server). See project root `README.md`.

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
