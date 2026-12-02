# カテゴリー別データベース（B-04）

対象：AGENTS.md 11-5 Bの15～54、攻略9カテゴリー・11-4・11-5。照合対象コミット：3248e3789e4fc3ed051cffa2461620e0c86a9e9b。全40種別の共通構造に専用制約を加えた。確定仕様6,857項目とA-04未承認修正案12件は変更しない。

## 構成

- data/category-fields.psv：種別キー｜参照元AGENTS.md行番号または節｜必須facts｜任意facts。縦棒区切り、ヘッダーなし。スペース区切りで「項目名:型コード」。この定義から専用スキーマを生成する。
- data/schemas/categories/：40専用JSON Schema（Draft 2020-12、共通スキーマ1.0.0をallOfで継承）。機械生成物の手動編集は禁止。全538種別別項目（必須335、任意203）。共通項目は別集計。攻略記事の全掲載項目数・記事数ではない。
- data/datasets/：40種別の実データ用保存ファイル。全て空、実ゲーム情報0件。既存translations.jsonは変更しない。
- data/dataset-types.json：種別とスキーマ・保存ファイルの対応表。

| 種別 | 必須facts | 任意facts |
| --- | ---: | ---: |
| 職業データベース / classes | 6 | 6 |
| アーキタイプデータベース / archetypes | 7 | 6 |
| アビリティ・スキルデータベース / abilities | 10 | 6 |
| 武器データベース / weapons | 11 | 9 |
| 防具データベース / armour | 11 | 6 |
| アクセサリーデータベース / accessories | 11 | 6 |
| その他アイテムデータベース / other-items | 6 | 5 |
| Mythic装備データベース / mythic-items | 2 | 3 |
| セット装備データベース / item-sets | 2 | 2 |
| Powderデータベース / powders | 7 | 6 |
| Tome・Aspectデータベース / tomes-aspects | 6 | 5 |
| Crafted装備データベース / crafted-items | 10 | 6 |
| ビルドデータベース / builds | 11 | 5 |
| レベリング・狩場データベース / leveling-spots | 6 | 11 |
| 必要経験値データベース / experience | 4 | 2 |
| クエストデータベース / quests | 14 | 5 |
| NPCデータベース / npcs | 3 | 4 |
| モブデータベース / mobs | 9 | 4 |
| ボスデータベース / bosses | 12 | 8 |
| ダンジョンデータベース / dungeons | 14 | 5 |
| レイドデータベース / raids | 14 | 5 |
| 報酬・ドロップデータベース / rewards-drops | 7 | 5 |
| 生活スキルデータベース / professions | 6 | 4 |
| 採集場所データベース / gathering-spots | 11 | 5 |
| 素材・Ingredientsデータベース / materials-ingredients | 7 | 5 |
| クラフトレシピデータベース / crafting-recipes | 9 | 7 |
| 採集道具データベース / gathering-tools | 8 | 6 |
| 地域・街データベース / regions-towns | 7 | 8 |
| 移動手段データベース / transportation | 8 | 6 |
| Discoveriesデータベース / discoveries | 8 | 3 |
| Secret Discoveriesデータベース / secret-discoveries | 10 | 3 |
| Loot Chestデータベース / loot-chests | 7 | 5 |
| Lootrunデータベース / lootruns | 11 | 6 |
| ワールドイベントデータベース / world-events | 9 | 6 |
| ギルド関連データベース / guilds | 10 | 3 |
| Guild Warデータベース / guild-wars | 12 | 5 |
| Guild Raidデータベース / guild-raids | 12 | 6 |
| 取引相場データベース / market-prices | 8 | 3 |
| ゲームバージョン・変更履歴データベース / game-changes | 6 | 2 |
| 日英翻訳用語データベース / translations | 3 | 0 |

## 型コード

| コード | 型 |
| --- | --- |
| n / p | 非負整数 / 非負数 |
| s / percent | 1～5の整数評価 / 0～100の割合 |
| t / b | 空でない文字列 / 真偽値 |
| c / r | XYZ座標 / 最小・最大・任意の基礎値 |
| dt / url | 日時 / HTTP(S) URL |
| ls / coords | 文字列配列 / XYZ座標配列 |
| steps | 手順ID・説明・ネタバレフラグ・任意座標の配列 |
| metrics | 数値・範囲の共通factを持つ項目辞書（個別状態・根拠を保持） |
| @種別 / @種別* | 参照1件 / 参照の配列 |
| #種別 | item参照と正の整数quantityの配列 |
| category / priceKind | 翻訳分類 / 出品listing・成約transaction |
| ! | known必須（不明ならレコードの登録を保留） |

必須はフィールドの存在を意味し、原則としてunknown、unregistered、not_applicableをnullで記録できる。!は識別に必要な項目（Mythicの元装備、相場の対象・観測日時・価格区分、翻訳の分類・文脈）のみ。値は創作しない。knownの数値0やfalseは有効。複数の独立した統計値は別factとして記録する。秒・分・XP・エメラルドなどの単位は共通factのunitを使用する（単位の統一検査はB-05）。フィールド名は主要な構造化データ用の初期設計であり、全攻略掲載項目をJSON化したものではない。手動解説・画像・UI・計算式の実装は別管理。未定義factの追加は定義・スキーマ・テストを更新して行う。

## 関連参照

種別キー:UUID v4の規則を維持。@・#は許可された参照先種別とID接頭辞を制約する。itemsは武器・防具・アクセサリー・その他アイテム・Powder・Tome/Aspect・Crafted装備・素材/Ingredients・採集道具。equipmentは武器・防具・アクセサリー・Crafted装備。contentはクエスト・モブ・ボス・ダンジョン・レイド・Discoveries・Secret Discoveries・Loot Chest・Lootrun・ワールドイベント・ギルド・Guild War・Guild Raid・NPC。allは40種別。

Mythicは元装備への索引として扱い、同じ性能の二重登録はしない。通常装備の性能値、レアリティを創作しない。武器記事等の既存正本規則を変更しない。翻訳辞書のtranslation_ofは既存B-03の規則を維持。その他のreferencesはrelated（一般リンク）/translation（翻訳辞書）とし、具体的関係は型付きfactsを利用する。参照先実在確認・重複IDはB-02、辞書と対象の一致・承認保護はB-03。ネタバレフラグは表示・検索除外の基礎情報であり、公開データの秘匿を保証しない。実ゲームデータの公開は既存承認規則に従う。ギルドの個人情報・プレイヤー名簿・認証情報は登録しない。

## 生成とテスト

Node.js 20以降で `node scripts/data/generate-category-schemas.mjs`。スキーマのみ生成し、保存データを上書きしない。生成物の$refに使用する .invalid はオフライン識別用であり、外部サイトではない。Pythonのjsonschema 4.26.0およびreferencingでローカル共通スキーマをRegistryへ登録して解決する。

```sh
python -m pip install -r tests/data/requirements.txt
python tests/data/test_categories.py
```

2026年12月3日、Nodeでスキーマ生成、Python Draft 2020-12で3,601チェック合格。全40スキーマ・全40保存ファイル・全40正常fixture、必須335項目の欠落、538項目それぞれの型ラベル・値型、1,614状態ケース、参照接頭辞・数量・手順・関連種別等を検証した。テスト用レコードはメモリ内の架空データのみ。共通スキーマ・生成済みスキーマ・空保存ファイル・定義・生成コード・テストをGit blob SHAで照合してから反映する。スキーマ検証は参照先レコードの実在・実際の数値・翻訳の真偽・公開可否を保証しない。B-05で範囲の大小・単位・時間順序・種類別の意味的整合性・履歴・保護を統合検証し、B-06で記事反映を実装する。API・実ゲームデータ収集・CI定期実行・公開データ生成は今回行わない。
