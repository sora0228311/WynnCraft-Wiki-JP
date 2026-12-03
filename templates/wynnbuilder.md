# WynnBuilder掲載テンプレート（編集用）

全ビルドに以下の書式を適用する。確認済みの実際のURLで置き換えたリンクのみ公開する。リンクに付与した wynnbuilder-link クラスによりコピー用ボタンが追加される。

```markdown
[WynnBuilderを開く](確認済みの実際のHTTPSのURL){ .md-button .md-button--primary .wynnbuilder-link }
```

Wiki内に武器・防具・アクセサリー・Powder・スキルポイントの構成を掲載し、実際のツリーと一致するアビリティツリー画像を添付する（出典・確認日を明記）。

## 性能情報

| 項目 | 計算値・単位・条件 |
| --- | --- |
| 最大HP | 未記入 |
| EHP（実質耐久値） | 未記入 |
| 通常攻撃DPS | 未記入 |
| スペルダメージ | 未記入 |
| Mana Regen（マナ回復） | 未記入 |
| Mana Steal（マナ吸収） | 未記入 |
| 各スペルのMana消費量 | 未記入 |
| 移動速度 | 未記入 |
| 属性防御力 | 未記入 |

## 管理・検証

- [ ] WynnBuilderの対応Wynncraftゲームバージョン・確認日を記載
- [ ] 装備条件を満たすことを確認
- [ ] アビリティツリーの取得条件を確認
- [ ] 装備の鑑定値・バフ・計算条件を明記
- [ ] リンク先とWikiの装備構成を一致させる
- [ ] アップデート後に再検証する
- [ ] 旧バージョンの情報であると確認できた場合は警告を表示する

計算結果とゲーム内実測値は区別する。未確認値は推測しない。古いビルドの警告・再検証は編集時に管理する。

全ビルドで `templates/build-rating.md` の5段階評価・比較表・レーダーチャートの書式を併用する。

## C-09 リンク確認・公開前チェック

- 接続先は `https://wynnbuilder.github.io/builder/` または `https://hppeng-wynn.github.io/builder/`（末尾スラッシュなしも可）。実際に共有されたビルドのハッシュを保持する。任意の外部ホスト、短縮URL、別機能のページ、空のハッシュ、未知のクエリをそのまま公開しない。
- URLの形式検査とビルドの有効性検査は別。任意の `?v=数字` はWynnBuilder側の識別子であり、Wynncraftゲーム版と同一視しない。
- 共有URLを実際に開き、読み込み失敗・データ版選択・警告・装備欄の内容を確認。確認日と対応ゲーム版を記録する。
- 武器・防具4部位・指輪2枠・ブレスレット・ネックレス・Powder・Tome/Aspect等の使用条件、レベル、必要SPと装備順、アビリティポイント・前提・排他条件をWikiの表と照合する。
- 未確認・参照切れ・不一致の場合は公開用のリンクマーカーを付けず、既存リンクの再確認待ちは `data-verification="unverified"` 等の明示状態で無効化する。URLが安全な形式でもビルド成立・現行性を自動証明しない。
- 旧情報は既存の警告を表示し、確認済みの歴史的ビルドとして区別する。リンク先へのバックグラウンド通信・自動デコード・ゲーム内実測の推定は行わない。

接続先確認（2026年12月4日）：[WynnBuilder現行接続先](https://wynnbuilder.github.io/builder/)・[旧接続先](https://hppeng-wynn.github.io/builder/)・[開発リポジトリ](https://github.com/wynnbuilder/wynnbuilder.github.io)・[開発者の公開スレッド](https://forums.wynncraft.com/threads/wynnbuilder-release-thread-now-updated-to-2-0-3.281438/)。
