# 共通データベース基盤（B-01）

全40種類の管理対象を対象とした共通JSON Schema Draft 2020-12。スキーマ版は1.0.0で、Wiki版・Wynncraft版・Minecraft版とは独立。個別データの収集やAPI連携は未実施。B-04で全40種別の個別スキーマと空保存ファイルを整備した。

## 構成

- `data/schemas/common.schema.json`: 共通スキーマ。
- `data/dataset-types.json`: AGENTS.md 11-5 Bの15～54に対応する40種別。
- `tests/data/common.fixture.json`: 架空のテストデータ。攻略データではない。
- `tests/data/test_common.py`: Draft202012ValidatorとFormatCheckerによるテスト。
- `tests/data/requirements.txt`: テスト専用依存関係。既存MkDocs環境には変更を加えない。

## 共通構造

| フィールド | 役割 |
| --- | --- |
| schemaVersion / datasetType / datasetRevision | スキーマ版・管理種別・データセット改訂番号 |
| purpose / updatedAt / records | 用途・更新日時・レコード配列 |
| id / revision | 固有IDとレコード改訂番号（具体的なID規則はB-02） |
| names | 英語名・日本語名・訳区分・読み・別名 |
| gameVersion / minecraftVersion | ゲーム版と任意のクライアント版を分離 |
| createdAt / updatedAt / verifiedOn | 作成・編集日時と情報確認日を分離 |
| verificationStatus / lifecycle | 確認状態と現行・旧情報・未確認の区別 |
| origin / sources / approval | 取得方法・出典・承認記録 |
| facts | 型・単位・値・根拠・確認日を持つ項目辞書 |
| references / protectedFields / tags | 関連データ参照・手動編集保護対象の記録・分類 |

### 値の状態

| state | value | 意味 |
| --- | --- | --- |
| known | 型に合う非null値（0やfalseも可） | 値が確認または根拠付き推定されている |
| unknown | null | 未確認 |
| unregistered | null | 未登録 |
| not_applicable | null | 対象外 |

knownにはbasis（official / measured / estimated / derived / manual）、出典ID、確認日が必要。knownは公式確定値を意味しない。数値・単位・確認根拠を混同しない。整数・数値・文字列・真偽値・XYZ座標・範囲（min/max/任意base）・参照・配列・オブジェクトの9型。固定値は単一数値、変動値はrangeで扱える。配列・オブジェクト内部の個別項目の型はB-04で定義する。

日本語訳はofficial（公式）/ reference（参考訳）/ katakana（カタカナ）/ untranslated（未翻訳）/ unknown（未確認）/ not_applicable（対象外）。対応ゲーム版はknown / unknown / not_applicable。unknownを旧情報と断定しない。日時はタイムゾーンを含むISO形式、確認日は日付。情報の再調査なしにverifiedOnを更新しない。

## 保存・公開

data/はdocs/外にあり攻略サイトに自動掲載しないが、公開リポジトリ内なので非公開ではない。未承認の非公開データ・認証情報・個人情報は登録しない。game_data用途では承認状態と出典を必須とし、test_fixture出典を拒否する。承認記録の真正性・情報の品質・公開可否はスキーマのみでは保証できない。架空データはtests/data/に隔離。実際の公開は既存承認規則とB-06に従う。武器記事等の正本に関する既存仕様は変更しない（A-04修正候補は未承認）。

## テスト

リポジトリのルートで、必要に応じてテスト専用環境に依存関係を導入し、次を実行する。

```sh
python -m pip install -r tests/data/requirements.txt
python tests/data/test_common.py
```

Python 3とjsonschema 4.26.0で実施。40種別の共通構造、9値型、20異常ケース、空データセットを検証。標準スキーマ自体も検証した。テストはネットワークアクセスなし。まだ自動実行・公開ワークフローへ追加しない。

## 後続作業

B-02でIDの命名・重複・参照先の存在検査を実装済み（[ID管理規則](id-policy.md)参照。追加検証層、実データ未検証）。B-03で翻訳辞書基盤・検索・保護比較を実装済み（[翻訳管理規則](translation-policy.md)参照、実用語0件）。B-04で全40種別の専用スキーマ・空保存ファイルを構築済み（[カテゴリー別管理規則](category-policy.md)・category-fields.psv参照、実レコード未登録）、B-05で範囲min≤max・基礎値の条件・日付順序・種別固有の参照条件・単位・整合性・差分・履歴・上書き保護を検証し、B-06で記事への反映を整備する。protectedFieldsは保護対象の記録。B-03の翻訳保護比較は実装済みだが、一般データの上書き防止・更新処理への強制適用はB-05のローカル更新CLIで実装済み。改訂番号で変更を識別するが、旧版移行処理は未実装。公式API・ゲーム仕様・実際のデータの正確性は本テスト対象外。既存仕様は変更しない。

## B-05 データ更新レビュー

[更新・履歴管理規則](update-policy.md)参照。統合レビュー・保護比較・ローカル履歴を実装済み。標準スキーマ検証器との連携・CLIファイル操作・障害復旧を架空データで検証済み（35統合ケース合格）。実データ更新・自動公開は行わない。

## B-06 Wiki反映基盤

[公開候補生成・反映手順](publication-policy.md)参照。全40種別の公開候補一覧・個別記事・下流機能向け公開用JSON、管理ブロック保護と承認・差分・厳格ビルドを実装済み。架空データによる統合32ケース合格。実ゲームデータの登録・実際の攻略内容反映・専用UIとの接続・定期実行は未実施。

## C-01 公開用データ検索

[検索共通処理・運用手順](search-policy.md)参照。全40種別の公開用JSONと横断検索を連携し、既存11本の検索コードを共通化。120検索/DOMチェック、実生成JSON4チェック合格。実レコード登録・実ブラウザ検証は未実施。

## C-02 公開用データ比較

[比較・評価・ランキング共通処理](comparison-policy.md)参照。同条件・同単位、最大4件、5段階評価、同順位、公開用JSONの比較を実装。比較/DOM84＋実生成JSON4チェック合格。実ゲームデータの評価・比較条件の登録は未実施。文脈依存の順位付けは根拠不足時に保留。
