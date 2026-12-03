# データ検証・差分・履歴管理（B-05）

AGENTS.md 11-5 F/G/J/K/L・B-01～B-04に対応。対象コミット 957b2724d2db2471254c6806f3aa4a3e7dbbede8。実データ・確定仕様・A-04未承認案は変更しない。

## 検証と差分
- 全40ファイルの専用/共通スキーマをオフラインPython標準検証器で検証し、B-02のID・参照、B-03の翻訳整合性を順に実行する。
- 数値範囲、出典ID、日時順序、明示保護パス、手順ID重複、単位、クエスト/アビリティの前提循環、職業/ビルド/装備条件、セット相互参照、Mythic索引、採集ノード数、製作スキル、相場の価格範囲・観測時刻・サンプル数を追加検査。
- database-review.mjsのunitsを初期単位辞書とし、既知の該当数値はlevel、point、mana、s、min、XP、XP/h、emerald、emerald/h、%、personを使用。未確認はnull。基礎値の範囲外と装備要求スキルポイントの不足候補は警告（ゲーム計算式や補正未検証）。全ゲーム値・全計算式・全単位語彙の正しさは保証しない。
- 旧新の追加・変更・消失とフィールド単位の前後値（欠落とnullを区別）、レコード/データセット改訂番号、更新理由・取得元を比較。取得失敗・部分取得、削除候補、既知値消失、単位変更、保護違反は適用停止。
- 手動由来レコードは全体（改訂と更新日時を除く）、手動/実測fact、mixedの出典・由来、明示protectedFields（ドット区切りの既存パス）、承認済みnamesを保護。B-03の承認済み辞書の比較を追加。保護解除・削除・種別移動は通常更新では拒否し、別途承認と専用移行処理を必要とする。

## ローカル作業領域
Node.js 20以降とPython（tests/data/requirements.txt）。WIKI_PYTHONで実行ファイルを指定。以下は手動操作。作業領域・候補・承認ファイルは公開リポジトリ外で管理し、個人情報・認証情報を保存しない。

```sh
python -m pip install -r tests/data/requirements.txt
node scripts/data/database-workspace.mjs validate data/datasets
node scripts/data/database-workspace.mjs init ../wiki-data-work data/datasets
node scripts/data/database-workspace.mjs plan ../wiki-data-work ../candidate ../metadata.json
node scripts/data/database-workspace.mjs apply ../wiki-data-work ../candidate ../metadata.json ../approval.json
node scripts/data/database-workspace.mjs history ../wiki-data-work
node scripts/data/database-workspace.mjs snapshot ../wiki-data-work <digest>
```

metadata.jsonは acquisitionStatus（complete/partial/failed）、source（取得元）、reason（理由）、maxChanges（今回承認された正整数件数上限）を必須とする。固定しきい値は未承認なので設定しない。候補は全40ファイルの完全スナップショット。planのbaseDigest、candidateDigest、reviewDigestを実際の承認後にapproval.jsonへ記録し、evidence（承認根拠）を添える。承認の真正性は運営者が確認する。applyは再検証と承認ハッシュ一致を要求し、警告も承認前に確認する。実ゲームデータ用game_data以外は適用しない。GitHubやdocsのデータを直接更新しない。

排他ロックとSHA-256、旧状態全体の保存、差分・承認根拠の履歴、ハッシュ連鎖・過去ID再利用検査、一時ファイルのfsync・読戻し・renameによる単一ファイル置換を実装。置換前のエラーでは旧状態を保持する設計。異常終了によるロック残存は実行停止を確認して手動対応する。snapshotで旧状態を取り出せるが、直接巻き戻す操作は提供せず復元候補として扱う。完全な電源断耐久性、独立バックアップ、保持期間・容量監視、承認済み削除/移行専用処理は未実装。自動公開・定期実行は行わない。

## 検証
既存B-02/B-03実コードを読み込み、ChatGPT JavaScript環境で純粋ロジック78ケース合格。架空レコード・翻訳辞書の空形式を複製した40種別を使用し、標準スキーマ検証結果の受け渡しはスタブで検査。非空fixtureは個別スキーマ検証を実行していない。Node/Pythonプロセス連携、CLIファイルI/O、実際のrename失敗・復元試験は未実施。B-04の3,601チェックは既存実績で今回再実行していない。B-05は実装済み・追加検証待ちとする。

```sh
node tests/data/test_database_review.mjs
python tests/data/test_categories.py
```

### ver.0.102.0 追加検証（2026年12月3日）

2026年12月3日、B-05追加検証として、日時・URI形式の任意依存関係不足により不正日時を通過させる不具合を確認し、rfc3339-validator 0.1.4・rfc3986-validator 0.1.1を追加。形式検証器の欠落・無効時に停止する起動時検査を実装。検証専用ブランチのGitHub Actions（Ubuntu、Node.js 22、Python 3.12、jsonschema 4.26.0）で共通4テスト群（異常21ケース）、40種別3,601チェック、ID72・翻訳76・レビュー78ケース、Node/Python連携・CLI実ファイルI/O・障害復旧35統合ケースすべて合格。旧状態のバイト一致、fsync/rename例外注入時の保護・ロック/一時ファイル解放、手動ロック復旧、履歴破損検出、保存状態の復元・再検証を架空データで確認。検証コミット 549d1c37cd1c978442809e42c22c9088fd3538e2、実行 https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47033002019。B-05の完了条件を満たし10/50タスク、必須10/41完了。B-06へ進行可。実データ0件、実ゲーム値・電源断耐久性・独立バックアップ・承認済み削除/移行・全端末検証は未実施。検証専用ワークフローはmainに反映せず、定期実行・権限・公開用ワークフロー・既存確定仕様・A-04未承認案は変更しない。

再実行（手動）:

```sh
python -m pip install -r tests/data/requirements.txt
python tests/data/test_common.py
python tests/data/test_categories.py
node tests/data/test_id_integrity.mjs
node tests/data/test_translations.mjs
node tests/data/test_database_review.mjs
python tests/data/test_database_workspace.py
```

最初の実行（[失敗ログ](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47032851524)）で日時形式検証の欠落を発見し、依存関係を追加。修正後の[全テスト成功ログ](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47033002019)で確認した。以前の検証記録は当時の状態として保持する。障害復旧は例外注入・テスト用保存状態の復元であり、実際の電源断や独立バックアップからの復元を保証するものではない。
