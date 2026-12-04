# ブラウザE2Eテスト環境（F-02）

## 環境・実行手順

Python 3.12、Node.js 22、Git、Ubuntu 24.04を基準とする。Playwrightを1.56.0に固定し、対応ブラウザをインストールする。Ubuntu 26.04ではこのバージョンのブラウザインストールが失敗したため、CIでは24.04を明示する。

```sh
python -m pip install -r requirements.txt -r tests/data/requirements.txt -r tests/e2e/requirements.txt
python -m playwright install --with-deps chromium
work=$(mktemp -d)
python tests/e2e/run_e2e.py --output "$work/results"
node tests/run-unit.cjs
```

出力先は既存の親ディレクトリ配下の新規リポジトリ外パス。実行は直列。失敗時は非0終了。報告JSON、合格・不合格スクリーンショットを保存する。実行ログは標準出力にも記録する。ブラウザ版、日時（UTC）、OS、コミット、ビューポート、各シナリオの結果・経過時間・例外・通信遮断先、元ファイル一致を記録する。結果は公開サイトにコピーしない。GitHub Actionsでは一度限りの検証ブランチに結果アーカイブを保存した。恒久CIはF-05で整備する。

## 安全なテストサイト

prepare_site.py はリポジトリ外の一時コピーを作成し、40種別のデータをそのコピー内で初期化、架空8レコードを用意する。B-05検証とB-06 plan/stage、承認ハッシュ、MkDocs厳格ビルドを実行する。架空レコードの承認・出典はテストコピー内のみに存在するもので、実攻略データの承認ではない。架空のネタバレと内部出典情報の非公開を確認する。fixture.mdとテスト画像はそのコピーだけに配置する。公開マニフェストに既存公開レコードがある場合は安全に停止する（実データ公開後は別の清浄なテスト基準が必要）。本番ソースのdocs/data/management/mkdocs.ymlを実行前後にハッシュ比較する。

localhostの一時HTTPサーバー、ランダムポート、/WynnCraft-Wiki-JP/サブパスを使用。外部通信はブラウザのrouteで遮断し、サービスワーカーは無効。各シナリオは新規ブラウザコンテキスト。保存・クリップボードは架空値だけを使用する。外部WynnBuilderサイトやコマンドを実行しない。保存障害・JSONの404/空/形式不正/通信遮断はテスト内だけで注入する。

## 検証シナリオ（最終結果）

| シナリオ | 結果 |
| --- | --- |
| navigation（9カテゴリー・記事移動） | 合格 |
| public-search（日英・読み・別名・ID・条件・記事遷移） | 合格 |
| public-comparison（4件上限・同順位・昇降順・解除） | 合格 |
| legacy-comparison-charts（★1/未評価・単位不一致・3チャート） | 合格 |
| calculations（鑑定・周回、正常/範囲外/未入力/0） | 合格 |
| storage-persistence（保存・再読込・分離・リセット確認） | 合格 |
| storage-blocked（Wiki保存キー拒否） | 合格 |
| storage-corrupt（破損JSON・重複/未知ID） | 合格 |
| spoiler-image（表示状態保存・アンカー・拡大/Escape） | 合格 |
| clipboard（実Chromium座標/WynnBuilderコピー・拒否） | 合格 |
| public-json-errors（404・空・不正・通信障害・再試行） | 合格 |
| mobile-smoke（390×844模擬・検索/保存・横はみ出し） | 合格 |

2026年12月3日、F-02としてAGENTS.md 11-10 P（295～314）・Q（315～331）とB-01～C-02/F-01を照合。Playwright 1.56.0、Ubuntu 24.04、Python 3.12、Node.js 22で実Chromium 141.0.7390.37のE2E環境を構築。リポジトリ外の一時コピーで架空8レコード（職業1、武器6、クエスト1）と専用テスト記事・画像を生成、B-05検証/B-06承認・ステージ/厳格MkDocsビルドを通し、localhostの本番相当サブパスで配信。独立ブラウザコンテキスト、外部通信遮断、元docs/data/management/mkdocs.ymlハッシュ照合、テスト結果JSONとスクリーンショット保存。12シナリオ（PC 1440x900のナビ/横断検索/公開比較/既存比較・グラフ/鑑定・周回計算/保存維持/保存拒否/破損保存/ネタバレ・画像/座標・WynnBuilderコピー/公開JSON異常と再試行、390x844モバイル模擬の検索・保存・横はみ出し検査）合格。初回はUbuntu 26.04非対応でインストール失敗、24.04へ固定。B-05による架空レベル単位の不一致拒否を受け単位levelに修正。4件のテスト側問題（見出しアンカー、選択欄、ダイアログ識別、通信異常注入）を修正。実ブラウザで検索欄入力直後の結果リンククリックが、blur時のchangeによる再描画で失われる不具合を検出しpublic-search.jsのイベントを修正、クリックによる実記事遷移合格。最終12/12、元ファイル不変、スクリーンショット17枚、F-01回帰393、C-01回帰120、C-02回帰84チェック、厳格ビルド合格。検証コミット 5ccacc44f75f61037e308e4b24ff948155da1bc3、実行 https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47062000060、アーカイブf02-browser-results ID15698430079。15/50、必須15/41、F工程2/8。Firefox/WebKit実行、実端末、全機能・全画面・アクセシビリティ・実ゲーム値・公開Pages上でのブラウザ操作は未実施。現行テストサイト生成は公開マニフェスト空を前提とし、実データ公開後は清浄なテスト基準を用意する必要がある。F-05で恒久CI、F-08で端末別・アクセシビリティ、C-03以降で機能別の詳細検証。確定仕様、A-04未承認案、実データ、公開用ワークフロー、権限、定期実行は変更しない。

## 検証履歴

- [初回 OS非対応](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47060942415)
- [B-05単位不一致拒否](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47061052911)
- [初回ブラウザ8/12](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47061313680)
- [再検証11/12・検索遷移不具合](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47061664116)
- [最終合格・結果アーカイブ](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47062000060)

--browser firefox / webkitの選択肢は用意したが未実行。別途対象ブラウザをインストールする必要がある。クリップボード成功検証はChromium限定で、他エンジンは拒否パスを実行する設計。モバイルは模擬表示であり実機試験ではない。スクリーンショットは自動取得で、全画像の人による視覚評価は未実施。

## C-03追加

既存12シナリオにchart-boundaries・chart-themesを追加し、14/14合格。4画面幅×2テーマの実Chromium模擬表示、スクリーンショット28枚を記録。詳細は[チャート表示・検証](../unit/chart-policy.md)参照。F-02の記録は実施時点の履歴として維持する。


## C-04追加

calculator-inputsシナリオ追加、15/15合格、スクリーンショット30枚。対象計算機の代表操作と異常入力を確認。[計算機共通入力・検証](../unit/calculation-policy.md)参照。


## C-05追加

checklist-bulk/checklist-compatibilityシナリオ追加、17/17合格、画像34枚。5用途の共通書式、旧改訂、破損保存、他キー、別タブを検証。完全同時書込の原子性・容量・復元は未検証。詳細: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47076048197。


## C-06追加

backup-restore、restore-failure、storage-tabs、discovery-and-restartを追加。21/21、画像41枚。実ダウンロード/アップロード、模擬QuotaExceededError、永続プロファイル終了/再起動を確認。詳細は[ブラウザ保存・復元の共通処理](../unit/storage-policy.md)。


## C-07追加

copy-verified、copy-mobileを追加。23/23、画像45枚。実クリップボード読戻し、架空座標・構文、模擬権限拒否・APIなし、タッチ操作を検証。詳細は[座標・コマンドコピー共通処理](../unit/copy-policy.md)。

## C-08追加

media-desktop、media-mobileを追加し25/25合格、画像49枚。100～400%倍率、リセット、ESC・フォーカス、欠落画像・alt、個別ヒントと解答、保存再読込・破損値保護、タッチ44px、生成索引の秘密語3件除外と安全な対照語の残存を検証。PC1440×900・モバイル390×844の模擬Chromium。実機・タブレット・横画面・Firefox/WebKit・C-08固有の保存拒否/容量検証は未実施。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47223590034。

## C-09追加

builder-desktop、builder-touchを追加し27/27合格、画像55枚。架空共有URLのコピー読戻し、旧ホスト、無効リンク、クリック時再検証、模擬拒否・APIなし、キー操作、44pxタッチ領域、390×844/768×1024/844×390の表示を検証。B-06統合36件合格。外部の実ビルドへ遷移して成立を確認する試験ではない。実機・Firefox/WebKitは未実施。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47228740921。

## C-10追加

exploration-desktop、exploration-touchを追加。初回28/29は地域選択欄のラベル特定失敗、明示aria-labelを追加し29/29合格、画像61枚。架空台帳で座標・検索絞り込み・進捗互換・破損値保護・キーボード・タッチ・非表示地点のルート/凡例/詳細・生成索引の秘密語除外を検証。実ゲーム座標・地形・実機・Firefox/WebKitは未検証。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47231774010。

## C-11追加

changelog-desktop、changelog-touchを追加。初回はPython構文エラー、修正後31/31合格、画像68枚。実履歴115件と架空分類・不正/重複履歴、複合検索・詳細開閉・アンカー復帰・キー操作・タッチ画面を検証。実機・Firefox/WebKit未実施。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47240661238。

## D-01追加

guide-desktop、guide-touchを追加。33/33合格、画像74枚。5記事の検索・リセット・各4準備チェック・再読み込み・翻訳用語空データ・金策計算機入力欄、PC・タッチ3画面幅を検証。実ゲームデータ・実用語・実機・Firefox/WebKit未検証。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47243116758。

## D-02追加

class-build-desktop、class-build-touchを追加。初回33/35は職業選択欄のラベル特定失敗、明示aria-labelを追加し35/35合格、画像80枚。空の公開ビルド/アビリティ台帳、所属固定・区分/用途・リセット・比較空状態・タッチ3画面幅を検証。実ビルド・実機・Firefox/WebKit未検証。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47246610199。

## D-03追加

leveling-desktop、leveling-touchを追加。37/37合格、画像86枚。公開狩場空状態、架空入力の2区間計算、条件確認前後・計測区分混在の比較とグラフ、準備チェック保存・再読み込み、タッチ3画面幅を検証。実登録データ・実機・Firefox/WebKit未検証。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47248116466。

## D-04追加

quest-integrated-desktop、quest-integrated-touchを追加。初回37/39は画像ダイアログ指定競合、再検証38/39はヒント復元検査失敗。名前指定・実localStorage保存確認後再読込で39/39合格、画像92枚。架空一覧から個別記事への遷移、進捗分岐・保存・リセット、座標、画像拡大、ネタバレ、生成検索索引、本番ビルド混入防止、タッチ3画面幅を検証。実登録データ・実機・Firefox/WebKit未検証。実行: https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47251860565。
