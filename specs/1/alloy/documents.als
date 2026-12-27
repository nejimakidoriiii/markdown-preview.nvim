module documents

sig Document {}
abstract sig Page {
  // REQ-020: Page は一つの Document を表示する。逆向きは複数 Page を許す。
  document: one Document
}
sig CommandPage, IndependentPage extends Page {}

abstract sig PathKind {}
one sig Relative, Absolute, Parent extends PathKind {}
sig DisplayedLink {
  source: one Page,
  target: one Document,
  kind: one PathKind
}
one sig Server {
  permits: Page -> set Document
}

// REQ-017 REQ-018: 信頼する表示済み対応。要求の自己申告からは作らない。
fact displayedAuthorization {
  Server.permits = (~source).target
}

// REQ-035 REQ-036: 同じ Document の Page をすべて、かつそれだけ選ぶ。
fun updateRecipients[d: Document]: set Page {
  document.d
}

pred ordinaryLink {
  some l: DisplayedLink | l.kind = Relative and l.source->l.target in Server.permits
}
pred absoluteLink {
  some l: DisplayedLink | l.kind = Absolute and l.source->l.target in Server.permits
}
pred parentLink {
  some l: DisplayedLink | l.kind = Parent and l.source->l.target in Server.permits
}
pred duplicatePages {
  some disj p, q: IndependentPage | p.document = q.document
}
pred differentDocuments {
  some disj p, q: Page | p.document != q.document
}
pred noDocument {
  some p: Page | no p.document
}
pred multipleDocuments {
  some p: Page | some disj a, b: Document | a + b in p.document
}
pred unauthorizedTarget {
  some p: Page, d: Document |
    p->d in Server.permits and no l: DisplayedLink | l.source = p and l.target = d
}
pred omittedRecipient {
  some p: Page | p not in updateRecipients[p.document]
}
pred foreignRecipient {
  some disj a, b: Document | some p: updateRecipients[a] | p.document = b
}

run ordinaryLink for 5 but exactly 2 Document, exactly 3 Page, exactly 2 DisplayedLink expect 1
run absoluteLink for 5 but exactly 2 Document, exactly 3 Page, exactly 2 DisplayedLink expect 1
run parentLink for 5 but exactly 2 Document, exactly 3 Page, exactly 2 DisplayedLink expect 1
run duplicatePages for 5 but exactly 2 Document, exactly 3 IndependentPage expect 1
run differentDocuments for 5 but exactly 2 Document, exactly 3 Page expect 1
run noDocument for 5 but exactly 2 Document, exactly 3 Page expect 0
run multipleDocuments for 5 but exactly 2 Document, exactly 3 Page expect 0
run unauthorizedTarget for 5 but exactly 2 Document, exactly 3 Page, exactly 2 DisplayedLink expect 0
run omittedRecipient for 5 but exactly 2 Document, exactly 3 Page expect 0
run foreignRecipient for 5 but exactly 2 Document, exactly 3 Page expect 0
