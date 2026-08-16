<div align="center">

# 命理 MingLi

**An [OpenCode](https://opencode.ai) agent for Chinese metaphysics (命理)**

English · [简体中文](README.zh.md)

</div>

---

## What this is

MingLi is an AI assistant for traditional Chinese metaphysics. It combines deterministic BaZi
(八字) and Zi Wei Dou Shu (紫微斗数) chart calculation with a built-in local knowledge base to provide
direct, detailed readings.

It can help with:

- BaZi: Four Pillars (四柱), hidden stems (藏干), Ten Gods (十神), chart structure (格局),
  favorable elements (用神), seasonal balance (调候), and luck cycles (大运)
- Zi Wei Dou Shu: Life and Body Palaces (命身宫), the Twelve Palaces (十二宫), major stars,
  auxiliary stars, and malefics (主星、辅煞), the Four Transformations (四化), and decadal periods (大限)
- Readings about personality, career, wealth, relationships, family, and major life phases

---

## Try it in your browser

The local web app is a full-screen conversation with the MingLi agent. Ask naturally about BaZi,
Zi Wei, timing, relationships or career. The deterministic birth-chart calculator is available as
a popup tool; once used, its birth details become context for the conversation.

```bash
bun install
make web
```

Then open <http://localhost:4173>.

<img src="docs/mobile-result.png" alt="MingLi web view on a phone, showing the BaZi and Zi Wei identity card" width="320" />

The web app is bilingual (中文 / English, switchable anytime) and includes a daily 今日 panel —
today's 流日/流月/流年 stem-branches and which star each of today's 四化 activates, in which palace.

Use **Phone access** to start a temporary authenticated LAN listener and scan its one-time QR code.
The phone and computer must be on the same local network. Desktop remains active, and stopping phone
access closes only the LAN listener.

---

## Install & Run locally

```bash
git clone https://github.com/zchu13/MingLi.git && cd MingLi
bun install
opencode
```

Run OpenCode from the MingLi repository root so it loads the local `.opencode/` configuration.

Nothing is copied to `~/.config/opencode/`, so your global configuration and other agents are unaffected.

<details>
<summary>Requirements</summary>

- [opencode](https://opencode.ai)
- [bun](https://bun.sh) — `curl -fsSL https://bun.sh/install | bash`

</details>

---

## Use

For a combined BaZi and Zi Wei Dou Shu chart:

```text
/chart 1990-06-15 08:20 female
```

For anything else, speak naturally:

```text
@mingli What does 伤官见官 mean?
@mingli How should I read 紫微 and 破军 in the Life Palace?
@mingli Analyze my career and finances.
```

Provide the Gregorian birth date, clock time, and gender. Birthplace is optional and enables true
solar time (真太阳时) correction for both charts.

---

## How it works

> **Code calculates the chart. Knowledge guides the interpretation.**

For BaZi, the chart engine deterministically calculates the Four Pillars (四柱), hidden stems
(藏干), Ten Gods (十神), Na Yin (纳音), Twelve Life Stages (十二长生), Void branches (空亡), and luck
cycles (大运). For Zi Wei Dou Shu, it calculates the Life and Body Palaces (命身宫), Five Elements
Bureau (五行局), Twelve Palaces (十二宫), stars (星曜), Four Transformations (四化), and decadal periods
(大限). The agent then searches the local knowledge base and synthesizes the relevant material into
an original response.

### Retrieval-augmented generation (RAG)

MingLi ships with a prebuilt, read-only SQLite knowledge database. `mingli_search` normalizes
Traditional and Simplified Chinese, builds Chinese character n-grams, and searches the corpus with
SQLite FTS5. `mingli_read` then retrieves the surrounding passages when more context is needed.

For each reading, the agent turns important chart features into focused Chinese search terms,
retrieves the relevant material and synthesizes one answer instead of copying a passage. The
database and search run locally without an embedding service or remote vector database.

---

## Web search

`websearch` and `webfetch` are available as supplementary sources for current information and
real-world facts such as longitude, timezone, and historical daylight-saving rules.

---

## Privacy

The knowledge database is stored locally. The model provider configured in OpenCode sees your
conversation, and web searches send their query to the search provider. Keep that in mind for birth
information you consider sensitive.

The web app (`make web`) computes charts in memory and does not log request bodies or query strings
server-side. Deterministic chart calculation stays local. Chat messages and relevant birth details
are sent through OpenCode to your configured model provider. Optional birthplace searches are sent to
Open-Meteo's geocoding service; only the city search text is sent. Shareable chart images are generated
locally in your browser.

## Disclaimer

MingLi is provided for educational, cultural and entertainment purposes only. Its knowledge base is
compiled from information and materials that were publicly accessible when collected. Public
availability does not mean that material is in the public domain or endorsed by its rights holders.
The project does not claim ownership of third-party material; copyrights and other rights remain
with their respective owners.

Charts and readings may be incomplete, inaccurate, or outdated. Traditional Chinese metaphysical
systems (命理) are not scientifically validated methods of prediction. The software, data, and
generated results are provided **“as is”**, without warranties of any kind, express or implied. Do
not treat a reading as medical, legal, financial, psychological, or other professional advice, or
use it as the sole basis for an important decision. You are responsible for how you use the project
and its output; to the maximum extent permitted by law, the maintainers and contributors are not
liable for resulting loss or harm.

## License

The source code is licensed under MIT. Third-party text and data retain their original rights and
are not relicensed under MIT.
