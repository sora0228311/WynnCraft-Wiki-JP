# クエストのネタバレ対策テンプレート（編集用）

## 基本方針

記事冒頭に注意文を配置する。クエスト名、必要レベル等のネタバレを含まない基本情報と概要は常に表示する。開始条件自体に重大なネタバレがある場合は安全な概要だけを表示し、詳細を折りたたむ。

```html
<div class="quest-spoiler-notice">
  <p><strong>ネタバレ注意：</strong>詳細攻略・謎解きの解答・ストーリーの核心を含みます。必要な項目だけ開いてください。</p>
</div>
```

## 折りたたみの共通書式

ストーリーの核心、結末、重要人物・ボスの正体と外見、詳細攻略手順、ギミック・パズル解答、ボス攻略、ネタバレ画像・報酬情報を初期状態で閉じる。次のHTML/Markdown書式を使い、各IDを記事内で一意の中立的な文字列にする。open属性を付けない。

```html
<details class="quest-spoiler" id="step-1-detail" data-search-exclude markdown="1">
<summary>Step 1 の詳細攻略（ネタバレ）</summary>

確認済みの詳細攻略をここに記載する。

</details>
```

簡易一覧からのステップジャンプは中立的なリンク名・アンカーを使用する。詳細欄内部へのリンクを明示的にクリックした場合は対象の折りたたみを開く。目次・見出し・画像ファイル名・リンク文言・alt・一覧分類に重大なネタバレを出さない。画像は折りたたみ内に置く。JavaScriptが無効でもHTMLのdetailsで個別開閉できる。

## 段階的なヒント

```html
<details class="quest-spoiler" id="puzzle-1-hint-1" data-search-exclude markdown="1">
<summary>ヒント1（軽いヒント）</summary>

解答を直接示さないヒントを記載する。

</details>
<details class="quest-spoiler" id="puzzle-1-hint-2" data-search-exclude markdown="1">
<summary>ヒント2（具体的なヒント）</summary>

解き方につながるヒントを記載する。

</details>
<details class="quest-spoiler" id="puzzle-1-answer" data-search-exclude markdown="1">
<summary>最終解答（ネタバレ）</summary>

確認済みの正解・解答図を記載する。

</details>
```

ヒントを先に並べ、最終解答は独立して開けるようにする。ヒントの段数は必要に応じて調整する。個別開閉および一括表示・一括非表示の状態はページ単位・ブラウザ単位で保存する。端末間同期はしない。IDは意味が変わる改訂でのみ変更する。

## 検索・一覧の対策

Material for MkDocs の data-search-exclude を使用する。詳細欄を含む見出しにも必要に応じて { data-search-exclude } を指定する。公開前に生成された search/search_index.json で重大なネタバレが索引に含まれないことを確認する。必要なら記事全体を search.exclude: true で除外し、安全なクエスト一覧から案内する。クエスト一覧のタグ・報酬比較表にはネタバレのない分類・要約のみ記載する。公開HTML内の内容自体は閲覧可能であり、外部検索・ブラウザ内検索からの完全な秘匿は保証しない。

参考： https://squidfunk.github.io/mkdocs-material/setup/setting-up-site-search/#search-exclusion

C-08：既存のページ別真偽値マップを維持する。ID欠落・重複は保存対象外、破損値や書込拒否時は元の保存を変更せずページ内で切り替える。既存の進捗バックアップには含めない。隔離テストで生成索引を検査するが、実記事の重大なネタバレや目次・画像名・altの意味判定は公開前の編集者確認が必要。
