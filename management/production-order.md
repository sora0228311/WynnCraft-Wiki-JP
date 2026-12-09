# P-01-06 制作順序・依存関係（隔離検証候補）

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

記事65区分・140候補単位は production-order.json に依存グループ・優先順・ロック候補を展開。優先順はwave・確定区分順の案であり、予定日・工数・並列数の確定ではない。既存共有パスと概念重複は排他候補。未確定新規パスの本番書き込み不可。元HEAD・ハッシュ・B-05/B-06保護・リビジョン照合、競合停止、無断統合禁止。F-07独立保存・期待ハッシュ・容量・隔離復元・回帰・別承認の条件を維持。実運用バックアップ、実データ、攻略記事、本番反映、課金、権限、定期実行、自動承認なし。P-01-06は隔離CI合格まで未完了。
