# F-03 データ・記事品質検査（非公開・読み取り専用）

AGENTS.md 11-6 N（全254項目の品質仕様のうち自動検査基盤）。scripts/data/quality-audit.mjs は全40種別の実Pythonスキーマ、B-05 ID・翻訳・意味検証、必須factの状態、出典メタデータ、ゲーム版・現行性、数値安全範囲、範囲基礎値、記事のH1・メタデータ・準備中表記・ローカル参照・画像alt、C-11更新履歴とトップ最新5件、B-06の既存公開manifestに対する再計画を検査する。B-06 planを副作用なしで呼び出せるよう既存CLIと分離。承認・ステージ・書き込みは呼ばない。

実行：依存関係導入後 node scripts/data/quality-audit.mjs。--ingestion は手動整理済みE-02入力をstdinで受け、実E-02変換を呼び候補件数と保留だけを出力。--update はE-03の before/after/meta をstdinで受け、実構造検証・E-03・B-05を実行。8MiB上限。既存データは変更せず、全出力は非公開管理用。通常はstdoutに結果JSONのみ、エラー時終了コード1、警告・未確認・保留は終了コード0でも公開不可。publicationAllowed/writeAllowedは常にfalse。error=構造不正等、warning=要確認の異常候補、unconfirmed=確認情報不足、hold=未承認/公開差分等。人による確認を省略しない。利用許諾の真正性は既存レコードに証跡がないため全件手動確認。空DBは確認済みとは扱わない。既存記事の準備中・出典なし・版不明は不合格と断定せず公開候補保留。記事ファイル存在を完成とみなさない。

記事検査はPython Markdownの限定構造解析で、MkDocs固有構文・HTMLの完全解析ではない。外部リンク/アンカー/画像許諾の実在・妥当性確認、全記事テンプレートの必須見出し網羅、ゲーム内攻略成立・計算式・実数値、自由記述の矛盾/秘密検出・著作権・誤訳・原文照合、数値と手動記事の意味照合、実際のゲーム版特定は人による確認が必要。B-06再計画は既存管理対象の差分候補のみ、未登録記事の意味比較ではない。F-03は全仕様254項目の個別実装や正式リリース承認を意味しない。定期実行・外部接続・自動修正・本番書き込み禁止。

## 第1回検証結果（ver.0.129.0）

https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47330216652：全ステップ合格。全27群1292（新規12）、F-03統合4、E-02回帰19、E-03/B-06統合、E2E41/41、D-05～D-09各4画面、厳格ビルド・本番混入防止検査合格。検証時点の既存データ・記事品質レポートは次のとおり。

```json
{
  "scope": "検証コミットの読み取り専用品質検査（2026-12-04T12:01:28Z、JST 21:01:28）",
  "datasetTypes": 40,
  "records": 0,
  "articlePages": 79,
  "publicationChanges": 0,
  "exit": 0,
  "totals": {
    "error": 0,
    "warning": 0,
    "unconfirmed": 242,
    "hold": 0
  },
  "reviewStatus": "hold",
  "publicationAllowed": false,
  "codes": [
    "ANCHOR_REVIEW",
    "ARTICLE_DATE_MISSING",
    "ARTICLE_GAME_VERSION_MISSING",
    "ARTICLE_REVIEW_REQUIRED",
    "ARTICLE_SOURCE_MISSING",
    "ARTICLE_VERIFIED_DATE_MISSING",
    "EXTERNAL_LINK_OR_LICENSE_REVIEW",
    "NO_GAME_RECORDS"
  ],
  "note": "指摘の合計であり記事件数ではない。分類別件数・指摘対象一覧はCIログに未記録。個別hold指摘0件でも全体は未確認242件のためhold。空DBを品質確認済みとみなさない。"
}
```

外部リンク・アンカー・画像利用許諾の実在/妥当性、全テンプレート必須見出し網羅、ゲーム内攻略成立・計算式・実数値、自由記述の矛盾・機密検出、著作権・誤訳・原文照合、数値と手動記事の意味照合、実ゲーム版の特定、全254仕様項目の個別検査、実機・Firefox/WebKit・全画像目視は未実施。既存DBは空で実データ品質の保証なし。B-06再計画は既存管理対象のみで未登録記事の意味照合ではない。許諾・出典の真偽は人の確認が必要。今回の機能反映は未確認攻略内容の承認や正式リリースを意味しない。E-01の規約・再配布確認未完了につき外部自動取得・定期実行・再配布は禁止。
