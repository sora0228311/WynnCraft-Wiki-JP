# 検索・絞り込み共通処理（C-01）

対象：AGENTS.md 11-10 D（55～74）、B-01～B-06、既存カテゴリー別検索。既存確定仕様と記事正本を維持する。

## 構成

- docs/javascripts/search-core.js：名称正規化、数値判定、比較、件数、既存HTML行検索、公開用JSON検査・検索・分類オプション・記事URL生成。
- docs/javascripts/public-search.js：トップページ横断検索。B-06の公開選択済み投影 docs/assets/data/b06-records.json（schemaVersion 1）だけを同一サイトから取得する。MkDocs標準本文検索とは別機能。
- mkdocs.yml：共通コアを先に読み込む。既存11本で共通処理を利用、新規2本を含む公開JSは29本。
- tests/search/test_search.cjs：Nodeロジック、jsdomによる実ビルドHTMLのDOM検証、実B-06生成JSONの契約検査。
- tests/data/test_publication.py：任意の C01_VERIFY_PROJECTION=1 でB-06が架空データから生成したJSONを検証。通常は従来32ケース。

## 検索仕様

名称・読み・別名・IDの部分一致。NFKC、大文字小文字、連続空白、ひらがな/カタカナの表記揺れを吸収。原文は変更せず漢字の読みは推測しない。横断検索は空白区切りの全語がいずれかの対象項目に含まれることを要求。既存表は従来の連続文字列の部分一致を維持する。

14分類：攻略カテゴリー、データ種別、職業、アーキタイプ、アイテム種類、レアリティ、属性、コンテンツ種類、地域、タグ、確認状態、情報区分、訳区分、レベルの確認状態。分類間AND、同じ分類の複数選択値は共通APIでOR（画面は各分類1選択）。候補は公開データに存在する確認値から生成。参照は公開IDと名称を利用。属性は明示elementまたは登録済みの完全一致属性タグ（Neutral/5属性の英日表記統一）。性能から自動補完しない。

レベル上下限は非負安全整数。requiredLevel優先、なければlevel。推奨レベル・ギルドレベルと混同しない。0は有効。未確認・未登録・対象外・非掲載は数値条件から除外。項目がなければ未登録とし、対象外と推測しない。不正入力・上下逆転はエラー。英語名、日本語名/読み、レベルの昇降順6種類。未知値は末尾、同順位は英語名とIDで安定化。

## 既存検索

アイテム、クエスト、ダンジョン/レイド、採集、生活素材、探索一覧、探索ハブ、ギルド、相場、鑑定、交換品の11本。既存表・列順・専用比較条件・保存キー・計算機を維持。行または検索対象セルの承認済み data-yomi、data-aliases（JSON文字列配列）、data-record-id を利用。探索行の data-discovery-id も対象。探索ハブは既存id/yomi/aliasesとネタバレ表示条件を維持。未登録別名・IDを推測しない。アイテム/クエストの範囲検査、相場/鑑定のリセットを追加。

## 安全性

元の候補・承認証跡・未承認データは取得しない。公開用JSONが未生成の場合の404は確定0件とみなさず「未生成または見つかりません」。存在する空JSONは0/0件。該当なしは登録件数と分離。通信失敗・不正JSONはエラーと再読み込み。版、ID/記事パス重複、型・状態・パスを検査し不正時は読み込み停止。

B-06のルート/ネタバレ種別定義はコアと同期しテストで差分検出。ネタバレ種別・spoilerExcludedの詳細facts、別名、読み、タグは検索しない。公開済み名称・状態・記事リンクのみ扱う。名称自体のネタバレ適否はB-06承認前に人が確認する。承認者の真正性や情報の真偽を認証する機能ではない。

textContentで結果表示。検証済み同一サイトMarkdownパスからMkDocsディレクトリURLを生成。外部URL・パストラバーサル・重複パスを拒否する。実記事の存在はB-06厳格ビルド・後続リンク検査で確認。外部API・分析送信・検索履歴保存・自動公開・定期実行は追加しない。

## 検証手順

Ubuntu / Node.js 22 / Python 3.12 / jsonschema 4.26.0 / jsdom 26.1.0。jsdomは一時テスト環境のみ。恒久的npm依存や公開外部JSなし。

```sh
python -m pip install -r requirements.txt -r tests/data/requirements.txt
node tests/search/test_search.cjs
work=$(mktemp -d)
npm install --prefix "$work/deps" --no-audit --no-fund --ignore-scripts jsdom@26.1.0
mkdocs build --strict --site-dir "$work/site"
NODE_PATH="$work/deps/node_modules" node tests/search/test_search.cjs "$work/site"
C01_VERIFY_PROJECTION=1 python tests/data/test_publication.py
node tests/data/test_database_review.mjs
```

2026年12月3日、C-01としてAGENTS.md 11-10 D（55～74）・B-01～B-06・既存カテゴリー検索を照合し、共通検索処理 search-core.js とB-06公開用JSON横断検索 public-search.js を追加。既存11本の検索関連JavaScriptで名称正規化、読み仮名/別名/ID検索用メタデータ、タグ判定、数値・件数等の共通処理を再利用し、既存固有の比較条件・進捗保存・計算処理を維持。トップページで全40種別、14分類フィルター、レベル上下限、6並べ替え、検索語AND・分類間AND、件数・50件ページ分割、リセット、取得エラー・再試行を実装。未確認/未登録/対象外/0/詳細非掲載を区別し、数値条件に未知値を混入させず、昇降順とも不明値を末尾へ。公開用JSONの版・ID/記事パス重複・形式・パストラバーサルを検査し、安全な同一サイトURLを生成。ネタバレ種別は非公開詳細・別名・タグを除外し、属性は明示値/登録済みタグのみ使用。GitHub Actions Ubuntu/Node.js 22/Python 3.12/jsdom 26.1.0で共通ロジック・実MkDocs HTML上のDOM検証120チェック、B-06実生成JSON契約4チェック、B-06統合33ケース（従来32＋連携1）、B-05回帰78ケース、MkDocs厳格ビルド合格。検証コミット be2f802d8cd32fa935f865c646f616786c79a231、実行 https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47036760805。12/50タスク、必須12/41、C工程1/11完了。実ゲームデータ0件、公開用JSON未生成。実ブラウザE2E・端末表示・大量データ性能・実ゲーム値の検証は後続F-02/F-08等。Material本文検索・専用HTML表・5職業トップ・確定仕様・A-04未承認案・公開用ワークフロー・権限・定期実行は変更しない。

[初回104＋連携4チェック合格](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47036525932)／[最終120＋連携4チェック合格](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47036760805)。実ブラウザの視覚・操作・性能試験をjsdomで代替したとはみなさない。公開済み実ゲームデータ0件。
