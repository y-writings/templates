# テンプレート同期の実証手順

[Templates sync pilot](../.github/workflows/templates-sync-pilot.yaml) は、
`y-writings/pr-title-action` の `sync/templates` から `main` に向けて
同期 PR を 1 件作成します。実証は PR の確認で終了します。
起動は手動のみで、レビューの中継や自動マージは行いません。

**実行には手順 4 の承認が必要です。** コードのマージと環境の準備が済んでも、
承認を得るまでは起動しないでください。PR の作成で配布先の CI が動く場合があります。

## 1. 同期する内容を確認する

実行コードは保護された templates の `main` から読み込みます。
[同期スクリプト](../scripts/sync_pilot.py) と workflow をレビューし、
実行する `main` の SHA を記録してください。配布するファイルは次の固定版から取得します。

- 配布元 templates `e2b3535beb2cf83c8c4af193ec58a6bb40b2831b`
- 前回の状態を再現する合成基準 `5e2dff45e3cf0ffd2c7a6b7da9aa15431c45ca5c`
- Driftline `4b73c1eeac1e2693379c031dcd30f270c3173791`
- 配布先 main `2d564de814e23395f2cd262b0676b6611a51e1cf`

配布元と合成基準の両方を取得できることを確認します。
更新対象は次の 7 ファイルと、適用記録 `.driftline/applied.json` です。

- `.github/workflows/00-semantic-pr-check.yaml` でタイトル検査を切り替える
- `.github/workflows/00-comment-approve.yaml` で承認用トークンの発行処理を更新する
- `.github/workflows/00-security-scan.yaml` で checkout を更新する
- `.github/workflows/pr-diff-statistics.yml` で差分集計の参照先を更新する
- `.pinact.yaml` に固定する参照を追加する
- `.mise/config.baseline.toml` の更新コマンドを修正する
- `CONTRIBUTING.md` にタイトルの規約を反映する

## 2. GitHub App の範囲を確認する

インストール設定で、配布先だけが選択され、停止や保留中の変更がないことを確認します。
権限の上限は Contents、Workflows、Pull requests の書き込みと Metadata の読み取りです。
同期ブランチへの第三者の書き込みを制限し、保護規則の迂回は許可しません。

実行時は読み取り、ブランチ作成、PR 作成の用途ごとに配布先限定のトークンを発行します。
トークンから見える一覧だけでは、インストール先がほかにもあるかどうかは分かりません。
中央の `GITHUB_TOKEN` は読み取り専用です。

## 3. 実行環境を確認する

管理担当者は [gh-terraform の環境管理手順][terraform] に沿って、
1Password から変数と秘密鍵を読み込み、ローカルの Terraform で plan を確認します。
承認された変更だけを apply し、templates の Environment
`templates-sync-pilot` に反映されたことを確認してください。
設定の変更中は実証の起動や承認を避けます。

[terraform]: https://github.com/y-writings/gh-terraform/pull/95

次の 4 つは Environment の変数です。実行時にスクリプトが各変数を
コードに固定した期待値と照合し、未設定または不一致なら同期を止めます。

- `TEMPLATES_SYNC_APP_ID`
- `TEMPLATES_SYNC_INSTALLATION_ID`
- `TEMPLATES_SYNC_BOT_ID`
- `TEMPLATES_SYNC_TARGET_REPOSITORY_ID`

秘密鍵は Environment の secret `TEMPLATES_SYNC_APP_PRIVATE_KEY` で渡します。
空の場合も同期は始まりません。ログや成果物に鍵を残さないでください。
実行時には設定の出所を判別できないため、組織やリポジトリに同名の変数や
secret を置かないでください。

保護設定も確認します。

- Required reviewers は起動を許可されたアカウント 1 件に限定する。
  自己承認が禁止されている場合はここで停止し、独立した承認者を設定できるよう
  コードと運用を再検討する。
- Selected branches and tags は Branch の `main` だけを許可する。
- 管理者による保護規則の迂回を許可しない。

## 4. 実行の承認を得て起動する

1. 記録した実行コードの SHA、固定版、更新対象を提示し、実証の承認を得ます。
2. templates の Actions で **Templates sync pilot** を開き、
   **Run workflow** で `main` を選びます。
   確認欄に `pr-title-action@2d564de` を入力して起動します。
3. 環境を使わない preflight が、環境の存在、必須承認者、ブランチ制限を確認します。
   設定を取得できない場合やブランチの種別が不明な場合も停止します。
4. Environment の承認画面で実行 SHA が記録と一致することを確かめて承認します。
   事前検査後に環境が削除されると GitHub が空の環境を作成する場合があるため、
   後続のジョブでも設定を再確認します。

## 5. 結果を照合する

Driftline が隔離した作業領域で計画、更新、再計画を行います。
スクリプトは差分と Git ツリー全体を検査し、次の結果と一致した場合だけ
同期ブランチの作成に進みます。

- Git ツリー `bdbf3ac3d3e36d861575fa639624e9461628a8fd`
- PR の head `78d7345b8e3f441165a1ca193c0654d931419e50`

変更がなければ書き込みません。同じ App が作成した、base と head が一致する
競合のない既存 PR は再利用します。実行 URL、各 SHA、PR 番号または停止理由を
記録してください。コミット日時は再現性のため固定しているので、実行日時は
Actions で確認します。

### 中断した場合

外部からの変更、対応する PR がないブランチ、閉じた PR、競合、API エラーを
検出したら、追加の書き込みを止めます。途中で作成したブランチや PR は残るため、
削除や上書きをせず、配布先の状態を確認してください。再試行には改めて承認を得て、
新しい手動実行を開始します。固定版を替える場合は別の PR でレビューを受けます。

通常は処理終了時に各トークンを失効させます。強制終了で失効処理が完了しなかった
場合は発行履歴を確認します。漏えいが疑われる場合は App のインストールを停止し、
トークンと鍵を失効させて影響を調べます。

関連資料は [同期の設計案](templates-sync-design.md) を参照してください。
