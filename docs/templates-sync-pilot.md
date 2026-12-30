# templates 同期の手動実証（VIS-579）

[設計案](templates-sync-design.md) の PR 作成段階だけを実装する。
この変更のマージは実行許可を含まない。実証には手順 4 の別承認が必要。
対象は y-writings/pr-title-action の 1 件。スケジュール、push 起動、
レビュー中継、自動マージはない。同期先では PR 作成等に伴い既存 CI が動き得る。

## 実行前の確認

1. 保護済み templates main の workflow と scripts をレビューし、
   実行する main SHA を記録する。配布データと実行コードの SHA は異なる。
   配布元と合成基準の両方を取得可能に保つ。
2. 専用 App のインストール先が対象 1 件だけで停止・保留なしと本人が確認する。
   トークンから見える一覧は発行時に絞られるため、設定画面での確認も必要。
   上限は Contents、Workflows、Pull requests の write と Metadata read。
   保護規則の迂回は禁止。同期ブランチへの第三者の書き込みを制限する。
3. 別途承認後、templates の Environment `templates-sync-pilot` のみに
   以下を設定する。同名の組織・リポジトリ変数や secret は置かない。
   環境の設定担当者は変更中に実行や承認をしない。

   - Required reviewers は本人の User 1 件。Selected branches and tags は
     Branch の `main` だけ。管理者の保護回避を許可しない。
     起動者も本人に限定するため自己承認禁止の環境では実行できない。
     独立承認が必要な場合は別途担当者を決めてコードを再レビューする。
   - 変数は `TEMPLATES_SYNC_APP_ID`、`TEMPLATES_SYNC_INSTALLATION_ID`、
     `TEMPLATES_SYNC_BOT_ID`、`TEMPLATES_SYNC_TARGET_REPOSITORY_ID`。
     順に 6462482、199326777、375495902、1516506438 を照合する。
   - 秘密鍵は `TEMPLATES_SYNC_APP_PRIVATE_KEY`。本人が直接保管し、
     ログや成果物に残さない。鍵を扱えるのは保護した環境だけとする。

4. 本人が以下の固定差分と実行を承認した後だけ、Actions の
   Templates sync pilot で main を選び、確認欄に
   `pr-title-action@2d564de` を入力する。環境承認前に SHA を再確認する。

環境を参照しない preflight が存在・承認者・main 限定を確認する。
API が読めない場合や branch の種別が不明の場合も停止する。
確認と job 開始は原子的ではない。間に環境を削除すると GitHub が空の環境を
作成し得るので、後段でも再確認する。鍵や ID が空なら同期処理に入らない。
同名設定の由来は Actions の値だけから識別できない。

## 固定した差分

- templates `e2b3535beb2cf83c8c4af193ec58a6bb40b2831b`
- 合成基準 `5e2dff45e3cf0ffd2c7a6b7da9aa15431c45ca5c`
- Driftline `4b73c1eeac1e2693379c031dcd30f270c3173791`
- 対象 main `2d564de814e23395f2cd262b0676b6611a51e1cf`
- 期待ツリー `bdbf3ac3d3e36d861575fa639624e9461628a8fd`
- 期待 head `78d7345b8e3f441165a1ca193c0654d931419e50`

タイトル検査の移行、承認用 token 発行、スキャンの checkout、差分集計の
4 workflow と、pinact 設定、mise の更新コマンド、CONTRIBUTING のみ。
加えて適用記録を更新する。対象の manifest と全ファイルは base SHA で固定し、
plan、update、再 plan の後、全ツリーと再現可能な commit を照合する。
commit の日時は固定値で、実行日時は Actions の記録を参照する。

## 停止と再確認

中央の GITHUB_TOKEN は読み取りだけに使用。配布先は対象 ID に絞った
App token を照合用、ブランチ作成用、PR 作成用に分けて終了時に失効させる。
強制終了時には失効処理が走らない可能性がある。漏えい時は installation を
停止し、token と鍵を失効して履歴を調査する。

`sync/templates` は未作成の場合だけ作る。既存 PR は同じ App・base・head
かつ競合なしの場合だけ再利用する。外部変更、孤立ブランチ、閉じた PR、
API エラーでは追加書き込みを止める。作成と検証は原子的ではないため、
中断時はブランチや PR が残り得る。自動削除・上書きはしない。
実行 URL、各 SHA、PR 番号、停止理由を記録し、担当者が現状を確認する。
再試行は再承認後に新しい手動実行で行う。固定版を替える場合は別 PR とする。
