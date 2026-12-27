# 要求・形式仕様・実装検証の対応

## 出所と承認

- Issue: [#1 Markdown リンクの独立プレビュー](https://github.com/nejimakidoriiii/markdown-preview.nvim/issues/1)
- Issue `updatedAt`: `2026-12-26T17:54:02Z`
- 基準 HEAD: `a923f5fc5ba36a3b17e289dc35dc17f66d0548ee`。作業開始時のブランチは `personal`。
- 入力由来の要求と判断は、自由入力と利用者の回答から成立した共有理解を正本とする。Q12 で形式仕様と検証仕様の作成へ進む承認が記録されている。
- 新しい Issue の作成はその後に別途承認され、取得した #1 の内容、番号、URL、更新日時と同じ対象であることを照合した。Issue は公開済みの出所であり、Issue の記述から未承認の要求を追加していない。
- 初期入力にあった両エディタ必須条件は、承認済みの Debian と Ubuntu の Neovim 必須、Windows と Vim ベストエフォートへ変更済みである。
- 入力原文、会話ログ、Issue の取得データ本体は保存しない。

## 入口

- [確定要求 66 件と共通語彙](requirements.md)
- [4 形式の分類と不採用理由](classification.yaml)
- [必須の実装検証 VC-01 から VC-19](verification.md)
- [Gherkin の受入例](gherkin/links.feature)
- [Quint のページ管理](quint/pages.qnt)
- [Quint の本文取得と更新](quint/content.qnt)
- [Alloy の表示済みリンクと文書関係](alloy/documents.als)
- [PICT の更新設定と取得元の組み合わせ](pict/updates.pict)

Gherkin は 59 REQ、Quint は 29 REQ、Alloy は 5 REQ を選定した。Lean は 0 件。REQ-002 と REQ-061 から REQ-066 は対応範囲または検証工程の制約であり、製品の追加動作として形式化しないことを確認した。これらも必須検証への対応からは除外しない。

## trace matrix

各行の Gherkin セルは、そのファイル内の該当 REQ タグを持つシナリオ名を示す。Quint と Alloy は該当 REQ コメントが付いた定義を示す。`—` は分類が false の場合だけに使う。

「一致」は要求から決めた前提、操作、期待結果と定義が検査範囲内で一致する意味であり、実装試験の合格ではない。検証工程の行は本書と検証仕様で確認する。

| REQ-ID  | Gherkin                                                                   | Quint                                                                           | Alloy                                         | Lean | 必須検証                                                       | 判定           |
| ------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------- | ---- | -------------------------------------------------------------- | -------------- |
| REQ-001 | [必須 Linux 環境でリンク先を独立表示できる](gherkin/links.feature)        | —                                                                               | —                                             | —    | [VC-01](verification.md#vc-01-対応環境)                        | 一致           |
| REQ-002 | —                                                                         | —                                                                               | —                                             | —    | [VC-01](verification.md#vc-01-対応環境)                        | 範囲制約を確認 |
| REQ-003 | [実際の href だけを判定する](gherkin/links.feature)                       | —                                                                               | —                                             | —    | [VC-02](verification.md#vc-02-href-と非リンク)                 | 一致           |
| REQ-004 | [Markdown 拡張子の大小文字を区別しない](gherkin/links.feature)            | —                                                                               | —                                             | —    | [VC-02](verification.md#vc-02-href-と非リンク)                 | 一致           |
| REQ-005 | [アンカーだけなら同じページを移動する](gherkin/links.feature)             | —                                                                               | —                                             | —    | [VC-03](verification.md#vc-03-新機能に渡さないリンク)          | 一致           |
| REQ-006 | [外部リンクを従来のブラウザへ渡す](gherkin/links.feature)                 | —                                                                               | —                                             | —    | [VC-03](verification.md#vc-03-新機能に渡さないリンク)          | 一致           |
| REQ-007 | [対象外の URL と共有パスを変更しない](gherkin/links.feature)              | —                                                                               | —                                             | —    | [VC-03](verification.md#vc-03-新機能に渡さないリンク)          | 一致           |
| REQ-008 | [他のローカルファイルは 404 になる](gherkin/links.feature)                | —                                                                               | —                                             | —    | [VC-03](verification.md#vc-03-新機能に渡さないリンク)          | 一致           |
| REQ-009 | [デコード前にクエリとフラグメントを分離する](gherkin/links.feature)       | —                                                                               | —                                             | —    | [VC-04](verification.md#vc-04-url-分解と一度だけのデコード)    | 一致           |
| REQ-010 | [デコード前にクエリとフラグメントを分離する](gherkin/links.feature)       | —                                                                               | —                                             | —    | [VC-04](verification.md#vc-04-url-分解と一度だけのデコード)    | 一致           |
| REQ-011 | [パスを一度だけデコードする](gherkin/links.feature)                       | —                                                                               | —                                             | —    | [VC-04](verification.md#vc-04-url-分解と一度だけのデコード)    | 一致           |
| REQ-012 | [多段相対リンクを各リンク元文書から解決する](gherkin/links.feature)       | —                                                                               | —                                             | —    | [VC-05](verification.md#vc-05-文書を基準とするパス)            | 一致           |
| REQ-013 | [絶対パスにリンク元のディレクトリを付加しない](gherkin/links.feature)     | —                                                                               | —                                             | —    | [VC-05](verification.md#vc-05-文書を基準とするパス)            | 一致           |
| REQ-014 | [親ディレクトリへのリンクを許可する](gherkin/links.feature)               | —                                                                               | —                                             | —    | [VC-05](verification.md#vc-05-文書を基準とするパス)            | 一致           |
| REQ-015 | [作業ディレクトリで解決先と許可範囲が変わらない](gherkin/links.feature)   | —                                                                               | —                                             | —    | [VC-05](verification.md#vc-05-文書を基準とするパス)            | 一致           |
| REQ-016 | [パスと見出しの記号をコマンドとして実行しない](gherkin/links.feature)     | —                                                                               | —                                             | —    | [VC-06](verification.md#vc-06-パスと見出しをデータとして扱う)  | 一致           |
| REQ-017 | [サーバーが表示済みの対応を確認する](gherkin/links.feature)               | —                                                                               | [displayedAuthorization](alloy/documents.als) | —    | [VC-07](verification.md#vc-07-サーバー側の対応確認)            | 一致           |
| REQ-018 | [公開設定でも表示済みの絶対パスと親パスを許可する](gherkin/links.feature) | —                                                                               | [displayedAuthorization](alloy/documents.als) | —    | [VC-07](verification.md#vc-07-サーバー側の対応確認)            | 一致           |
| REQ-019 | [本文取得より先に新規ページを開かない](gherkin/links.feature)             | [acquire、openIndependent、acquiredBeforeOpening](quint/pages.qnt)              | —                                             | —    | [VC-08](verification.md#vc-08-初回取得の前後と失敗)            | 一致           |
| REQ-020 | [同じリンクの二度目も独立ページになる](gherkin/links.feature)             | [openIndependent、oneNewPage](quint/pages.qnt)                                  | [Page.document](alloy/documents.als)          | —    | [VC-09](verification.md#vc-09-重複と-combine)                  | 一致           |
| REQ-021 | [初回取得失敗はクリック元だけにエラーを示す](gherkin/links.feature)       | [failedClick、failureContract](quint/pages.qnt)                                 | —                                             | —    | [VC-08](verification.md#vc-08-初回取得の前後と失敗)            | 一致           |
| REQ-022 | [初回取得失敗はクリック元だけにエラーを示す](gherkin/links.feature)       | [failedClick、failureContract](quint/pages.qnt)                                 | —                                             | —    | [VC-08](verification.md#vc-08-初回取得の前後と失敗)            | 一致           |
| REQ-023 | [初回取得失敗はクリック元だけにエラーを示す](gherkin/links.feature)       | [failedClick、failureContract](quint/pages.qnt)                                 | —                                             | —    | [VC-08](verification.md#vc-08-初回取得の前後と失敗)            | 一致           |
| REQ-024 | [combine は独立ページを差し替えない](gherkin/links.feature)               | [openIndependent、command、commandIsolation](quint/pages.qnt)                   | —                                             | —    | [VC-09](verification.md#vc-09-重複と-combine)                  | 一致           |
| REQ-025 | [combine は独立ページを差し替えない](gherkin/links.feature)               | [command、commandIsolation](quint/pages.qnt)                                    | —                                             | —    | [VC-09](verification.md#vc-09-重複と-combine)                  | 一致           |
| REQ-026 | [非表示の読み込み済みバッファを優先する](gherkin/links.feature)           | [reload、reloadContract](quint/content.qnt)                                     | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-027 | [読み込み済み本文がなければディスクを使う](gherkin/links.feature)         | [reload、reloadContract](quint/content.qnt)                                     | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-028 | [読み込み済み本文がなければディスクを使う](gherkin/links.feature)         | [reload、reloadContract](quint/content.qnt)                                     | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-029 | [リンク先をエディタで開かずに表示する](gherkin/links.feature)             | —                                                                               | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-030 | [リンク先をエディタで開かずに表示する](gherkin/links.feature)             | —                                                                               | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-031 | [リンク先をエディタで開かずに表示する](gherkin/links.feature)             | —                                                                               | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-032 | [リンク先をエディタで開かずに表示する](gherkin/links.feature)             | —                                                                               | —                                             | —    | [VC-10](verification.md#vc-10-取得元とエディタへの副作用)      | 一致           |
| REQ-033 | [既存の更新イベントを同じ文書の全ページへ反映する](gherkin/links.feature) | [automaticUpdate、automaticContract](quint/content.qnt)                         | —                                             | —    | [VC-11](verification.md#vc-11-更新イベントと文書の分離)        | 一致           |
| REQ-034 | [既存の更新イベントを同じ文書の全ページへ反映する](gherkin/links.feature) | [automaticUpdate、automaticContract](quint/content.qnt)                         | —                                             | —    | [VC-11](verification.md#vc-11-更新イベントと文書の分離)        | 一致           |
| REQ-035 | [既存の更新イベントを同じ文書の全ページへ反映する](gherkin/links.feature) | [automaticUpdate、automaticContract](quint/content.qnt)                         | [updateRecipients](alloy/documents.als)       | —    | [VC-11](verification.md#vc-11-更新イベントと文書の分離)        | 一致           |
| REQ-036 | [既存の更新イベントを同じ文書の全ページへ反映する](gherkin/links.feature) | [automaticUpdate、automaticContract](quint/content.qnt)                         | [updateRecipients](alloy/documents.als)       | —    | [VC-11](verification.md#vc-11-更新イベントと文書の分離)        | 一致           |
| REQ-037 | [ディスクの外部編集は再読み込みで取得する](gherkin/links.feature)         | [editDisk、sourceChangeKeepsPage](quint/content.qnt)                            | —                                             | —    | [VC-12](verification.md#vc-12-disk後からの-loaded404-と再試行) | 一致           |
| REQ-038 | [後から開いたバッファに同じページで追従する](gherkin/links.feature)       | [loadBuffer、reload、automaticUpdate、sourceChangeKeepsPage](quint/content.qnt) | —                                             | —    | [VC-12](verification.md#vc-12-disk後からの-loaded404-と再試行) | 一致           |
| REQ-039 | [再取得失敗は同じタブを 404 にする](gherkin/links.feature)                | [reload、reloadContract、noOldBody](quint/content.qnt)                          | —                                             | —    | [VC-12](verification.md#vc-12-disk後からの-loaded404-と再試行) | 一致           |
| REQ-040 | [再取得失敗は同じタブを 404 にする](gherkin/links.feature)                | [reload、reloadContract、noOldBody](quint/content.qnt)                          | —                                             | —    | [VC-12](verification.md#vc-12-disk後からの-loaded404-と再試行) | 一致           |
| REQ-041 | [再取得失敗後も同じ URL で再試行できる](gherkin/links.feature)            | [reload、reloadContract](quint/content.qnt)                                     | —                                             | —    | [VC-12](verification.md#vc-12-disk後からの-loaded404-と再試行) | 一致           |
| REQ-042 | [取得元で既存の描画設定を変えない](gherkin/links.feature)                 | —                                                                               | —                                             | —    | [VC-13](verification.md#vc-13-描画の互換性)                    | 一致           |
| REQ-043 | [画像パスの既存指定を優先する](gherkin/links.feature)                     | —                                                                               | —                                             | —    | [VC-14](verification.md#vc-14-画像の基準)                      | 一致           |
| REQ-044 | [画像指定がなければ表示文書を基準にする](gherkin/links.feature)           | —                                                                               | —                                             | —    | [VC-14](verification.md#vc-14-画像の基準)                      | 一致           |
| REQ-045 | [初回描画後にフラグメントの見出しへ移動する](gherkin/links.feature)       | —                                                                               | —                                             | —    | [VC-15](verification.md#vc-15-フラグメントと描画の順序)        | 一致           |
| REQ-046 | [初回描画後にフラグメントの見出しへ移動する](gherkin/links.feature)       | —                                                                               | —                                             | —    | [VC-15](verification.md#vc-15-フラグメントと描画の順序)        | 一致           |
| REQ-047 | [見出しがなくても本文は表示する](gherkin/links.feature)                   | —                                                                               | —                                             | —    | [VC-15](verification.md#vc-15-フラグメントと描画の順序)        | 一致           |
| REQ-048 | [更新時は初回見出しに戻らない](gherkin/links.feature)                     | —                                                                               | —                                             | —    | [VC-15](verification.md#vc-15-フラグメントと描画の順序)        | 一致           |
| REQ-049 | [既存のブラウザ起動設定を維持する](gherkin/links.feature)                 | —                                                                               | —                                             | —    | [VC-16](verification.md#vc-16-既存起動設定と-commandpage)      | 一致           |
| REQ-050 | [コマンド開始ページの従来動作を維持する](gherkin/links.feature)           | —                                                                               | —                                             | —    | [VC-16](verification.md#vc-16-既存起動設定と-commandpage)      | 一致           |
| REQ-051 | [非表示だけでは独立ページを閉じない](gherkin/links.feature)               | [hide、hiddenIsolation](quint/pages.qnt)                                        | —                                             | —    | [VC-17](verification.md#vc-17-非表示自動終了削除)              | 一致           |
| REQ-052 | [リンク元の自動終了は別文書の独立ページを閉じない](gherkin/links.feature) | [hide、hiddenIsolation](quint/pages.qnt)                                        | —                                             | —    | [VC-17](verification.md#vc-17-非表示自動終了削除)              | 一致           |
| REQ-053 | [バッファ削除は対象文書の独立ページだけを閉じる](gherkin/links.feature)   | [deleteBuffer、deletionContract](quint/pages.qnt)                               | —                                             | —    | [VC-17](verification.md#vc-17-非表示自動終了削除)              | 一致           |
| REQ-054 | [バッファ削除は対象文書の独立ページだけを閉じる](gherkin/links.feature)   | [deleteBuffer、deletionContract](quint/pages.qnt)                               | —                                             | —    | [VC-17](verification.md#vc-17-非表示自動終了削除)              | 一致           |
| REQ-055 | [全体停止はすべてのページと古い更新を終了する](gherkin/links.feature)     | [stop、globalStop、stoppedClean](quint/pages.qnt)                               | —                                             | —    | [VC-18](verification.md#vc-18-全体停止と即時再開)              | 一致           |
| REQ-056 | [全体停止はすべてのページと古い更新を終了する](gherkin/links.feature)     | [stop、globalStop、stoppedClean](quint/pages.qnt)                               | —                                             | —    | [VC-18](verification.md#vc-18-全体停止と即時再開)              | 一致           |
| REQ-057 | [全体停止はすべてのページと古い更新を終了する](gherkin/links.feature)     | [stop、globalStop、stoppedClean](quint/pages.qnt)                               | —                                             | —    | [VC-18](verification.md#vc-18-全体停止と即時再開)              | 一致           |
| REQ-058 | [全体停止はすべてのページと古い更新を終了する](gherkin/links.feature)     | [stop、staleUpdate、oldUpdateIgnored、stoppedClean](quint/pages.qnt)            | —                                             | —    | [VC-18](verification.md#vc-18-全体停止と即時再開)              | 一致           |
| REQ-059 | [即時再開したページを更新できる](gherkin/links.feature)                   | [restart、refresh、updateAfterRestart、currentSession](quint/pages.qnt)         | —                                             | —    | [VC-18](verification.md#vc-18-全体停止と即時再開)              | 一致           |
| REQ-060 | [即時再開したプレビューも停止できる](gherkin/links.feature)               | [restart、stop、globalStop](quint/pages.qnt)                                    | —                                             | —    | [VC-18](verification.md#vc-18-全体停止と即時再開)              | 一致           |
| REQ-061 | —                                                                         | —                                                                               | —                                             | —    | [VC-19](verification.md#vc-19-証拠代替追加検証人間確認)        | 工程制約を確認 |
| REQ-062 | —                                                                         | —                                                                               | —                                             | —    | [VC-19](verification.md#vc-19-証拠代替追加検証人間確認)        | 工程制約を確認 |
| REQ-063 | —                                                                         | —                                                                               | —                                             | —    | [VC-19](verification.md#vc-19-証拠代替追加検証人間確認)        | 工程制約を確認 |
| REQ-064 | —                                                                         | —                                                                               | —                                             | —    | [VC-19](verification.md#vc-19-証拠代替追加検証人間確認)        | 工程制約を確認 |
| REQ-065 | —                                                                         | —                                                                               | —                                             | —    | [VC-19](verification.md#vc-19-証拠代替追加検証人間確認)        | 工程制約を確認 |
| REQ-066 | —                                                                         | —                                                                               | —                                             | —    | [VC-19](verification.md#vc-19-証拠代替追加検証人間確認)        | 工程制約を確認 |

## 要求から決めた例と Gherkin の照合

モデルの実測結果に合わせて期待値を変更していない。各行の REQ ごとに、表の前提と結果を対応するシナリオの Given、When、Then と照合した。

| REQ-ID                             | 生成前に要求から選んだ例・期待結果                               | 解析後の意味の照合                                            |
| ---------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| REQ-001                            | Debian と Ubuntu の Neovim で独立表示                            | 両環境が別の例に展開され一致                                  |
| REQ-003                            | 通常・引用・HTML は href、コード・コメント・エスケープは作用なし | 正負 6 例を区別                                               |
| REQ-004                            | md と markdown の大文字・小文字を許可                            | 4 例を区別                                                    |
| REQ-005                            | アンカーだけは Page を増やさない                                 | 同じ Page への移動に一致                                      |
| REQ-006                            | 外部 URL と // は従来動作                                        | 2 例に一致                                                    |
| REQ-007                            | file: と UNC は新機能に取り込まない                              | 2 例に一致                                                    |
| REQ-008                            | ローカル txt は HTTP 404                                         | 一致                                                          |
| REQ-009、REQ-010                   | `note.md?ignored=yes#target` は note.md と target、クエリ無視    | 二つの部位を分けて一致                                        |
| REQ-011                            | `%20` は空白、`%2520` は `%20`、`%3F` は `?`                     | 三つの展開後のファイル名に一致                                |
| REQ-012                            | B の相対リンクは A でなく B のディレクトリ基準                   | 多段の結果に一致                                              |
| REQ-013                            | 絶対パスにリンク元を付けない                                     | 一致                                                          |
| REQ-014                            | ../ の親パスを許可                                               | 一致                                                          |
| REQ-015                            | 作業ディレクトリ外でも Document 基準を維持                       | 一致                                                          |
| REQ-016                            | パスと見出しの記号を実行しない                                   | 非実行の期待値に一致。実装の副作用は未測定                    |
| REQ-017                            | 一致は許可、未知・不一致・自己申告だけは拒否                     | 4 例の許可と拒否が一致                                        |
| REQ-018                            | 公開の無効と有効でも実表示の絶対と親パスを許可                   | 4 例に一致                                                    |
| REQ-019                            | 本文取得前には Page を開かない                                   | 順序の期待値に一致                                            |
| REQ-020                            | 二度目のクリックで元を含め三つ                                   | 一致                                                          |
| REQ-021、REQ-022、REQ-023          | 四つの初回失敗で本文保持、元にエラー、新規ゼロ                   | 4 例の各観測結果に一致                                        |
| REQ-024、REQ-025                   | combine の明示コマンドは IndependentPage を変更しない            | 一致                                                          |
| REQ-026                            | Hidden の未保存バッファを Disk より優先                          | 一致                                                          |
| REQ-027、REQ-028                   | 未読込と不在は Disk                                              | 2 例に一致                                                    |
| REQ-029、REQ-030、REQ-031、REQ-032 | 作成・選択・ウィンドウ変更・リンク先開始なし                     | それぞれの非実施条件に一致                                    |
| REQ-033、REQ-034、REQ-035、REQ-036 | 有効イベントは同文書全 Page、無効イベントと別文書は不変          | 5 例の更新可否が一致                                          |
| REQ-037                            | 外部編集は再読み込み後にだけ取得                                 | 一致                                                          |
| REQ-038                            | Loaded 化後の更新または再読み込みで同じ Page が追従              | 2 例に一致                                                    |
| REQ-039、REQ-040                   | 再取得失敗は同じタブの 404、旧本文なし                           | 一致                                                          |
| REQ-041                            | 取得が回復すれば同じ URL で本文へ戻れる                          | 一致                                                          |
| REQ-042                            | Loaded と Disk で既存描画属性を維持                              | 2 例で属性一覧が一致                                          |
| REQ-043                            | 画像パス指定を優先                                               | 一致                                                          |
| REQ-044                            | 指定なしは表示 Document の画像                                   | 一致                                                          |
| REQ-045、REQ-046                   | 指定の三見出しに初回描画後だけ移動                               | 3 例に一致。表の `Section\|mkdp-fragment` は展開後に `Section | mkdp-fragment` |
| REQ-047                            | 見出しなしでも本文成功、移動だけ省略                             | 一致                                                          |
| REQ-048                            | 更新後は初回見出しでなく同期スクロール                           | 一致                                                          |
| REQ-049                            | ブラウザ・起動関数・接続先・URL 表示の互換性                     | 観察対象に一致。設定別の実行は VC-16                          |
| REQ-050                            | CommandPage の表示・更新・終了条件を維持                         | 観察対象に一致。具体的な比較は VC-16                          |
| REQ-051                            | Hidden だけでは独立ページを閉じない                              | 一致                                                          |
| REQ-052                            | リンク元終了で別 Document を閉じない                             | 一致                                                          |
| REQ-053、REQ-054                   | auto_close の両値で対象だけ全閉鎖                                | 2 例に一致                                                    |
| REQ-055、REQ-056、REQ-057、REQ-058 | 三種の全体停止で全 Page と旧更新を終了                           | 3 例に一致                                                    |
| REQ-059                            | 即時再開後に現在の本文を更新                                     | 一致                                                          |
| REQ-060                            | 即時再開後も全体停止                                             | 一致                                                          |

構文解析と Examples 展開は終了コード `0`。76 件に展開され、59 REQ のタグに欠落・未知 ID はない。全展開例の When は一つ。表の異なる値は展開後の前提または結果で区別された。ステップ定義による受入テストは未実行であり、実装に対する終了コードを付けない。

## Quint の期待結果と実測

`before` は本体の step の外側で直前状態を保存する。取得済みという事後状態だけで順序を代用せず、新 IndependentPage の作成直前の `readyDocument` と生成後の Document を比較する。観測用定義は同じファイル内にあり、本体の step を制限する制約を追加しない。

| REQ-ID                    | 違反例と要求から決めた期待値                                                  | 検査定義・実測                                                                          |
| ------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| REQ-019                   | 取得前の IndependentPage 作成は禁止                                           | acquiredBeforeOpening、反例なし                                                         |
| REQ-020                   | 成功クリックで既存を差し替える、または追加が 0・2 件は違反                    | oneNewPage、反例なし。重複 Document の二つの独立 Page が到達可能                        |
| REQ-021、REQ-022、REQ-023 | 失敗後の本文変更、新 Page 作成、元へのエラーなしは違反                        | failureContract、反例なし                                                               |
| REQ-024、REQ-025          | 明示コマンドによる IndependentPage の差し替えは禁止                           | commandIsolation、反例なし                                                              |
| REQ-026                   | Loaded なのに Disk の値を取得するのは違反                                     | reloadContract、反例なし                                                                |
| REQ-027、REQ-028          | Loaded でない取得可能文書にバッファの値を使うのは違反                         | reloadContract、反例なし。listed=true/loaded=false と listed=false を別 Document で検査 |
| REQ-033、REQ-034          | 更新前の設定で無効なイベントによる変更、または有効イベントの欠落は違反        | automaticContract、反例なし                                                             |
| REQ-035、REQ-036          | 同 Document の Page の更新漏れ、他 Document の変更は違反                      | automaticContract、反例なし。二つの同文書 Page が Loaded へ追従可能                     |
| REQ-037                   | ディスク編集だけで Page が変わるのは違反                                      | sourceChangeKeepsPage、反例なし                                                         |
| REQ-038                   | Loaded 化で新 Page に取り替える、次の有効更新か再読み込みで Disk のままは違反 | sourceChangeKeepsPage、automaticContract、reloadContract、反例なし                      |
| REQ-039、REQ-040          | 取得不能な再読み込みが Body のまま、または旧本文が残るのは違反                | reloadContract、noOldBody、反例なし。NotFound 到達可能                                  |
| REQ-041                   | 回復後の再読み込みで同じ Page が取得できないのは違反                          | reloadContract、反例なし。NotFound から Body へ到達可能                                 |
| REQ-051、REQ-052          | Hidden による IndependentPage の変更は禁止                                    | hiddenIsolation、反例なし                                                               |
| REQ-053、REQ-054          | 削除対象の独立 Page が残る、または別 Document の Page を閉じるのは違反        | deletionContract、反例なし。実在する独立 Page を削除する前提へ到達可能                  |
| REQ-055、REQ-056、REQ-057 | 全体停止後に一つでも Page が残るのは違反                                      | globalStop、stoppedClean、反例なし                                                      |
| REQ-058                   | 停止後に handler が残る、または旧更新で本文を変更するのは違反                 | stoppedClean、oldUpdateIgnored、反例なし                                                |
| REQ-059                   | 再開後の有効更新が現在の Page に反映されないのは違反                          | currentSession、updateAfterRestart、反例なし。再開後の本文変更へ到達可能                |
| REQ-060                   | 再開後の停止で Page が残るのは違反                                            | globalStop、反例なし。再開後の Stop へ到達可能                                          |

### 探索範囲と到達性

- ページ管理は 3 Document、CommandPage 1 個と IndependentPage 最大 3 個の有限領域。本文取得と Page 作成を別遷移とし、同時に一つの取得結果を保持する。
- ページ管理の型検査、12 遷移までの各 10,000 トレースのシミュレーション、8 遷移と 9 遷移までの有界検査は終了コード `0`。反例と実行失敗はない。
- 本文管理は 3 Document、4 個の個別 Page。初期状態に Loaded、ListedUnread、Disk と、同 Document の重複 Page を含む。
- 本文管理の型検査、10 遷移までの各 10,000 トレースのシミュレーション、6 遷移までの有界検査は終了コード `0`。反例と実行失敗はない。
- 取得・作成を二度行うと 4 遷移、その後の停止、再開、更新、再停止までが 8 遷移。再開後に新しく取得・作成して停止する列まで含める追加境界を 9 遷移とした。
- 本文は読取り不能化、再読み込み 404、読取り回復、再読み込み成功に 4 遷移。Loaded 化、編集、設定切替、更新を 6 遷移以内に検査する。
- ページ管理の各主要アクションの witness はすべて 0 より大きい。終了後は旧更新の外部要求を観測できるが、Page と handler を変えない。エディタ終了後に同じエディタが再起動する遷移はない。

追加の到達性確認は、同文書の二独立 Page が 11 トレース、再開後に実際の本文値が変わる更新が 1,156 トレース、削除前に対象の独立 Page が実在するケースが 55 トレースで見つかった。本文管理では、同文書の二 Page が Loaded へ更新されるケースが 677、NotFound から同じ Page の Body へ戻るケースが 18、ListedUnread の Disk 取得が 2,560 トレースで見つかった。いずれも 10,000 トレース中であり、到達不能な前提だけを検査した結果ではない。

これらは指定深さと有限領域内の結果である。実装との対応、ページ数無制限、非同期処理の全順序を証明してはいない。

## Alloy の期待値と実測

生成前に、Page は Document を 1 個持つ例を許し、0 個と 2 個以上を禁止し、同 Document の複数 IndependentPage は許すと決めた。サーバーの認可は実表示の対応に限定し、絶対・親パスを一律に拒否しない。更新先は同 Document の全 Page とする。

全 10 コマンドを列挙してから `exec -c '*'` で実行し、receipt JSON のコマンド名、解の有無、期待値を対応付けた。両コマンドの終了コードは `0`。solver は `sat4j`、整数 bitwidth は `4`。時相関係は使っていない。

| REQ-ID           | コマンド名         | 個体数・期待値                                                 | 実測  |
| ---------------- | ------------------ | -------------------------------------------------------------- | ----- |
| REQ-017          | ordinaryLink       | Document 2、Page 3、DisplayedLink 2、SAT                       | SAT   |
| REQ-018          | absoluteLink       | 同上、SAT                                                      | SAT   |
| REQ-018          | parentLink         | 同上、SAT                                                      | SAT   |
| REQ-020          | duplicatePages     | Document 2、IndependentPage 3、同文書の異なる Page が存在、SAT | SAT   |
| REQ-035、REQ-036 | differentDocuments | Document 2、Page 3、別文書の Page が存在、SAT                  | SAT   |
| REQ-020          | noDocument         | Document 2、Page 3、所有文書 0 個、UNSAT                       | UNSAT |
| REQ-020          | multipleDocuments  | Document 2、Page 3、同一 Page の文書 2 個以上、UNSAT           | UNSAT |
| REQ-017          | unauthorizedTarget | Document 2、Page 3、DisplayedLink 2、対応なしの認可、UNSAT     | UNSAT |
| REQ-035          | omittedRecipient   | Document 2、Page 3、同文書の Page の欠落、UNSAT                | UNSAT |
| REQ-036          | foreignRecipient   | Document 2、Page 3、別文書の Page の混入、UNSAT                | UNSAT |

全体の上限スコープは `5`。表の個体数は各コマンドの `exactly` に従う。Page を必ず 3 個置き、2 Document を許すので、文書の多重度の上下限違反を表せる。検査用の `run` 述語は制約を追加する fact ではない。成果物に `check` assertion はないため、assertion の mutation check は非適用。有限スコープ外の保証や、実装が表示済み関係を正しく作る保証ではない。

## PICT と全 REQ の実装検証対応

PICT は必要と判断した。取得元、リンク元の種類、refresh_slow、combine、同文書 Page 数の相互作用を扱う。生成モデルと PC-01 から PC-10 の値、操作、観測時点、期待結果は [verification.md](verification.md#pict-による追加の組み合わせ) に記載した。

生成の終了コードは `0`。列名と水準を確認し、制約なしの全 64 割当てを独立に直積列挙した。各割当ての因子ペア集合 56 件と生成 10 行のペア集合 56 件は一致し、禁止行と不足はゼロ。これはケース選定であり、製品試験は未実施。

全 REQ 66 件について trace matrix から VC-01 から VC-19 を特定できる。要求一覧、分類、検証仕様、trace matrix の ID 集合を双方向に照合し、66 件すべての一致を確認した。形式を選ばなかった 7 件も含め、未知 ID、必須検証の欠落、参照切れはゼロ。全 93 true セルで定義名とその定義の REQ 注記を確認し、ローカルリンクと見出しアンカーを検査した。対応関係の検査は終了コード `0`。

## 再実行条件とコマンド

`VERIFIER_DIR` は `scripts/verify.sh` を含むディレクトリである。ワークスペースのルートで実行する。配置先の実パスは記録しない。

```sh
bash "$VERIFIER_DIR/scripts/verify.sh" gherkin parse specs/1/gherkin/links.feature
bash "$VERIFIER_DIR/scripts/verify.sh" quint typecheck specs/1/quint/pages.qnt
bash "$VERIFIER_DIR/scripts/verify.sh" quint typecheck specs/1/quint/content.qnt
bash "$VERIFIER_DIR/scripts/verify.sh" quint run specs/1/quint/pages.qnt --main=pagesObserver --init=observeInit --step=observeStep --invariant=transitionContract --max-steps=12 --max-samples=10000 --seed=20261226 --witnesses 's.event == "acquire"' 's.event == "openIndependent"' 's.event == "failedClick"' 's.event == "command"' 's.event == "hide"' 's.event == "deleteBuffer"' 's.event == "Stop"' 's.event == "Toggle"' 's.event == "Exit"' 's.event == "restart"' 's.event == "staleUpdate"' 's.session > 1 and s.event == "refresh"' 's.session > 1 and s.event == "Stop"'
bash "$VERIFIER_DIR/scripts/verify.sh" quint run specs/1/quint/content.qnt --main=contentObserver --init=observeInit --step=observeStep --invariant=transitionContract --max-steps=10 --max-samples=10000 --seed=20261226 --witnesses 's.event == "editBuffer"' 's.event == "editDisk"' 's.event == "loadBuffer"' 's.event == "setReadable"' 's.event == "setSlow"' 's.event == "reload"' 's.event == "automaticUpdate"' 's.pages.get(1).status == "NotFound"' 's.pages.get(1).origin == "Loaded"'
bash "$VERIFIER_DIR/scripts/verify.sh" quint verify specs/1/quint/pages.qnt --main=pagesObserver --init=observeInit --step=observeStep --invariant=transitionContract --max-steps=8
bash "$VERIFIER_DIR/scripts/verify.sh" quint verify specs/1/quint/pages.qnt --main=pagesObserver --init=observeInit --step=observeStep --invariant=transitionContract --max-steps=9 --verbosity=1
bash "$VERIFIER_DIR/scripts/verify.sh" quint verify specs/1/quint/content.qnt --main=contentObserver --init=observeInit --step=observeStep --invariant=transitionContract --max-steps=6
bash "$VERIFIER_DIR/scripts/verify.sh" alloy commands specs/1/alloy/documents.als
bash "$VERIFIER_DIR/scripts/verify.sh" alloy exec specs/1/alloy/documents.als -c '*'
bash "$VERIFIER_DIR/scripts/verify.sh" pict generate specs/1/pict/updates.pict
```

追加到達性のコマンドは上の各 `quint run` と同じ入力、main、init、step、invariant、深さ、サンプル数、seed を使い、`--witnesses` の引数だけを次の式へ置き換える。いずれも終了コード `0`。

| モデル  | witness の式                                                                                                                                                                                    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pages   | `IndependentIds.filter(i => s.pages.get(i).status == "Body").size() >= 2`                                                                                                                       |
| pages   | `IndependentIds.exists(i => IndependentIds.exists(j => i != j and s.pages.get(i).status == "Body" and s.pages.get(j).status == "Body" and s.pages.get(i).document == s.pages.get(j).document))` |
| pages   | `s.session > 1 and s.event == "refresh" and PageIds.exists(i => before.pages.get(i).body != s.pages.get(i).body)`                                                                               |
| pages   | `s.event == "deleteBuffer" and IndependentIds.exists(i => before.pages.get(i).status == "Body" and before.pages.get(i).document == s.target)`                                                   |
| content | `s.event == "automaticUpdate" and s.pages.get(1).origin == "Loaded" and s.pages.get(2).origin == "Loaded"`                                                                                      |
| content | `s.event == "reload" and before.pages.get(s.page).status == "NotFound" and s.pages.get(s.page).status == "Body"`                                                                                |
| content | `s.event == "reload" and s.page == 3 and not(before.sources.get(2).loaded) and s.pages.get(3).origin == "Disk"`                                                                                 |

ペア網羅は、モデルに記した五因子の水準の直積を作り、全割当てから `(因子位置 i, 値 i, 因子位置 j, 値 j)` を `i < j` で列挙した集合と、生成行から同じ方法で作る集合を比較して再構成できる。列名、水準、全行の実現可能性も独立に検査する。生のツール出力や補助ファイルを成果物に含めない。

## 形式間の整合性

- `Document` と個別の `Page` を全形式で区別した。Quint の整数 ID と Alloy の個体は検査用の表現差である。
- Gherkin の取得前・取得後・失敗を Quint の acquire、openIndependent、failedClick に対応付けた。失敗後に開く例を成功例として混ぜていない。
- 同 Document の複数 Page を Gherkin、Quint、Alloy のいずれも許す。Alloy の `Page.document: one` は逆向きの Page 数を 1 に制限しない。
- 更新対象は Gherkin の同文書全 Page、Quint の `automaticContract`、Alloy の `updateRecipients` で一致する。別 Document の Page の不変を同時に確認する。
- combine の差し替え対象と IndependentPage の独立性は Gherkin と Quint で一致する。
- 初回失敗は本文保持と新規ゼロ、再取得失敗は同じ Page の NotFound であり、同じ状態として扱っていない。
- Hidden と削除と全体停止を別に扱った。エディタ終了は再開不能、Stop と Toggle は再開可能であり、終端性に矛盾はない。
- HTTP 状態、実ブラウザの終了、URL 文字列、CSS、見出し ID の実際の処理を、整数値や関係の成立だけで保証したとは扱わない。

## 導入したモデル化上の判断と限界

製品の新しい判断は追加していない。次は仕様化のための選択である。

1. Gherkin は利用者の観察、Quint は取得と終了の順序、Alloy は認可と Page・Document 関係を担当する。一般定理の証明要求がないため Lean は選ばない。
2. Quint は 3 Document と 4 Page、本文の整数マーカー、セッションの整数を使う。実装方式や製品上限ではない。
3. ページ管理と本文管理を別モデルに分ける。単一の取得完了結果を保持するモデルで、複数の未完了クリックの全順序は探索しない。
4. `DisplayedLink` は実際の表示結果から得た信頼できる対応を表す。HTML の抽出、クライアントの自己申告とサーバー内対応の作成方法は定めない。
5. PICT は設定と取得元のペアを補う。必須の失敗と遷移の個別例は別に保持する。

形式モデルから外した相互作用は次のとおりである。

- URL の実デコード、HTML と非リンクの識別、画像と見出しの DOM は Gherkin と VC-02 から VC-07、VC-13 から VC-15 で検証する。抽象モデルの有界検査では文字列処理を検査しない。
- 本文管理では LoadedVisible と LoadedHidden を同じ Loaded として扱う。違いは VC-10、VC-17 と PC 群で観測する。
- 非同期取得中の表示リンク変更、複数クリックの競合、削除と再取得と停止の交差、ソケットの再接続、実タイマーの遅延は完全にはモデル化しない。VC-08、VC-12、VC-17、VC-18 の観測と、REQ-064 の追加条件で具体的な違反を調べる。
- 不正な URL の詳細、シンボリックリンクを経由する文書同一性、未指定のリンク消失競合は製品仕様として新たに固定しない。承認済みの要求を満たすかに影響する具体例が判明した場合は、必要な判断を別に確認する。

## 現行コードの観察

以下は基準 HEAD の読取り結果であり、新しい要求ではない。製品は実行していない。

主張: ページ用経路は HTML をストリームとして返す。

```js
app/routes.js#L11-L17
11 // /page/:number
12 use((req, res, next) => {
13   if (/\/page\/\d+/.test(req.asPath)) {
14     return fs.createReadStream('./out/index.html').pipe(res)
15   }
16   next()
17 })
```

解釈: この経路の HTML 応答だけでは本文取得の成功を示さない。VC-08 では実本文の取得完了を別に観測する。

主張: 既存自動コマンドのイベント集合は refresh_slow で変わり、非表示時終了とエディタ終了のイベントが登録される。

```vim
autoload/mkdp/autocmd.vim#L6-L16
 6     if g:mkdp_refresh_slow
 7       autocmd CursorHold,BufWrite,InsertLeave <buffer> call mkdp#rpc#preview_refresh()
 8     else
 9       autocmd CursorHold,CursorHoldI,CursorMoved,CursorMovedI <buffer> call mkdp#rpc#preview_refresh()
10     endif
11     " autoclose autocmd
12     if g:mkdp_auto_close
13       autocmd BufHidden <buffer> call mkdp#rpc#preview_close()
14     endif
15     " server close autocmd
16     autocmd VimLeave * call mkdp#rpc#stop_server()
```

解釈: VC-11 はこのイベント表を基準にする。IndependentPage の非表示と削除は、承認済み要求に従って区別する。

主張: 公開設定により listen 先の host が変わる。

```js
app/server.js#L100-L102
100   async function startServer () {
101     const openToTheWord = await plugin.nvim.getVar('mkdp_open_to_the_world')
102     const host = openToTheWord ? '0.0.0.0' : '127.0.0.1'
```

解釈: サーバー側の対応確認は UI のクリックだけでなく VC-07 の直接要求でも検査する。

関連資料として README の設定一覧、plugin のコマンド定義、RPC、ブラウザの描画と画像処理、test ディレクトリを読んだ。資料中の動作例や記述を、未承認の製品要求に昇格させていない。

## 未実施事項と未解決事項

製品試験、ステップ定義による受入テスト、実際の Debian と Ubuntu での実装検証、人間による表示確認は未実施。Windows と Vim の試験および Lean は非適用。

確定要求間の矛盾と、製品の判断を要する未解決事項はない。形式仕様の機械検査とケース生成の結果は上記の範囲に限る。

有界検査器は既存の Protocol Buffers 生成コードについて警告を出した。検査の終了コードは `0` であり、本件で検査基盤の依存関係は変更していない。
