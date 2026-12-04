# JavaScript単体テスト環境（F-01）

## 実行

Node.js 22.x とGit（コミット記録用、なくてもテスト可）が必要。外部npmパッケージやゲームへの接続は不要。リポジトリのルートから実行する。

```sh
node tests/run-unit.cjs
```

出力先を指定する場合は、存在する親ディレクトリ配下の**まだ存在しないリポジトリ外の絶対パス**を指定する。既存結果を上書きしない。

```sh
node tests/run-unit.cjs --output=/tmp/wynn-unit-example
node --test tests/unit/calculations.test.cjs
```

Windowsでは利用環境に応じたリポジトリ外の絶対パスを用いる。既存の個別テストコマンドは引き続き利用できる。テスト対象コードのDOM初期化は実行しない。ブラウザ実行・実機・外部API・実ゲーム値の検証ではない。

## 対象と結果

| テスト群 | チェック数 | 内容 |
| --- | ---: | --- |
| F01-calculations | 93 | Node標準node:test、8関数、架空入力 |
| B02-id | 72 | 固有ID・関連参照・変更保護 |
| B03-translation | 76 | 翻訳・表記・保護 |
| B05-review | 78 | 統合レビュー純粋ロジック（スキーマゲートはスタブ） |
| C01-search | 39 | 検索ロジックのみ |
| C02-comparison | 35 | 比較・評価・順位ロジックのみ |
| C03-charts | 43 | 6軸・単位・正負・欠落・極端値 |
| C04-calculation | 66 | 共通入力・Powder・通貨・Crafted・報酬等 |
| C05-checklist | 44 | ID・改訂・集計・保存互換・一括操作 |
| C06-storage | 48 | 保存形式・制限・復元・巻き戻し・競合 |
| C07-copy | 52 | 座標・コマンド・確認状態・コピー |
| C08-media | 30 | 画像URL・倍率・ネタバレ保存形式 |
| C09-wynnbuilder | 51 | 共有URL・接続先・不正形式 |
| C10-exploration | 58 | 台帳・座標・進捗対象・ルート |
| 合計 | 785 | 14群 |

F-01の新規テストはwikiRollPercent、endgameEfficiency、professionLevelPlan、recipeStockPlan、professionBoostEstimate、professionMoneyPlan、professionEfficiency、explorationTravelEstimate。正常系、異常系、境界値、0/未確認の区別、負数、不正型、除算、オーバーフロー、整数範囲、入力非変更を検証する。

tests/unit/calculations.fixture.json は purpose=test_fixture の架空入力。実際のゲーム内公式値・相場・効率ではない。公開用docsやdata/datasetsへ登録しない。テスト側の期待値は独立した手計算で設定し、数式自体はbrowser-functions.cjsで実ファイル全体を読み込んで利用する。VMは既知のリポジトリ内コードのテスト用であり、信頼できない外部JSの安全なサンドボックスとして使用しない。DOM登録以外の副作用を模倣しない。

## 結果の記録

run-unit.cjs はNode 22.x以外を拒否し、各テスト群を逐次・別プロセスで実行する（群ごと60秒、出力上限4MiB）。一群が失敗しても残りを確認し、いずれか失敗なら非0終了。重複する並列実行や同じディレクトリへの上書きを行わない。標準はOSの一時ディレクトリ。

report.jsonには開始/終了UTC、Node版、OS・アーキテクチャ、Gitコミット（取得できなければnull）、群ごとの結果、経過時間、ログ名とSHA256を保存する。Node標準TAPの集計と既存スクリプトのPASS行集計は区別し、後者の未計測総数・失敗数はnullとする。失敗ログも保存する。テストコードが将来PASS行を変更した場合は集計方法を見直す。

既存B-01/B-04のPythonスキーマ試験、B-05/B-06の実ファイル統合、C-01/C-02のjsdom、実ブラウザ、全計算機・ゲーム数値の検証は別工程。現行単体テスト数をWiki全体の品質達成率とみなさない。公開サイトにはログを配置しない。恒久的CIはF-05、ブラウザ環境はF-02、計算機の包括的検証はC-04で扱う。

## 検証記録

2026年12月3日、F-01としてAGENTS.md 11-10 P（295～314）・Q（315～331）とB-01～C-02、既存JavaScriptテストを照合。Node.js 22標準機能による単体テスト実行環境を構築し、tests/run-unit.cjsで6テスト群を一括実行する。既存ブラウザJSの全ソースをDOM初期化登録のみのVM環境で読み込み、数式の複製をせず鑑定割合、戦闘周回効率、生活スキル育成、レシピ在庫/費用、XP補正、収益、採集製作効率、移動時間/費用の8関数を架空入力で検証。正常・異常・境界・未入力・0・負数・不正型・安全整数超過・非有限演算・入力保護を確認。93件の新規テストとID72・翻訳76・更新レビュー78・検索39・比較35の既存純粋ロジック計300件を再利用、計393チェック。初回検証では鑑定割合と戦闘周回効率の極端な入力における非有限演算2件、およびTAP集計用正規表現のエスケープ誤りを検出し修正。通常の数式・表示契約を維持し、非有限結果や正の試行平均のアンダーフローを未算出として扱う。実行結果のJSONと各群ログ、SHA256、日時、Node版、環境、コミット、終了コードをリポジトリ外の新規ディレクトリに保存し、失敗時は非0終了。既存群はPASS行数と終了コードで確認し、ネイティブテストと区別する。GitHub Actions Ubuntu/Node.js 22/Python 3.12で6/6群393チェック、MkDocs厳格ビルド合格、結果アーカイブf01-unit-results（ID15695135156）を保存済み。検証コミット 02eb972b5320b3cf54845f0942705b2a876d596f、実行 https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47054269110。GitHub ActionsのNode20対象アクションの非推奨警告はF-05/F-06の依存確認で扱う。14/50・必須14/41・F工程1/8完了。実ゲーム値、全計算機、ブラウザDOM/E2E・端末別表示・スキーマ統合検証、CIの恒久的設定はこの単体テストの対象外。F-02へ進行可。確定仕様・A-04未承認案・ゲームデータ・公開用ワークフロー・権限・定期実行は変更しない。

- [初回失敗](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47054170244)
- [最終合格と結果アーカイブ](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47054269110)


## C-03追加

[チャート表示・検証](chart-policy.md)を参照。7群436チェック合格（F-01時点の393に43件追加）。


## C-04追加

[計算機共通入力・検証](calculation-policy.md)参照。8群502チェック合格。F-01/C-03時点の記録は履歴として保持する。


## C-05追加

[チェックリスト共通書式](../../templates/checklist.md)参照。9群546チェック合格。旧進捗互換、重複/欠落、不正配列、選択/解除と未表示ID保持を検証。


## C-06追加

[ブラウザ保存・復元の共通処理](storage-policy.md)参照。10群594チェック合格。巻き戻し失敗・競合を含む架空データの保存試験。


## C-07追加

[座標・コマンドコピー共通処理](copy-policy.md)参照。11群646チェック合格。

## C-08追加

media.test.cjsで30件追加、12群676チェック合格。画像URL・倍率境界・破損真偽値マップ・旧ID保護を検証。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47223590034。

## C-09追加

wynnbuilder.test.cjsで51件追加、13群727チェック合格。共有URLの保存、許可ホストとパス、空ハッシュ、危険な文字・不正形式を検証。B-06統合36件も合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47228740921。

## C-10追加

exploration.test.cjsで58件追加、14群785チェック合格。台帳・座標・進捗対象の重複・異常値・ルート連続性・表示位置を検証。B-06統合36件も合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47231774010。

## C-11追加

changelog.test.cjsで56件追加、15群841チェック合格。3桁版・日付・明示分類・複合条件・異常/重複履歴・原本とトップ最新5件を検証。B-06統合36件も合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47240661238。

## D-01追加

guide-topics.test.cjsで36件追加、16群877チェック合格。確定88項目の一致・記事メタデータ・準備チェックID・リンク存在・日英参考語検索・件数検査。B-06統合36件合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47243116758。

## D-02追加

class-builds.test.cjsで42件追加、17群919チェック合格。職業5・アーキタイプ15の確定見出し、6育成区分・18用途、架空参照の絞り込み・Mythic・部位・版・必要レベル・前提・SP/AP不足を検証。B-06統合36件合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47246610199。

## D-03追加

leveling-tools.test.cjsで42件追加、18群961チェック合格。147項目、残りXP・XP/h・推定時間・連続区間、同条件順位・同率・計測区分、架空狩場の範囲・出典付き座標を検証。B-06統合36件合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47248116466。

## D-04追加

quest-integration.test.cjsで32件追加、19群993チェック合格。241項目の一致、優先度書式・数値順、架空記事隔離、アンカー・分岐ID・ネタバレ・座標書式検査。B-06統合36件合格。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47251860565。
