# 日英翻訳用語データベース（B-03）

AGENTS.md 11-5 E（95～106）および編集方針に対応する。共通JSON Schema 1.0.0とB-02のID規則は変更しない。data/datasets/translations.jsonは空の承認済みデータ用容器であり、未調査のゲーム用語は登録しない。

## レコード

共通形式の names.english（正式英語名）、names.japanese（日本語名）、names.japaneseStatus（official / reference / katakana / untranslated / unknown / not_applicable）、names.reading（読み仮名）、names.aliases（旧名・別名・検索用表記）を利用。未翻訳・未確認・対象外は日本語名null。公式日本語訳そのものの公式出典を確認し、英語名が公式だからといって翻訳を公式扱いしない。facts.translationEvidenceは訳語の根拠・sourceIds・確認日を記録。公式訳はbasis=officialかつ公式種別出典への参照が必要。出典内容の真偽は人による確認が必要。

facts.categoryはtranslations以外の39種別キー、facts.contextは同名異義語を区別する文脈（いずれもknown/text）。各用語にtranslations:UUID v4を付与。referencesのrelation=translation_ofで対象データIDを参照。未構築の対象には無理に参照を付けず、対象登録時に連携を承認する。同一対象への複数用語レコードは拒否。複数対象に同一用語を使う場合は分類とnamesが一致する場合に同一レコードから参照する。辞書と対象のnames不一致を検出するが、自動反映は行わない。

## 検索と保護

NFKC・大小文字・空白・カタカナ/ひらがなを検索時に正規化し、原文は保存する。英語・日本語・読み・別名・ID検索、分類・訳区分・承認状態による絞り込みに対応。分類・英語名・文脈の重複はエラー、同一レコード内の別名の表記揺れは警告。異義語の自動統合は禁止。displayNameは参考訳・カタカナ表記・未翻訳を明示する。

承認済み用語はprotectedFieldsにnamesを含める。旧新辞書をcompareTranslationProtectionで比較し、保護済みの名称・出典・根拠・承認・参照・保護設定等の変更および削除を拒否する。公式訳候補も例外にしない。変更案は別途承認し、変更前を保存した上で人が確認する。関数は読み取り専用であり、GitHubへの書き込み自体を技術的に禁止するものではない。現時点で承認済み変更を適用する専用処理・CI強制・記事への自動反映は未実装。

## 検証

Node.js 20以降で `node tests/data/test_translations.mjs`。既存の共通スキーマ検証とB-02整合性検証を先に行い、追加でvalidateTranslations、旧新比較でcompareTranslationProtectionを利用する。今回純粋JavaScriptロジック76ケースおよび空辞書を検証。Node.jsファイル入出力、実ゲーム用語の確認、記事連携は未実施。架空データはテスト内のみ使用。公開リポジトリに非公開の候補や個人情報を保存しない。既存確定仕様・A-04未承認案は変更しない。
