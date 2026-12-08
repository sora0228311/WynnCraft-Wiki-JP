# P-01-04 全40種DB登録対象（隔離検証候補）

2026-12-08。G-03、正式リリース基準、B-01〜05、E-01、P-01-02/03に照合。40種の既存定義から全538項目（必須335・任意203）、known必須、型付き参照先、出典候補、API候補を管理台帳に展開。既存スキーマ・保存データは変更しない。

| 仕様番号 | 種別 | 必須 | 任意 | API候補 |
|---|---|---:|---:|---|
| 15 | classes | 6 | 6 | class-list |
| 16 | archetypes | 7 | 6 | ability-tree |
| 17 | abilities | 10 | 6 | ability-tree |
| 18 | weapons | 11 | 9 | items |
| 19 | armour | 11 | 6 | items |
| 20 | accessories | 11 | 6 | items |
| 21 | other-items | 6 | 5 | items |
| 22 | mythic-items | 2 | 3 | items |
| 23 | item-sets | 2 | 2 | sets |
| 24 | powders | 7 | 6 | 手動・未確認 |
| 25 | tomes-aspects | 6 | 5 | items, aspects |
| 26 | crafted-items | 10 | 6 | 手動・未確認 |
| 27 | builds | 11 | 5 | 手動・未確認 |
| 28 | leveling-spots | 6 | 11 | 手動・未確認 |
| 29 | experience | 4 | 2 | 手動・未確認 |
| 30 | quests | 14 | 5 | quest-count |
| 31 | npcs | 3 | 4 | 手動・未確認 |
| 32 | mobs | 9 | 4 | 手動・未確認 |
| 33 | bosses | 12 | 8 | 手動・未確認 |
| 34 | dungeons | 14 | 5 | 手動・未確認 |
| 35 | raids | 14 | 5 | raids |
| 36 | rewards-drops | 7 | 5 | loot-pools |
| 37 | professions | 6 | 4 | 手動・未確認 |
| 38 | gathering-spots | 11 | 5 | nodes |
| 39 | materials-ingredients | 7 | 5 | items |
| 40 | crafting-recipes | 9 | 7 | recipes |
| 41 | gathering-tools | 8 | 6 | items |
| 42 | regions-towns | 7 | 8 | markers |
| 43 | transportation | 8 | 6 | 手動・未確認 |
| 44 | discoveries | 8 | 3 | 手動・未確認 |
| 45 | secret-discoveries | 10 | 3 | 手動・未確認 |
| 46 | loot-chests | 7 | 5 | 手動・未確認 |
| 47 | lootruns | 11 | 6 | camps |
| 48 | world-events | 9 | 6 | events |
| 49 | guilds | 10 | 3 | guild-list |
| 50 | guild-wars | 12 | 5 | territories |
| 51 | guild-raids | 12 | 6 | 手動・未確認 |
| 52 | market-prices | 8 | 3 | 手動・未確認 |
| 53 | game-changes | 6 | 2 | news |
| 54 | translations | 3 | 0 | 手動・未確認 |

全種別の対象ID・候補件数・承認済みID・母数はnull。登録済み0は現状の観測値であり対象総数ではない。実在IDを作成・推測しない。B-02のUUID v4とB-04のMythic元装備索引を維持。相場の観測日時・価格区分、翻訳の分類・文脈を区別。必須フィールド存在とknown必須を区別する。出典候補はAGENTS.mdの15種から選んだ調査案（個別の適合・信頼性・利用許諾は未確定）。一般の公式Wiki・実測を共通候補とし、APIマッピングはE-01をそのまま保持。APIの総数・プレビューは個別事実や完全性を保証しない。関連参照先の候補は型の許容関係であり実在参照や制作依存順ではない。循環のある型関係はP-01-06で制作順・登録単位を別途検討。ギルドのプレイヤー名簿・個人情報・認証情報は対象外。ゲーム版候補2.2.6_1、正式対象版・全15許諾は保留。新規実データの登録、収集、公開、定期実行、自動承認なし。個別の候補ID・母数・ゲーム事実・出典・許諾・スキーマ意味適合は後続の別承認・検証で確定する。
