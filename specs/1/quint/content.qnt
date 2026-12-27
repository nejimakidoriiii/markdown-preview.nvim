module content {
  pure val DocumentIds = Set(0, 1, 2)
  pure val PageIds = Set(0, 1, 2, 3)
  pure val FastEvents = Set("CursorHold", "CursorHoldI", "CursorMoved", "CursorMovedI")
  pure val SlowEvents = Set("CursorHold", "BufWrite", "InsertLeave")
  type Source = { listed: bool, loaded: bool, buffer: int, disk: int, readable: bool }
  type Page = { document: int, status: str, body: int, origin: str }
  type State = {
    sources: int -> Source, pages: int -> Page, slow: bool,
    event: str, target: int, page: int, trigger: str
  }
  pure def docOf(i: int): int = if (i == 0) 0 else if (i == 3) 2 else 1
  pure def initialSource(d: int): Source = {
    listed: d != 1, loaded: d == 0, buffer: 100 + d, disk: 10 + d, readable: true
  }
  pure def initialPage(i: int): Page = {
    document: docOf(i), status: "Body",
    body: if (i == 0) 100 else 10 + docOf(i),
    origin: if (i == 0) "Loaded" else "Disk"
  }
  pure val initial: State = {
    sources: DocumentIds.mapBy(initialSource), pages: PageIds.mapBy(initialPage),
    slow: false, event: "init", target: -1, page: -1, trigger: ""
  }
  pure def available(src: Source): bool = src.loaded or src.readable
  pure def valueOf(src: Source): int = if (src.loaded) src.buffer else src.disk
  pure def originOf(src: Source): str = if (src.loaded) "Loaded" else "Disk"
  pure def allows(slow: bool, event: str): bool =
    if (slow) SlowEvents.contains(event) else FastEvents.contains(event)
  var s: State
  action init = s' = initial

  action editBuffer(document: int): bool = all {
    s.sources.get(document).loaded,
    s' = { ...s, sources: s.sources.set(document,
      { ...s.sources.get(document), buffer: s.sources.get(document).buffer + 1 }),
      event: "editBuffer", target: document, page: -1
    }
  }
  // REQ-037: ディスクの変更そのものでは Page を変えない。
  action editDisk(document: int): bool = s' = { ...s,
    sources: s.sources.set(document,
      { ...s.sources.get(document), disk: s.sources.get(document).disk + 1 }),
    event: "editDisk", target: document, page: -1
  }
  // REQ-038: 後から Loaded になった時点では既存 Page を差し替えない。
  action loadBuffer(document: int): bool = all {
    not(s.sources.get(document).loaded),
    s' = { ...s, sources: s.sources.set(document,
      { ...s.sources.get(document), listed: true, loaded: true }),
      event: "loadBuffer", target: document, page: -1
    }
  }
  action setReadable(document: int, readable: bool): bool = s' = { ...s,
    sources: s.sources.set(document, { ...s.sources.get(document), readable: readable }),
    event: "setReadable", target: document, page: -1
  }
  action setSlow(slow: bool): bool = s' = { ...s, slow: slow,
    event: "setSlow", target: -1, page: -1
  }

  // REQ-026 REQ-027 REQ-028 REQ-038 REQ-039 REQ-040 REQ-041
  action reload(id: int): bool = {
    val document = s.pages.get(id).document
    val src = s.sources.get(document)
    val p = s.pages.get(id)
    s' = { ...s, pages: s.pages.set(id,
      if (available(src))
        { ...p, status: "Body", body: valueOf(src), origin: originOf(src) }
      else { ...p, status: "NotFound", body: -1, origin: "None" }),
      event: "reload", target: document, page: id
    }
  }

  // REQ-026 REQ-033 REQ-034 REQ-035 REQ-036 REQ-038
  action automaticUpdate(document: int, trigger: str): bool = {
    val src = s.sources.get(document)
    val shouldUpdate = src.loaded and allows(s.slow, trigger)
    s' = { ...s,
      pages: PageIds.mapBy(i => {
        val p = s.pages.get(i)
        if (shouldUpdate and p.document == document and p.status == "Body")
          { ...p, body: src.buffer, origin: "Loaded" } else p
      }),
      event: "automaticUpdate", target: document, page: -1, trigger: trigger
    }
  }

  action step = {
    nondet document = DocumentIds.oneOf()
    nondet id = PageIds.oneOf()
    nondet flag = Set(false, true).oneOf()
    nondet trigger = FastEvents.union(SlowEvents).oneOf()
    any {
      editBuffer(document), editDisk(document), loadBuffer(document),
      setReadable(document, flag), setSlow(flag), reload(id),
      automaticUpdate(document, trigger)
    }
  }

  // REQ-039 REQ-040: 404 は本文のない状態であり、古い本文を保持しない。
  val noOldBody = PageIds.forall(i =>
    s.pages.get(i).status == "NotFound" implies s.pages.get(i).body == -1)
}

module contentObserver {
  import content.*
  var before: State
  action observeInit = all { init, before' = initial }
  action observeStep = all { step, before' = s }

  // REQ-026 REQ-027 REQ-028 REQ-038 REQ-039 REQ-040 REQ-041
  val reloadContract = s.event == "reload" implies {
    val src = before.sources.get(s.target)
    val p = s.pages.get(s.page)
    (p.document == before.pages.get(s.page).document) and
    (if (src.loaded) p.status == "Body" and p.body == src.buffer and p.origin == "Loaded"
     else if (src.readable) p.status == "Body" and p.body == src.disk and p.origin == "Disk"
     else p.status == "NotFound" and p.body == -1) and
    PageIds.forall(i => i == s.page or s.pages.get(i) == before.pages.get(i))
  }

  // REQ-033 REQ-034 REQ-035 REQ-036 REQ-038:
  // 判定は本体の allows 関数を使わず、基準のイベント表から独立に書く。
  val automaticContract = s.event == "automaticUpdate" implies {
    val loaded = before.sources.get(s.target).loaded
    val scheduled = if (before.slow)
      Set("CursorHold", "BufWrite", "InsertLeave").contains(s.trigger)
      else Set("CursorHold", "CursorHoldI", "CursorMoved", "CursorMovedI").contains(s.trigger)
    PageIds.forall(i => {
      val p = before.pages.get(i)
      if (loaded and scheduled and p.document == s.target and p.status == "Body")
        s.pages.get(i).body == before.sources.get(s.target).buffer and
          s.pages.get(i).origin == "Loaded"
      else s.pages.get(i) == p
    })
  }

  // REQ-037 REQ-038
  val sourceChangeKeepsPage = Set("editDisk", "loadBuffer").contains(s.event) implies
    s.pages == before.pages
  val transitionContract = noOldBody and reloadContract and automaticContract and sourceChangeKeepsPage
}
