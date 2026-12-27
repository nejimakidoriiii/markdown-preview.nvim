Feature: Markdown リンクを独立ページで読む

  @REQ-001
  Scenario Outline: 必須 Linux 環境でリンク先を独立表示できる
    Given <環境> 上の Neovim で CommandPage を表示している
    When 利用者が取得可能なローカル Markdown リンクを開く
    Then 元の本文を残して IndependentPage にリンク先の本文が表示される
    Examples:
      | 環境 |
      | Debian Linux |
      | Ubuntu Linux |

  @REQ-003
  Scenario Outline: 実際の href だけを判定する
    Given CommandPage と IndependentPage に <表記> がある
    When 利用者がその表記のリンクを開こうとする
    Then <結果>
    Examples:
      | 表記 | 結果 |
      | 通常リンク | href のリンク先が対象になる |
      | 引用内のリンク | href のリンク先が対象になる |
      | HTML の実リンク | href のリンク先が対象になる |
      | コード内のリンク風文字列 | 新機能によるリンク操作は起きない |
      | コメント内のリンク風文字列 | 新機能によるリンク操作は起きない |
      | エスケープされた非リンク | 新機能によるリンク操作は起きない |

  @REQ-004
  Scenario Outline: Markdown 拡張子の大小文字を区別しない
    Given 取得可能な <パス> への DisplayedLink がある
    When 利用者がそのリンクを開く
    Then IndependentPage に対象 Document の本文が表示される
    Examples:
      | パス |
      | guide.md |
      | guide.MD |
      | guide.markdown |
      | guide.MarkDown |

  @REQ-005
  Scenario: アンカーだけなら同じページを移動する
    Given Page に存在する見出しへのアンカーだけのリンクがある
    When 利用者がそのリンクを開く
    Then 同じ Page の見出しへ移動し Page は増えない

  @REQ-006
  Scenario Outline: 外部リンクを従来のブラウザへ渡す
    Given Page に <種別> のリンクがある
    When 利用者がそのリンクを開く
    Then 基準実装と同じブラウザ動作になる
    Examples:
      | 種別 |
      | 外部 URL |
      | // で始まる URL |

  @REQ-007
  Scenario Outline: 対象外の URL と共有パスを変更しない
    Given Page に <種別> のリンクがある
    When 利用者がそのリンクを開く
    Then 新機能で独立プレビューせず基準実装の動作を維持する
    Examples:
      | 種別 |
      | file: URL |
      | UNC 共有パス |

  @REQ-008
  Scenario: 他のローカルファイルは 404 になる
    Given Page にローカルの note.txt へのリンクがある
    When 利用者がそのリンクを開く
    Then 従来どおり HTTP 404 が返る

  @REQ-009 @REQ-010
  Scenario: デコード前にクエリとフラグメントを分離する
    Given note.md?ignored=yes#target への DisplayedLink がある
    When 利用者がそのリンクを開く
    Then note.md の本文が取得されフラグメント target が見出し移動に使われる
    And クエリ ignored=yes はファイル名に含まれない

  @REQ-011
  Scenario Outline: パスを一度だけデコードする
    Given <href> のデコード結果に一致するファイルだけが存在する
    When 利用者がその DisplayedLink を開く
    Then ファイル名 <ファイル名> の本文が表示される
    Examples:
      | href | ファイル名 |
      | a%20b.md | a b.md |
      | a%2520b.md | a%20b.md |
      | a%3Fb.md | a?b.md |

  @REQ-012
  Scenario: 多段相対リンクを各リンク元文書から解決する
    Given docs/start.md から docs/chapter/one.md の IndependentPage を開いている
    And one.md に child/two.md への DisplayedLink がある
    When 利用者がそのリンクを開く
    Then docs/chapter/child/two.md の本文が別の IndependentPage に表示される

  @REQ-013
  Scenario: 絶対パスにリンク元のディレクトリを付加しない
    Given Document に別のディレクトリの絶対パスへの DisplayedLink がある
    When 利用者がそのリンクを開く
    Then 指定した絶対パスの本文が表示される

  @REQ-014
  Scenario: 親ディレクトリへのリンクを許可する
    Given docs/chapter/one.md に ../two.md への DisplayedLink がある
    When 利用者がそのリンクを開く
    Then docs/two.md の本文が表示される

  @REQ-015
  Scenario: 作業ディレクトリで解決先と許可範囲が変わらない
    Given エディタの作業ディレクトリ外の Document に相対リンクがある
    When 利用者がそのリンクを開く
    Then リンク元 Document 基準の本文が作業ディレクトリ外でも表示される

  @REQ-016
  Scenario: パスと見出しの記号をコマンドとして実行しない
    Given パスとフラグメントにコマンドとして解釈できる記号を含む DisplayedLink がある
    When 利用者がそのリンクを開く
    Then 記号はデータとして扱われ意図しないコマンドの副作用は起きない

  @REQ-017
  Scenario Outline: サーバーが表示済みの対応を確認する
    Given <対応> の要求がサーバーに届く
    When サーバーがリンク先の本文取得要求を判定する
    Then <結果>
    Examples:
      | 対応 | 結果 |
      | 表示されたリンク元とリンク先に一致 | 取得可能な本文の取得を許可する |
      | リンク元が不明 | 任意パスの取得を拒否する |
      | 既知のリンク元だが表示されていないリンク先 | 任意パスの取得を拒否する |
      | リンク元の主張だけがあり実際の表示との対応がない | 任意パスの取得を拒否する |

  @REQ-018
  Scenario Outline: 公開設定でも表示済みの絶対パスと親パスを許可する
    Given <公開> のサーバーで <パス> への DisplayedLink がある
    When 利用者がそのリンクを開く
    Then 取得可能な対象 Document の本文が表示される
    Examples:
      | 公開 | パス |
      | 無効 | 絶対パス |
      | 無効 | 親ディレクトリへのパス |
      | 有効 | 絶対パス |
      | 有効 | 親ディレクトリへのパス |

  @REQ-019
  Scenario: 本文取得より先に新規ページを開かない
    Given DisplayedLink の本文取得がまだ完了していない
    When 利用者がそのリンクを開く
    Then 本文取得の成功までは新規 Page が開かない

  @REQ-020
  Scenario: 同じリンクの二度目も独立ページになる
    Given 元 Page と同じリンクから開いた一つの IndependentPage がある
    When 利用者が元 Page の同じリンクをもう一度開く
    Then 元 Page と二つの IndependentPage が別々に残る

  @REQ-021 @REQ-022 @REQ-023
  Scenario Outline: 初回取得失敗はクリック元だけにエラーを示す
    Given 本文を表示中の Page から開こうとしたリンクが <原因> で取得できない
    When 利用者がそのリンクを開く
    Then クリック元の本文が残りその Page にエラーが示される
    And 空のページもエラーページも新規には開かない
    Examples:
      | 原因 |
      | リンク元不明 |
      | ファイル欠落 |
      | 読み取り権限不足 |
      | .md で終わるディレクトリ |

  @REQ-024 @REQ-025
  Scenario: combine は独立ページを差し替えない
    Given combine が有効で CommandPage と二つの IndependentPage がある
    When 利用者が別 Document のプレビューを明示コマンドで開始する
    Then CommandPage にだけ既存の combine が適用される
    And 二つの IndependentPage の Document は変わらない

  @REQ-026
  Scenario: 非表示の読み込み済みバッファを優先する
    Given リンク先にディスクと異なる未保存本文を持つ非表示の Loaded バッファがある
    When 利用者がその DisplayedLink を開く
    Then 未保存のバッファ本文が表示される

  @REQ-027 @REQ-028
  Scenario Outline: 読み込み済み本文がなければディスクを使う
    Given リンク先のバッファが <状態> でディスク本文は取得可能である
    When 利用者がその DisplayedLink を開く
    Then Disk の本文が表示される
    Examples:
      | 状態 |
      | リストにあるが本文未読み込み |
      | リストにない |

  @REQ-029 @REQ-030 @REQ-031 @REQ-032
  Scenario: リンク先をエディタで開かずに表示する
    Given エディタで開いていない Document への DisplayedLink がある
    When 利用者がそのリンクを開く
    Then リンク先でのプレビュー開始操作なしに本文が表示される
    And バッファの新規作成と選択変更とウィンドウ変更は起きない

  @REQ-033 @REQ-034 @REQ-035 @REQ-036
  Scenario Outline: 既存の更新イベントを同じ文書の全ページへ反映する
    Given Loaded の同じ Document を複数 Page が表示し別 Document の Page もある
    And refresh_slow は <設定> で本文に未反映の編集がある
    When <イベント> が起きる
    Then <更新結果>
    And 別 Document の本文は変わらない
    Examples:
      | 設定 | イベント | 更新結果 |
      | 無効 | CursorMoved | 同じ Document の全 Page に編集が反映される |
      | 無効 | CursorHoldI | 同じ Document の全 Page に編集が反映される |
      | 有効 | CursorMoved | 本文はまだ更新されない |
      | 有効 | InsertLeave | 同じ Document の全 Page に編集が反映される |
      | 有効 | BufWrite | 同じ Document の全 Page に編集が反映される |

  @REQ-037
  Scenario: ディスクの外部編集は再読み込みで取得する
    Given Disk の Document を表示した後にディスク本文が外部編集されている
    When 利用者がその Page を再読み込みする
    Then 再読み込み前には変わらなかった本文が新しいディスク本文になる

  @REQ-038
  Scenario Outline: 後から開いたバッファに同じページで追従する
    Given Disk の Document を表示する Page があり同じエディタで未保存本文を持つ Loaded になっている
    When <操作> を行う
    Then 新規 Page を開かず同じ Page がバッファ本文に追従する
    Examples:
      | 操作 |
      | 次の有効な自動更新 |
      | 再読み込み |

  @REQ-039 @REQ-040
  Scenario: 再取得失敗は同じタブを 404 にする
    Given Disk の Document を表示した後に本文を取得できなくなっている
    When 利用者がその Page を再読み込みする
    Then 同じタブに HTTP 404 が表示され以前の本文は復元されない

  @REQ-041
  Scenario: 再取得失敗後も同じ URL で再試行できる
    Given Page が再取得失敗の HTTP 404 を表示し対象の本文は再び取得可能である
    When 利用者が同じ URL を再読み込みする
    Then 同じ Page に現在の本文が表示される

  @REQ-042
  Scenario Outline: 取得元で既存の描画設定を変えない
    Given <取得元> に同じ本文と既存の描画設定がある
    When 利用者がその Document を表示する
    Then テーマと CSS とタイトルとコード強調と見出し ID と設定が基準実装と一致する
    Examples:
      | 取得元 |
      | Loaded |
      | Disk |

  @REQ-043
  Scenario: 画像パスの既存指定を優先する
    Given 表示 Document と別の場所が画像パスとして指定されている
    When 利用者が画像を含む Document を表示する
    Then 指定した画像パスから画像が表示される

  @REQ-044
  Scenario: 画像指定がなければ表示文書を基準にする
    Given 画像パスの指定がなくリンク元とリンク先に同名で異なる画像がある
    When 利用者がリンク先 Document を表示する
    Then リンク先 Document 基準の画像が表示される

  @REQ-045 @REQ-046
  Scenario Outline: 初回描画後にフラグメントの見出しへ移動する
    Given 表示文字列とは異なる <見出し> を指すフラグメントの DisplayedLink がある
    When 利用者がそのリンクを開く
    Then 初回描画の完了後にフラグメントが指す見出しへ移動する
    Examples:
      | 見出し |
      | URL エンコードした日本語 |
      | 日本語! |
      | Section\|mkdp-fragment |

  @REQ-047
  Scenario: 見出しがなくても本文は表示する
    Given 存在しない見出しをフラグメントに持つ DisplayedLink がある
    When 利用者がそのリンクを開く
    Then 本文は表示され見出し移動だけが省略される

  @REQ-048
  Scenario: 更新時は初回見出しに戻らない
    Given 初回の見出し移動後にエディタのスクロール位置が変わっている
    When 有効な本文更新が起きる
    Then 初回の見出しには戻らず既存の同期スクロールに従う

  @REQ-049
  Scenario: 既存のブラウザ起動設定を維持する
    Given ブラウザ指定と起動関数と接続先と URL 表示設定がある
    When 利用者がプレビューを開始する
    Then 基準実装と同じ設定に従ってプレビューが起動する

  @REQ-050
  Scenario: コマンド開始ページの従来動作を維持する
    Given CommandPage の既存の表示と更新と終了の前提が成立している
    When その前提に対応する操作が起きる
    Then CommandPage の表示と更新と終了条件は基準実装に一致する

  @REQ-051
  Scenario: 非表示だけでは独立ページを閉じない
    Given Loaded の Document を IndependentPage が表示している
    When そのバッファが非表示になる
    Then IndependentPage は本文を表示したまま残る

  @REQ-052
  Scenario: リンク元の自動終了は別文書の独立ページを閉じない
    Given リンク元の CommandPage と別 Document の IndependentPage がある
    When リンク元が自動終了する
    Then 別 Document の IndependentPage は残る

  @REQ-053 @REQ-054
  Scenario Outline: バッファ削除は対象文書の独立ページだけを閉じる
    Given auto_close が <設定> で同じ Loaded Document の複数 IndependentPage と別 Document の Page がある
    When 追従中のバッファを削除する
    Then 対象 Document の全 IndependentPage が閉じ別 Document の IndependentPage は残る
    Examples:
      | 設定 |
      | 有効 |
      | 無効 |

  @REQ-055 @REQ-056 @REQ-057 @REQ-058
  Scenario Outline: 全体停止はすべてのページと古い更新を終了する
    Given 元 Page と Disk 由来と重複と多段の IndependentPage がある
    When <停止操作> を行う
    Then 元とすべての IndependentPage が閉じ古い更新処理は残らない
    Examples:
      | 停止操作 |
      | Stop |
      | Toggle の停止 |
      | エディタ終了 |

  @REQ-059
  Scenario: 即時再開したページを更新できる
    Given プレビュー停止の直後に再開した Page がある
    When 再開後の有効な本文更新が起きる
    Then 再開した Page に現在の本文だけが反映される

  @REQ-060
  Scenario: 即時再開したプレビューも停止できる
    Given プレビュー停止の直後に再開し IndependentPage もある
    When 利用者が Stop を行う
    Then 再開した元と全 IndependentPage が閉じる
