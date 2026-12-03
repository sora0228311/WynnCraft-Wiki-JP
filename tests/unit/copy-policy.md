# 座標・コマンドコピー共通処理（C-07）

対象：AGENTS.md 11-10 I 161～167。クエスト等の座標、探索統合台帳、ギルドコマンドの既存書式を維持する。

## 入力・確認済み情報
- 座標コピーは X Y Z の順で符号付き十進整数3個。全軸はJavaScript安全整数、X/Zは既存探索マップの±30,000,000以内。Y固有のゲーム制限は推測しない。区切りを半角空白1個にし、整数文字列を保持する。0・負数は有効。小数、欠落、指数表記、範囲外、未確認の状態を拒否する。
- 既存の quest-coords と code.guild-command は編集者が確認済み値にだけ付ける掲載マーカー。任意の data-verification="verified" または "confirmed" を許可し、明示された他状態は除外する。コマンド一覧の第5列、地図のsource/checkedAt/gameVersionは空・未確認等の値を拒否する。出典の真偽や日付の正確性をプログラムが証明するわけではない。
- コマンドはスラッシュ開始の単一行、ASCIIのコマンド名、制御文字・不可視方向制御文字等を除外。引数・内部空白を維持し前後空白を除く。プレースホルダーは構文としてコピーするだけで実行可能とはみなさない。ゲーム接続、コマンド自動実行なし。
- クリック時にも現在値を検証する。確認済みの値がない場合は書き込まない。Clipboard APIの成功後に通知、拒否・未対応なら手動選択案内。処理中はボタンを無効化。WynnBuilderは既存機能を保持しC-09で詳細を検証する。

## 再現手順
```sh
node tests/run-unit.cjs
node --test tests/unit/copy.test.cjs
python -m pip install -r requirements.txt -r tests/data/requirements.txt -r tests/e2e/requirements.txt
python -m playwright install --with-deps chromium
work=$(mktemp -d)
python tests/e2e/run_e2e.py --output "$work/results"
```

2026年12月3日、C-07としてAGENTS.md 11-10 I（161～167）および確認済み座標・コマンドの既存掲載仕様とB-01～C-06/F-01/F-02を照合。copy-core.jsでquest-progress.js、guild-reference.js、exploration-hub.jsの検証・クリップボード操作を共通化。座標はX/Y/Zの順、符号付き十進整数・0、全軸安全整数、既存マップX/Z±30,000,000を検査。Yのゲーム固有高さ制限は推測しない。座標文字列の整数トークンを保ち区切りを半角空白に統一。欠落・小数・不正・範囲外・明示未確認値を拒否。従来の編集者確認済み掲載マーカーquest-coords/guild-commandを維持、明示data-verificationが未確認等なら除外。コマンドは第5列の確認情報の存在と単一行ASCIIコマンド名のスラッシュ開始構文、制御文字・不可視方向制御文字等の拒否を検査。前後空白を除き引数・内部空白を保持し、自動実行しない。探索マップは出典・確認日・ゲーム版の値と全XYZを検査。いずれも出典の実在・現行ゲーム事実の自動証明ではなく編集者確認が必要。クリック時の再検証、非対応/拒否時の手動コピー案内、処理中の連打防止、aria-live通知、キーボードフォーカス表示、タッチ時座標ボタン44px以上を実装。WynnBuilder URLコピーは既存を維持、C-09で詳細検証。新規単体52、全11群646、実Chromium E2E23/23（既存21＋PCと390x844タッチ模擬の2）、検索120、比較84、厳格MkDocs合格、元ソース不変、画像45枚。初回22/23は読み上げ用ラベルによるコマンドボタンの特定誤り、再検証22/23は隣接通知のセレクタ記法誤り。最終は実クリップボード読戻し、未確認・不正値の排除、動的変更の再検証、模擬NotAllowedError/Clipboard APIなし、タッチ操作合格。検証コミット 109aa980e212463c6b226192aad8bc7ddf655b12、実行 https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47094821978、アーカイブ15713038758。全20/50、必須20/41、C工程7/11。実機・Firefox/WebKit・実ゲームの座標/構文・ブラウザ権限UIの実拒否は未検証。架空値のみ使用、実データ、確定仕様、公開CI、権限、定期実行、A-04未承認案を変更しない。

[初回](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47094069423) ／ [再検証](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47094525092) ／ [最終合格](https://github.com/sora0228311/WynnCraft-Wiki-JP/actions/runs/47094821978)
