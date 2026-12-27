module pages {
  // 有限の検査領域。製品のページ数・文書数の上限ではない。
  pure val PageIds = Set(0, 1, 2, 3)
  pure val IndependentIds = Set(1, 2, 3)
  pure val DocumentIds = Set(0, 1, 2)
  type Page = { document: int, status: str, body: int, session: int }
  type State = {
    pages: int -> Page, running: bool, exited: bool,
    session: int, handler: int, readyDocument: int,
    tracked: Set[int], errorAt: int, event: str, target: int
  }
  pure val closed: Page = { document: -1, status: "Closed", body: -1, session: 0 }
  pure val initial: State = {
    pages: PageIds.mapBy(i => if (i == 0)
      { document: 0, status: "Body", body: 1, session: 1 } else closed),
    running: true, exited: false, session: 1, handler: 1,
    readyDocument: -1, tracked: Set(0, 1), errorAt: -1, event: "init", target: -1
  }
  var s: State
  action init = s' = initial

  // REQ-019: 成功した本文取得と Page 作成を別の遷移にする。
  action acquire(source: int, document: int): bool = all {
    s.running, s.pages.get(source).status == "Body", s.readyDocument == -1,
    s' = { ...s, readyDocument: document, errorAt: -1, event: "acquire", target: document }
  }

  // REQ-019 REQ-020 REQ-024: クリックは combine による差し替えを行わない。
  action openIndependent(id: int): bool = all {
    s.running, s.readyDocument != -1, s.pages.get(id).status == "Closed",
    s' = { ...s,
      pages: s.pages.set(id, {
        document: s.readyDocument, status: "Body", body: 1, session: s.session
      }),
      readyDocument: -1, event: "openIndependent", target: id
    }
  }

  // REQ-021 REQ-022 REQ-023: 原因の違いは受入仕様で分ける。
  action failedClick(source: int): bool = all {
    s.running, s.pages.get(source).status == "Body",
    s' = { ...s, errorAt: source, event: "failedClick", target: source }
  }

  // REQ-024 REQ-025: combine 有効時の明示コマンドだけを抽象化する。
  action command(document: int): bool = all {
    s.running,
    s' = { ...s,
      pages: s.pages.set(0, {
        document: document, status: "Body", body: 1, session: s.session
      }),
      event: "command", target: document
    }
  }

  // REQ-051 REQ-052: auto_close は CommandPage にだけ適用する。
  action hide(document: int, autoClose: bool): bool = all {
    s.running,
    s' = { ...s,
      pages: s.pages.set(0, if (autoClose and s.pages.get(0).document == document)
        closed else s.pages.get(0)),
      event: "hide", target: document
    }
  }

  // REQ-053 REQ-054: 引数は追従中のバッファの削除通知を表す。
  action deleteBuffer(document: int): bool = all {
    s.running, s.tracked.contains(document),
    s' = { ...s,
      pages: PageIds.mapBy(i =>
        if (IndependentIds.contains(i) and s.pages.get(i).document == document)
          closed else s.pages.get(i)),
      tracked: s.tracked.exclude(Set(document)), event: "deleteBuffer", target: document
    }
  }

  // REQ-059: 現セッションの有効な更新だけを Page に適用する。
  action refresh(document: int): bool = all {
    s.running, s.handler == s.session,
    s' = { ...s,
      pages: PageIds.mapBy(i => {
        val p = s.pages.get(i)
        if (p.status == "Body" and p.document == document)
          { ...p, body: p.body + 1 } else p
      }),
      event: "refresh", target: document
    }
  }

  // REQ-055 REQ-056 REQ-057 REQ-058 REQ-060
  action stop(reason: str): bool = all {
    s.running,
    s' = { ...s, pages: PageIds.mapBy(_ => closed), running: false,
      exited: reason == "Exit", handler: -1, readyDocument: -1,
      event: reason, target: -1
    }
  }

  // REQ-059 REQ-060: Stop/Toggle 後の再開。エディタ終了後の再開は扱わない。
  action restart = all {
    not(s.running), not(s.exited),
    s' = { ...s,
      pages: PageIds.mapBy(i => if (i == 0)
        { document: 0, status: "Body", body: 1, session: s.session + 1 } else closed),
      running: true, session: s.session + 1, handler: s.session + 1,
      readyDocument: -1, errorAt: -1, event: "restart", target: -1
    }
  }

  // REQ-058: 終了前の世代から来た更新要求はページを変更しない。
  // 外部からの遅延要求の観測であり、終了したサーバーの再起動ではない。
  action staleUpdate = s' = { ...s, event: "staleUpdate", target: -1 }

  action step = {
    nondet source = PageIds.oneOf()
    nondet document = DocumentIds.oneOf()
    nondet id = IndependentIds.oneOf()
    nondet autoClose = Set(false, true).oneOf()
    nondet reason = Set("Stop", "Toggle", "Exit").oneOf()
    any {
      acquire(source, document), openIndependent(id), failedClick(source),
      command(document), hide(document, autoClose), deleteBuffer(document),
      refresh(document), stop(reason), restart, staleUpdate
    }
  }

  // REQ-055 REQ-056 REQ-057 REQ-058
  val stoppedClean = not(s.running) implies (
    s.handler == -1 and s.readyDocument == -1 and
    PageIds.forall(i => s.pages.get(i).status == "Closed"))
  // REQ-058 REQ-059
  val currentSession = s.running implies (
    s.handler == s.session and PageIds.forall(i =>
      s.pages.get(i).status == "Body" implies s.pages.get(i).session == s.session))
  val safety = stoppedClean and currentSession
}

// 遷移を制限しない観測用仕様。直前の状態を step の外側で保存する。
module pagesObserver {
  import pages.*
  var before: State
  action observeInit = all { init, before' = initial }
  action observeStep = all { step, before' = s }
  val newIndependent = IndependentIds.filter(i =>
    before.pages.get(i).status == "Closed" and s.pages.get(i).status == "Body")

  // REQ-019: 新規作成直前に本文取得済みでなければ違反。
  val acquiredBeforeOpening = newIndependent.forall(i =>
    before.running and before.readyDocument == s.pages.get(i).document)
  // REQ-020: クリックごとに1個追加し、既存ページは変更しない。
  val oneNewPage = s.event == "openIndependent" implies (
    newIndependent.size() == 1 and PageIds.forall(i =>
      not(newIndependent.contains(i)) implies s.pages.get(i) == before.pages.get(i)))
  // REQ-021 REQ-022 REQ-023
  val failureContract = s.event == "failedClick" implies (
    s.pages == before.pages and s.errorAt == s.target)
  // REQ-024 REQ-025
  val commandIsolation = s.event == "command" implies
    IndependentIds.forall(i => s.pages.get(i) == before.pages.get(i))
  // REQ-051 REQ-052
  val hiddenIsolation = s.event == "hide" implies
    IndependentIds.forall(i => s.pages.get(i) == before.pages.get(i))
  // REQ-053 REQ-054
  val deletionContract = s.event == "deleteBuffer" implies
    IndependentIds.forall(i =>
      if (before.pages.get(i).document == s.target)
        s.pages.get(i).status == "Closed"
      else s.pages.get(i) == before.pages.get(i))
  // REQ-059
  val updateAfterRestart = s.event == "refresh" implies PageIds.forall(i =>
    if (before.pages.get(i).status == "Body" and before.pages.get(i).document == s.target)
      s.pages.get(i).body == before.pages.get(i).body + 1
    else s.pages.get(i) == before.pages.get(i))
  // REQ-055 REQ-056 REQ-057 REQ-058 REQ-060
  val globalStop = Set("Stop", "Toggle", "Exit").contains(s.event) implies stoppedClean
  // REQ-058
  val oldUpdateIgnored = s.event == "staleUpdate" implies
    s.pages == before.pages and s.handler == before.handler
  val transitionContract = safety and acquiredBeforeOpening and oneNewPage and
    failureContract and commandIsolation and hiddenIsolation and deletionContract and
    updateAfterRestart and globalStop and oldUpdateIgnored
}
