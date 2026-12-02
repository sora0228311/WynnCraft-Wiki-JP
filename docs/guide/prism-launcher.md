# Prism Launcherの導入方法

**最終更新日：2026年12月2日**  
**対応Wynncraftゲームバージョン：不明（未確認）**

!!! note "対応バージョン未確認"
    ゲームのアップデートにより情報が変わる場合があります。

**情報確認日：2026年12月2日**  
対象：Windows 10/11のPC、Minecraft Java Edition 1.21.11

Prism LauncherはMinecraftのバージョンやMOD構成をインスタンス単位で分けて管理できる無料のランチャー。Minecraft本体のライセンスは別途必要。

## 1. ダウンロード

公式配布先：[Prism Launcher Windows版](https://prismlauncher.org/download/windows/)

1. 公式ページを開く。
2. 一般的なIntel/AMD搭載の64bit PCなら x86-64 の Installer (.exe) を選ぶ。ARM搭載PCではARM64版を選ぶ。
3. ダウンロードしたインストーラーを実行する。
4. 画面の案内に従ってインストールする。
5. Prism Launcherを起動する。

Windows以外は[公式サイト](https://prismlauncher.org/)で対応OSの配布版を選ぶ。

## 2. 初回設定

1. 言語を日本語に設定する。
2. Javaの設定画面で自動検出とMojang Javaの自動ダウンロードが使える場合は有効にする。
3. 自動設定が利用できない場合はJava 21（64bit）を導入し、Minecraft 1.21.11のインスタンスに設定する。
4. 初期設定を完了する。

## 3. Microsoftアカウントの追加

1. ランチャー右上のアカウントメニューからアカウント管理を開く。
2. Microsoftアカウントの追加を選ぶ。
3. 画面に表示された認証手順に従い、Java Editionを所有するアカウントでサインインする。
4. 認証完了後、Prism Launcherでアカウントが選択されていることを確認する。

認証コード、パスワード、トークンは他人に共有しない。

## 4. Wynncraft Plusをインストールする

1. 上部の「インスタンスを追加（Add Instance）」を選択。
2. 左側の「Modrinth」を選ぶ。
3. 検索欄で Wynncraft Plus と検索する。
4. [配布ページ](https://modrinth.com/modpack/wynncraft-plus)と名称を照合し、Minecraft 1.21.11対応版を選ぶ。
5. OKを押してインスタンスを作成する。
6. ダウンロード完了後、インスタンスを選んで起動する。
7. Minecraftのマルチプレイ画面から play.wynncraft.com に接続する。

検索できない場合は配布ページから対応する .mrpack をダウンロードし、「インスタンスを追加」→「インポート（Import）」でファイルを選ぶ。

## 5. メモリ設定の目安

| PCの搭載RAM | 最大割当の開始目安 |
| --- | --- |
| 8GB | 3～4GB（3072～4096MB） |
| 16GB | 4～6GB（4096～6144MB） |
| 32GB以上 | 4～6GBから調整 |

これは本Wikiの初期設定案であり、パックの公式推奨値や動作保証ではない。インスタンスを右クリックし、編集→設定→Javaなどから調整できる。OSや他アプリ用のRAMを残し、不要に大きく割り当てない。

## 6. 個別MODを追加する

1. 対象インスタンスを右クリックして編集する。
2. MOD一覧を開き、MODのダウンロード機能からModrinthなどを選択する。
3. Minecraft 1.21.11、Fabric、依存MODの条件を確認して追加する。
4. 起動し、問題があれば直前に追加したMODを無効化する。

更新や追加の前にインスタンスをコピーしておくと復旧しやすい。

## 7. トラブル対処

| 症状 | 確認項目 |
| --- | --- |
| Javaのエラー | Java 21、自動検出、対象インスタンスの設定 |
| ログインできない | Java版所有アカウント、再認証、オンラインサービス状況 |
| 起動直後のクラッシュ | Fabric、MODの対応版、依存MOD、起動ログ |
| 動作が重い | 描画距離、シェーダー、メモリ割当、バックグラウンドアプリ |
| サーバーの見た目がおかしい | リソースパックの有効化 |

画面表示やメニュー名称はPrism Launcherのバージョン、OS、言語設定により異なる場合がある。

## 関連記事

- [Wynncraftの始め方](getting-started.md)
- [おすすめMODパック](modpacks.md)

## 参考資料

- [公式インストールガイド](https://prismlauncher.org/wiki/getting-started/installing-prismlauncher/)
- [公式Java設定ガイド](https://prismlauncher.org/wiki/getting-started/installing-java/)
- [公式MODパック導入ガイド](https://prismlauncher.org/wiki/getting-started/download-modpacks/)
- [公式MOD追加ガイド](https://prismlauncher.org/wiki/getting-started/download-mods/)
