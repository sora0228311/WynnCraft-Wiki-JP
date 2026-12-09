# P-01-06 制作順序・依存関係（隔離検証合格）

2026-12-09。P-01-04/05を参照した保守的な型依存計画。実在レコード、記事ID、母数、実際の制作順・日程は未承認。必須フィールドの許容参照先をすべて候補辺とし、強連結成分は同一隔離単位。任意参照は別管理し、候補に含める時だけ個別確認。

|wave|グループ|DB型|
|---:|---|---|
|1|DB-G01|classes|
|1|DB-G06|other-items|
|1|DB-G09|powders|
|1|DB-G14|experience|
|1|DB-G17（循環）|professions、materials-ingredients、crafting-recipes、gathering-tools|
|1|DB-G19|regions-towns|
|1|DB-G23|translations|
|2|DB-G02（循環）|archetypes、abilities|
|2|DB-G03|weapons|
|2|DB-G04|armour|
|2|DB-G05|accessories|
|2|DB-G10|tomes-aspects|
|2|DB-G11|crafted-items|
|2|DB-G16|npcs|
|2|DB-G18|gathering-spots|
|3|DB-G07|mythic-items|
|3|DB-G08|item-sets|
|3|DB-G12|builds|
|3|DB-G15（循環）|quests、mobs、bosses、dungeons、raids、rewards-drops、discoveries、secret-discoveries、loot-chests、lootruns、world-events、guilds、guild-wars、guild-raids|
|3|DB-G21|market-prices|
|4|DB-G13|leveling-spots|
|4|DB-G20|transportation|
|5|DB-G22（循環）|game-changes|

記事65区分・140候補単位は production-order.json に依存グループ・優先順・ロック候補を展開。優先順はwave・確定区分順の案であり、予定日・工数・並列数の確定ではない。既存共有パスと概念重複は排他候補。未確定新規パスの本番書き込み不可。元HEAD・ハッシュ・B-05/B-06保護・リビジョン照合、競合停止、無断統合禁止。F-07独立保存・期待ハッシュ・容量・隔離復元・回帰・別承認の条件を維持。実運用バックアップ、実データ、攻略記事、本番反映、課金、権限、定期実行、自動承認なし。P-01-06は隔離CI合格。

## 検証・正式反映

2026-12-09 第1回隔離CI全53ステップ（セットアップ・後処理含む）成功、専用24テスト合格。全40種DB・23依存グループ・循環4・必須フィールドの参照候補193・5段階、65記事区分・140候補単位・6段階、共有パス5・概念重複7、競合停止・F-07バックアップ条件を整備。厳格ビルド・全回帰・公開ゲート合格。品質エラー0・警告0・未確認242、セキュリティ要確認11、実登録0、正式条件54未評価、公開差分0、公開tar263項目合格。検証コミット 2f6f2e6a25e688258b2bf8822daddf02e52ed508、実行 https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/48212266123、検証成果物16241142769（SHA256 95cf15a65de6346b5fd55d9073713b62202cccb30c496f39cf0b23ffea63d661）、公開候補16241128053（SHA256 3aaf5f484d364507e5b671bbf45a42d665b68e590e9f8d0e96d6f43e8bce7be5）。

P-01-06の完了は型レベルの保守的順序案・競合停止・バックアップ条件の構造検証を意味し、193辺は実レコード依存ではない。23グループと各waveは制作単位候補であり実工数・日程・並列数・個別ID・記事総数・主記事・統合分割は未確定。任意参照の整合は実候補で個別確認。実運用ロック機能・実運用独立バックアップ・長期保存・暗号化・Git履歴保存は未実施または未承認。正式対象版・全15種許諾・未確認242件維持。実データ登録・攻略記事公開・無断取得・課金・権限変更・定期実行・自動承認なし。

2026-12-09 管理台帳6/8、ver.0.146.0の本番CI結果はmain反映後に確認する。
