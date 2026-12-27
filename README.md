# RealUFO — 已解密的 UAP archive

**[繁體中文](README.md) | [English](README.en.md)**

**[realufo.org](https://realufo.org)** 是可搜尋的 archive，收錄美國政府已解密的
UAP/UFO 紀錄：Department of War 的 PURSUE releases、AARO 個案檔案，以及 FBI、CIA、NASA、
State、Energy 和 National Archives 的文件，另有其他政府（加拿大、
西班牙、紐西蘭）的重要檔案，並附原始 PDF、影片及圖片、其全文，以及精確至頁的
引用。

## 網站內容

- **[Archive](https://realufo.org/archive)**：所有檔案，可按機構、release、類型及
  年代篩選，並可對文件各頁作全文搜尋。
- **[Release tracker](https://realufo.org/releases)**：Pentagon 每次 UFO 檔案發佈、各次
  之間的間隔，以及對下一次發佈的估算（已標明為估算）。
- **[Topics](https://realufo.org/browse)**：跨 release 專題（AAWSAP 與 DIRD 報告、
  Project Blue Book、FBI 飛碟檔案、Apollo 太空人報告、AARO 個案結論……），
  附經考證並引用至頁的背景資料。
- **[Cold cases](https://realufo.org/cases)**：經事實查核的長篇故事（Roswell、Socorro、
  Kaikoura、JAL 1628、Tehran、Shag Harbour……），每項說法均引用原始文件。
- **紀錄頁**：原始檔案、逐頁全文、官方摘要、影片工具
  （逐格播放、慢動作、縮放）及相關檔案連結。
- **[Ask](https://realufo.org/ask)**：根據檔案回答問題，並附引用頁面。
- **Shorts**：由 archive 影片剪輯而成的直向短片，每段均連結至其紀錄（
  [Archive 的 Shorts 篩選](https://realufo.org/archive?type=shorts)列出全部短片）。
- **[Map](https://realufo.org/map)**：檔案所載事件的發生地點；tap 地點即可查看相關
  檔案。每個機構、地點、年代及 release 亦各有專頁。
- **[Boards](https://realufo.org/boards)**：按主題劃分的匿名討論串，可
  引用及嵌入紀錄。
- **追蹤**：可追蹤檔案，並在新檔案到達時收到通知；網站可安裝為 app。

## 給開發者及研究者

- [`llms.txt`](https://realufo.org/llms.txt) 及 [`llms-full.txt`](https://realufo.org/llms-full.txt)：
  網站的 Markdown 地圖，以及每個檔案的全文。
- [`sitemap.xml`](https://realufo.org/sitemap.xml) 及 [`rss.xml`](https://realufo.org/rss.xml)。
- 個別檔案全文：`https://realufo.org/doc/<id>/text`（Markdown）或 `?format=json`。
- [Hugging Face 上的開放 dataset](https://huggingface.co/datasets/realufo/realufo-uap-archive)：
  以 JSONL 提供紀錄 metadata 及頁面文字，由
  [`scripts/export_dataset.py`](scripts/export_dataset.py) 匯出。

大部分紀錄屬美國政府作品，屬公有領域；其他
政府的檔案依其發佈者的條款。頁面文字由
機器擷取（OCR），可能有誤；原始檔案必附連結。

## 建構方式

- **Worker**（`worker/`）：Cloudflare Worker，提供 API、每個頁面供 crawler 讀取的 HTML、
  sitemap 及 feed。資料存於 **D1**，檔案存於 **R2**（由
  `assets.realufo.org` 提供），Ask 以 **Workers AI** + **Vectorize** 運行。每 3 小時一次的 cron
  處理社交平台發佈及推送通知。
- **Web**（`web/`）：React + Vite + Tailwind 單頁 app。
- **Crawler**（`crawler/`）：Python ingest job，每日由 GitHub Action 執行，鏡像
  官方 release，然後擷取文字（掃描件用 PaddleOCR）、製作縮圖及短片、撰寫
  摘要、建立 Ask index 並 ping IndexNow。見 [`crawler/ingest/README.md`](crawler/ingest/README.md)。

需要 Node 22 及 pnpm 8。

```bash
pnpm install && pnpm -C web install
pnpm db:migrate:local && pnpm db:seed:local   # 本機 D1
pnpm dev                                      # build web app，並執行 wrangler dev
pnpm test:worker && pnpm test:web             # worker test 在 workerd 內執行，自備 D1
cd web && npx tsc -b --noEmit                 # 對 web app 及其 test 作 typecheck
cd crawler && python -m pytest ingest/tests/ -q
```

Release 經 `pnpm run deploy` 發佈，先套用 D1 migration，再上載 Worker。
給 AI coding agent 的說明見 [`CLAUDE.md`](CLAUDE.md)。

## 相關項目

- [hectorchanht/gov-ufo-archive](https://github.com/hectorchanht/gov-ufo-archive) 驅動
  [release.realufo.org](https://release.realufo.org)，即收錄其他國家官方 UFO 檔案的
  姊妹 archive（法國 GEIPAN、英國、巴西、加拿大、智利等）。
- 新檔案消息可於以下平台追蹤：[X](https://x.com/realufo_org)、
  [Bluesky](https://bsky.app/profile/realufo.bsky.social)、
  [Facebook](https://www.facebook.com/realufo.org/)、
  [Instagram](https://www.instagram.com/realufo_org/)、
  [Threads](https://www.threads.com/@realufo_org) 及
  [YouTube](https://www.youtube.com/@realufo_org)。

## License

此 repo 的原始碼以
[GNU Affero General Public License v3.0](LICENSE) 授權。

此項目所鏡像的已解密政府文件屬
美國聯邦政府作品，屬公有領域（17 U.S.C. § 105）。
其他政府的檔案依其發佈者的條款，並於各紀錄註明。

## 聯絡

- hello@realufo.org
- tips@realufo.org（UAP 線報）
- press@realufo.org（傳媒）

## 授權條款（Licence）

此軟件以 PolyForm Noncommercial License 1.0.0 授權 — 見 [LICENSE](LICENSE)。

將此軟件用於商業或業務用途，須事先取得 Dawn Studio 的書面確認。
