# templates 同期の設計案（VIS-579 / VIS-580）

**現在は保留。** この文書は設定や実行の許可を与えない。初回は
`y-writings/pr-title-action` への PR 作成までとし、自動マージは無効のままにする。
他の 13 件、定期実行、権限変更は対象外。

## [質問] 次の段階で何を承認するか

各行は未承認。先の段階への同意を後続の許可に流用しない。

<!-- markdownlint-disable MD013 -->

| 段階       | 判断してほしい事項                                                 | 進める条件                                            |
| ---------- | ------------------------------------------------------------------ | ----------------------------------------------------- |
| 初回基準   | 既存差分を配布元に合わせるか、配布元へ取り込むか、独自に残すか     | 削除候補と差分を個別確認し、基準 SHA とハッシュを確定 |
| App        | 所有者限定の非公開 App を新設し、下記の権限で 1 件だけに導入するか | 対象 ID、管理者、鍵の保管先、失効担当を確認           |
| PR 実証    | 保護した中央実行環境への鍵登録と手動の同期 PR 実証を許可するか     | 先行設定、固定版、許可パス、停止手順をレビュー        |
| 中継       | 配布先の既定ブランチで専用 App の依頼だけを追加許可するか          | ID 確定と中継経路・重複防止の試験                     |
| マージ実証 | CI 用の追加読み取り権限と、1 件限定の squash を認めるか            | 下記の異常系、必須承認、保護規則を確認                |
| 将来       | 対象追加、main push 連動、日次の復旧確認をそれぞれ認めるか         | 実証記録を確認し、対象ごとに再承認                    |

<!-- markdownlint-enable MD013 -->

## 初回の停止理由と解除手順

照合時の [templates main](https://github.com/y-writings/templates/tree/8a9a7454f5764703a1efd6485ac84ed32bfc5647)
と [配布先 main](https://github.com/y-writings/pr-title-action/tree/fe1313132b162d60a94eeec8d7f409b999b570c0)
を調査の参照点とする。いずれも前回適用版の証拠にはならない。

1. 中央の許可リストは所有者・リポジトリの数値 ID と完全名、base `main`、
   source `y-writings/templates`、ref `main`、Contract と manifest の版 2、
   承認済みキーと配置先を保持する。配布先 base の `.driftline/sync.toml` を
   前回の Contract と照合し、新旧 Contract 間の変更も別途審査する。
   未登録、移管、欠落、不一致なら停止し、自動で init しない。
2. VIS-577 の初回基準 SHA は未確定。14 件全体の削除候補 53 件と、
   実証先の Managed 差分 7 件は別に扱い、
   一括削除や上書きを許可しない。最新 base で再集計し、ローカル編集・欠落、
   Contract 離脱、想定外の配置を分ける。独自維持は管理範囲の見直しまで保留。
   `.github/pr-diff-groups.json` は存在し、タイトル設定も
   [先行 PR #7](https://github.com/y-writings/pr-title-action/pull/7) で
   `.github/pr-title.json` が `{}` として main に入った（既定ルール）。
   両設定を実際の base で各 action の仕様に照らし、
   有効になるまで semantic-pr を含む同期を止める。template は通常同期で補えない。
3. 履歴から信頼できる過去の source SHA を特定し、隔離コピーでその版に対して
   固定 plan と update を行う。Managed 全件、既定パス、所有関係、生成された
   gitignore 区画が完全一致し、初回差分が `.driftline/applied.json` だけなら
   別途人が確認して基準を記録する。一致しなければ個別に解消し再調査する。
   現状からのハッシュ捏造や最新 SHA の代入は禁止。

VIS-577 の隔離 plan では、初回導入時の配布先と一致した候補 `6a0329a` も、
現 base ではレビュー中継が異なり held。現 templates も 7 件不一致で held。
過去版を確定できない場合は、別途承認を得て候補に現行の中継を合わせた
参照用 source commit を作り、内容をレビューして完全一致を検証する案がある。
新しい基準として明記し、履歴上の適用版とは区別して取得可能な参照を保持する。

## 専用 App と信頼境界

配布先は Only select repositories で上記 1 件のみ。中央 templates には
インストールしない。App ID、Bot user ID、installation ID は発行前で未設定。
組織・アカウント権限、Webhook、ユーザー認可、保護規則の bypass は不要。
既存の承認 App は Contents read と Pull requests write で承認を担う。
中継用の既存 PAT とも分離し、どちらも拡張・転用しない。配布先への
書き込みに GITHUB_TOKEN は使わず、専用 App 自身による承認も禁止する。

<!-- markdownlint-disable MD013 -->

| Repository permission    | 上限と使う場面                                                       |
| ------------------------ | -------------------------------------------------------------------- |
| Metadata                 | read。対象の識別                                                     |
| Contents                 | read で照合、write で固定ブランチ更新。将来のマージにも write が必要 |
| Workflows                | write は許可済みの workflow ファイル変更時のみ要求                   |
| Pull requests            | read で照合、write で PR 作成・更新と依頼コメント                    |
| Checks / Commit statuses | 初期は不要。中央判定には別途 read を承認。読めなければ停止           |

<!-- markdownlint-enable MD013 -->

権限はパスやブランチを限定しない。鍵を扱えるのは templates の保護された
既定ブランチ上の審査済み workflow だけとする。初回は手動、実行 ref と
workflow SHA を最新の保護済み main と照合する。専用 Environment は main
限定・承認必須とし、workflow 変更も独立レビュー必須。App ID は変数、
秘密鍵はその Environment の secret に管理者が直接登録する案とする。
配布先や PR ジョブに鍵を渡さない。PR コード、外部入力のスクリプト、
未検証の成果物や共有キャッシュを特権ジョブで実行・復元しない。
依存 action も完全 SHA に固定する。

作業ごとに対象 installation を再確認し、repository_ids 1 件と必要な
permissions を明示して [installation token](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)
を発行する。応答の範囲・期限を照合し、過大・不明なら停止。最長 1 時間、
終了時に失効し、ログ、成果物、Git 設定に残さない。権限変更や鍵の更新時は
管理者が対象一覧・権限・実行履歴を突合する。漏えい疑い時は発行と配布を止め、
installation 停止、発行済み token の失効、鍵の無効化・交換と影響調査を行う。

## VIS-579 — 1 件を再実行しても PR を重複させない

- 実行開始時に保護済み templates main の完全な 40 桁 SHA を S として保存し、
  [Driftline #37](https://github.com/y-writings/driftline/tree/4b73c1eeac1e2693379c031dcd30f270c3173791)
  の `4b73c1eeac1e2693379c031dcd30f270c3173791` から作った同一バイナリを使う。
  配布先 base SHA を B とし、前回と今回の source を取得可能に保つ。
  manifest ref は変更せず、処理中に可変 ref を引き直して入力にしない。
- B の隔離コピーで `driftline plan --commit <S>` を実行し、
  終了値と stdout の JSON（status、commit、changes、保留時の reason）を照合する。

<!-- markdownlint-disable MD013 -->

| 終了値 / status | 判断                                                                      |
| --------------- | ------------------------------------------------------------------------- |
| 0 / unchanged   | 新規 push なし。残存 PR は別途整合確認                                    |
| 2 / safe        | 記録のみの変更もある。下記の独自検査に進む                                |
| 3 / held        | 提案を適用せず理由を記録                                                  |
| 1 / error       | stderr を秘匿処理して停止。JSON 不正、未知の値、成功時の SHA 不一致も停止 |

<!-- markdownlint-enable MD013 -->

safe でも remove、conflict、管理解除、モード変更、未承認の追加・再配置、
ローカル変更・削除、リンクやモードの異常を保留する。承認済み Managed、
生成区画、対応する manifest と適用記録だけを許す。固定
`driftline update --commit <S>` は再計画し、0 の applied / unchanged のみ許す。
3 は保留、1 は失敗。force や固定なしの更新は禁止。適用記録の source commit、
正規化 manifest の digest、Managed の SHA-256 を再照合し、生成区画外を含め
全差分を期待ツリーと比較する。再 plan が 0 / unchanged であることを確認する。

対象単位で排他し、同一 repo の `sync/templates` → `main` だけを扱う。
中央の保護された台帳に run、S、B、想定ツリー、作成予定 commit、PR 番号、
最後の head H と状態を記録する。初回はブランチも PR も未使用の場合だけ作成。
中断後は台帳と API が一致した段階から再開する。既存 PR は発行者、両 ref と
repo ID、H、全差分が前回記録と一致する 1 件だけを再利用する。同じツリーなら
push しない。更新は想定旧 H を検査し fast-forward に限定。base 変更は再計画し、
競合、第三者の追記、孤立ブランチ、複数 PR、履歴の巻き戻りは上書きせず保留する。
push 後も実 head と PR を再取得する。この段階ではマージしない。

## VIS-580 — レビュー中継と将来のマージ判定

[現行の中継](https://github.com/y-writings/templates/pull/112) は
`cursor[bot]` と固定 ID に一致する本人所有者のみを許す。
**専用 App からの中継は未実証。** まず別途レビューした変更を配布先の
既定ブランチに先行導入する。同期 PR 自身の変更で中継を有効化しない。
既存の Codex 連携と投稿権限を確認し、使えなければ停止する。

1. 作成・head 更新時に中央で repo ID、PR 番号、H を一意キーとして
   依頼を予約する。自動レビューなど別経路との重複を避ける。専用 App が
   `/codex-review` だけを新規投稿し、応答のコメント ID と H を記録する。
   既定ブランチの中継は中央の信頼できる予約との一致を確認する。
   登録前の到着は保留して照合を再試行し、PR 本文やラベルを台帳にしない。
2. 元の issue_comment.created と API の再取得結果で本文完全一致、未編集、
   投稿者 Bot の固定 user ID と発行 App ID、対象 repo、開いている非 draft PR、
   PR 作成者の同じ Bot ID と App 由来の作成記録、同一 repo の固定 head/base、
   最新 H をすべて確認する。ID 未設定、証拠不足、fork、通常 PR への App 依頼、
   なりすまし、編集・再送は無視する。既存経路にも同期 PR では同じ予約制約を課す。
3. 一度だけ予約を取得し、既存の中継経路で `@codex review` を投稿する。
   コメント自体は SHA を固定できないため前後で H を再取得する。送信結果不明なら
   再投稿せず履歴を照合する。H が変われば旧結果を無効化し、正規の新 head だけを
   再審査する。固定した Codex の発行者と H に結び付く完了証拠が必要。
   無応答、リアクションのみ、古いレビュー、単なる未解決数ゼロは合格にしない。

中央の保護済みジョブが直前に全ページを取得し、次をすべて再確認する。

- 最新 H の Codex 完了、未対応指摘・未解決スレッドなし。修正時は根拠を確認し、
  修正 commit を該当スレッドに返信して解決し、新 H のレビューを待つ。
- 必須 CI の名前と発行元を信頼済み設定と照合し、対象 SHA の最新実行が全件成功。
  必要な独立承認・CODEOWNERS 承認が有効で変更要求なし。保護規則が有効で、
  未取得、集計途中、skip、欠落、同名の別発行元はいずれも保留。
- PR の帰属と状態、S、B、H、全パス・内容・モードが再生成した結果と一致。
  最新 base を取り込み済みで競合なし。差分の省略や不明状態は保留。

別途マージ承認後のみ、最新 base への追随と必須チェック・承認をサーバー側でも
強制し、[squash merge API](https://docs.github.com/en/rest/pulls/pulls#merge-a-pull-request)
に `sha=H` を渡す。これは base を固定しないため、競合する更新を保護規則で
防げない場合は自動化しない。拒否や不一致時は再判定し、結果不明なら PR の
マージ状態と反映先 commit を確認するまで再送しない。

## 実証計画と保留からの復帰

<!-- markdownlint-disable MD013 -->

| 将来の試験                                                  | 期待結果                                                    |
| ----------------------------------------------------------- | ----------------------------------------------------------- |
| 承認済みの正常差分、同一入力の再実行、次の S                | PR 1 件、再 push なし、次版で同じ PR を更新。初期は未マージ |
| 未登録、manifest 不一致、基準なし、削除、ローカル変更、競合 | 初期化・上書き・マージなし                                  |
| 正規 App、同一イベント再送、偽装、別 PR                     | 正規の H に 1 回だけ中継。その他は投稿なし                  |
| レビュー後に H 変更、指摘あり、CI 失敗、承認失効、base 前進 | 旧判定でマージせず、原因解消後に再判定                      |
| 将来のマージ実証で全条件成立                                | 指定 H だけ squash し、反映先と適用記録を照合               |

<!-- markdownlint-enable MD013 -->

台帳に時刻、対象 ID、実行 URL、各 SHA、ツール版、判定理由、レビュー・CI の
参照先と再開条件を残す。秘密値や会話本文は残さない。対象単位で停止し、
運用担当が原因を解消してから最新 base と台帳を再取得し、同じ S で再計画する。
S を替える場合は別の実行として記録する。将来の段階展開でも他の対象は継続し、
日次確認は保留の再照合に限定する案とする。

権限の照合先は GitHub 公式の [ファイル更新](https://docs.github.com/en/rest/repos/contents#create-or-update-file-contents)、
[PR コメント](https://docs.github.com/en/rest/issues/comments#create-an-issue-comment)、
[Checks](https://docs.github.com/en/rest/checks/runs#list-check-runs-for-a-git-reference)、
[Commit statuses](https://docs.github.com/en/rest/commits/statuses#get-the-combined-status-for-a-specific-reference)。
