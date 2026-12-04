# E-01 公式API調査・読み取り専用接続

確認日：2026-12-04（JST）。公式文書でv3を確認。最新掲載changelogは2026-05-14 v3.7.2。API版とゲーム版は別管理し、ゲーム版は未確認。旧v1/v2を利用しない。

## 出典

- https://docs.wynncraft.com/welcome （ベースURL、GETキャッシュ、バケット、エラー）
- https://docs.wynncraft.com/authentication （Bearer TOKEN/OAuth2、SESSIONは第三者用ではない）
- https://docs.wynncraft.com/privacy （アクセス規則・制限フィールド）
- https://docs.wynncraft.com/exceptions （エラー）
- https://docs.wynncraft.com/2026-05-14-v3-7-2 （レシピ・マップ・領土など）
- https://wynncraft.com/api-terms （本文抽出不能）、https://wynncraft-website.pages.dev/api-terms （検索で確認した2026-05-18改訂本文。公開運用前に正規サイトで再照合）
- https://beta.wynncraft.com/tos （2026-05-18改訂の検索結果）

## 制約

公式文書ではSHARED/PLAYER/GUILD/ITEMS/LEADERBOARDS/MAP各バケットにつきゲスト50回/分、認証120回/分。これは許容上限であり取得目標ではない。トークン複数化・OAuth権限の流用・アクセス制限回避は禁止。ユーザー関連データは後日のプライバシー変更に従い表示停止・削除/匿名化が必要になるため、本工程では一切取得/保存しない。再配布許諾は未確認。API応答・画像・HTML・個人情報・秘密を公開しない。規約本文の正規URL再確認および運営者承認まで自動取得・再配布を開始しない。

## 実装

scripts/data/wynn-api.mjs は固定HTTPS GET /v3/classes のみ。認証・ユーザー指定URL・任意パラメータ・リダイレクト・全件取得・書き込みなし。既定はネットワーク無効、明示的な --live-check で1回の疎通を実行。タイムアウト8秒、応答上限256KiB、JSON形状検査、本文非出力。成功時の内部メモリキャッシュはCache-Controlの正のmax-ageを最大1時間に制限（no-cache/no-store/private/USERは保存なし）。429/401/403/300は停止し、通信障害や5xxでも実接続は再試行0回（負荷を抑える設計）。同一インスタンスは成功キャッシュを除き2回目の外部リクエストを拒否。HTTPエラーや異常なJSONを成功/削除とみなさない。ログは固定状態コード・取得時刻・固定URL・安全な件数のみ。秘密を受け取らず、本文やユーザー情報は保持・出力しない。項目別データ変換、永続キャッシュ、ページ巡回、差分・自動反映、認証利用は別承認・別工程。

管理用 api-endpoints.json に全40種類の候補対応・出典・未確認を記録。候補は取得できることを保証せず、未対応と断定しない。公式文書のサンプルは実データではない。疎通確認は職業一覧だけを対象とし、他のendpointは文書確認に留める。未確認のエンドポイントpathは実行可能な一覧に入れない。ページ分割は仕様調査のみ。既存B-05/B-06/F-02の承認・隔離公開を回避しない。
