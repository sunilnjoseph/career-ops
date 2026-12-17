/**
 * Read a tailored CV's HTML as a tree of addressable blocks, and write it back
 * with blocks hidden, reordered, or retexted.
 *
 * The tailored HTML is the artifact the pdf flow renders, so the Studio edits
 * it in place instead of rebuilding it from a payload: the header, the template
 * CSS, and every block the user leaves alone come out byte for byte. The class
 * names are build-cv-html.mjs's markup contract, which the web pdf prompt also
 * fills.
 *
 * @typedef {{id: string, start: number, end: number, inner: [number, number], text: string}} Bullet
 * @typedef {{id: string, inner: [number, number], text: string}} Role
 * @typedef {{id: string, kind: "entry"|"tag"|"text", label: string, start: number, end: number, inner?: [number, number], bullets: Bullet[], role?: Role | null}} Item
 * @typedef {{id: string, title: string, kind: SectionKind, start: number, end: number, items: Item[]}} Section
 * @typedef {"summary"|"competencies"|"experience"|"projects"|"education"|"skills"|"other"} SectionKind
 * @typedef {{html: string, sections: Section[]}} BlockTree
 */

const ENTRY_CLASSES = ["job", "project", "edu-item", "cert-item", "award-item", "skill-item"];
const ENTRY_LABEL_CLASS = { job: "job-company", project: "project-title", "edu-item": "edu-title", "cert-item": "cert-title", "award-item": "award-title", "skill-item": "skill-category" };

const KIND_BY_CLASS = [
  ["summary-text", "summary"],
  ["competency-tag", "competencies"],
  ["job", "experience"],
  ["project", "projects"],
  ["edu-item", "education"],
  ["skill-item", "skills"],
];

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** @param {string} html */
export function htmlText(html) {
  let text = String(html);
  // Tags whose insides cannot hold another "<". Repeat until stable so a nested
  // scrape like <scr<script>ipt> collapses; then drop any leftover angle brackets.
  for (let prev = null; text !== prev; ) {
    prev = text;
    text = text.replace(/<\/?[a-zA-Z!][^<>]*>/g, "");
  }
  text = text.replace(/[<>]/g, " ");
  return text
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (ENTITIES[e]) return ENTITIES[e];
      if (e[0] === "#") return String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** @param {string} text */
export function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function closeOf(html, start, tag) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  return -1;
}

function elementsWithClass(html, from, to, tag, cls) {
  const re = new RegExp(`<${tag}\\b[^>]*class="(?:[^"]*\\s)?${cls}(?:\\s[^"]*)?"[^>]*>`, "gi");
  re.lastIndex = from;
  const out = [];
  for (let m = re.exec(html); m && m.index < to; m = re.exec(html)) {
    const end = closeOf(html, m.index, tag);
    if (end < 0 || end > to) break;
    out.push({ start: m.index, open: m.index + m[0].length, end });
    re.lastIndex = end;
  }
  return out;
}

function innerOf(el, tag) {
  return [el.open, el.end - `</${tag}>`.length];
}

function bulletsIn(html, from, to, prefix) {
  const out = [];
  const re = /<li\b[^>]*>/gi;
  re.lastIndex = from;
  for (let m = re.exec(html); m && m.index < to; m = re.exec(html)) {
    const close = html.indexOf("</li>", m.index);
    if (close < 0 || close > to) break;
    const inner = [m.index + m[0].length, close];
    out.push({ id: `${prefix}b${out.length}`, start: m.index, end: close + 5, inner, text: htmlText(html.slice(...inner)) });
    re.lastIndex = close + 5;
  }
  return out;
}

// A role inside a company whose shared heading is hoisted out of any entry
// div (sunil's grouped-company template leaves every role's own label span
// empty once a standalone heading carries it) has nothing of its own to
// read. Its real label is the nearest earlier occurrence of that label
// class in this section — the shared heading itself, or an earlier role
// that did carry it.
function nearestNonEmptyLabel(html, from, to, labelClass) {
  const re = new RegExp(`class="${labelClass}"[^>]*>([\\s\\S]*?)<`, "g");
  const matches = [...html.slice(from, to).matchAll(re)];
  for (let i = matches.length - 1; i >= 0; i--) {
    const text = htmlText(matches[i][1]);
    if (text) return text;
  }
  return "";
}

// A job entry's own title (sunil pack: `<div class="left designation">{{ROLE}}</div>`,
// plain escaped text, unlike project/education entries whose "designation" div
// wraps a nested title span plus other fields). Null when the entry has no
// such div (another template pack, or a hoisted group's role div the entry
// itself does not carry).
function jobRole(html, itemId, from, to) {
  const re = /class="(?:[^"]*\s)?designation(?:\s[^"]*)?"[^>]*>/;
  const m = re.exec(html.slice(from, to));
  if (!m) return null;
  const innerStart = from + m.index + m[0].length;
  const innerEnd = html.indexOf("</div>", innerStart);
  if (innerEnd < 0 || innerEnd > to) return null;
  return { id: `${itemId}d`, inner: [innerStart, innerEnd], text: htmlText(html.slice(innerStart, innerEnd)) };
}

function sectionKind(body) {
  for (const [cls, kind] of KIND_BY_CLASS) if (new RegExp(`class="(?:[^"]*\\s)?${cls}(?:\\s|")`).test(body)) return kind;
  return "other";
}

/**
 * @param {string} html
 * @returns {BlockTree}
 */
export function parseBlocks(html) {
  const sections = elementsWithClass(html, 0, html.length, "div", "section").map((el, si) => {
    const id = `s${si}`;
    const titleEl = elementsWithClass(html, el.open, el.end, "div", "section-title")[0];
    const title = titleEl ? htmlText(html.slice(...innerOf(titleEl, "div"))) : "";
    const body = html.slice(el.open, el.end);
    const kind = sectionKind(body);
    /** @type {Item[]} */
    let items = [];
    if (kind === "summary") {
      const t = elementsWithClass(html, el.open, el.end, "div", "summary-text")[0];
      if (t) {
        const inner = innerOf(t, "div");
        items = [{ id: `${id}i0`, kind: "text", label: title, start: t.start, end: t.end, bullets: [{ id: `${id}i0b0`, start: t.start, end: t.end, inner, text: htmlText(html.slice(...inner)) }] }];
      }
    } else if (kind === "competencies") {
      items = elementsWithClass(html, el.open, el.end, "span", "competency-tag").map((t, k) => ({ id: `${id}i${k}`, kind: "tag", label: htmlText(html.slice(t.open, t.end)), start: t.start, end: t.end, inner: innerOf(t, "span"), bullets: [] }));
    } else {
      const cls = ENTRY_CLASSES.find((c) => new RegExp(`class="${c}"`).test(body));
      if (cls) {
        items = elementsWithClass(html, el.open, el.end, "div", cls).map((e, k) => {
          const itemId = `${id}i${k}`;
          const labelMatch = new RegExp(`class="${ENTRY_LABEL_CLASS[cls]}"[^>]*>([\\s\\S]*?)</`).exec(html.slice(e.open, e.end));
          let label = htmlText(labelMatch ? labelMatch[1] : html.slice(e.open, e.end)).slice(0, 80);
          if (!label) label = nearestNonEmptyLabel(html, el.open, e.start, ENTRY_LABEL_CLASS[cls]).slice(0, 80);
          const role = cls === "job" ? jobRole(html, itemId, e.open, e.end) : null;
          return { id: itemId, kind: "entry", label: label.replace(/:$/, ""), start: e.start, end: e.end, bullets: bulletsIn(html, e.open, e.end, itemId), role };
        });
      }
    }
    return { id, title, kind, start: el.start, end: el.end, items };
  });
  return { html, sections };
}

/**
 * The visible state of each block. Absent ids keep their source order and text.
 *
 * @typedef {{hidden: Set<string>, order: Record<string, string[]>, text: Record<string, string>}} BlockView
 */

/** @template {{id: string}} T @param {T[]} children @param {string[] | undefined} order @returns {T[]} */
export function arrange(children, order) {
  if (!order) return children;
  const byId = new Map(children.map((c) => [c.id, c]));
  const picked = order.map((id) => byId.get(id)).filter(Boolean);
  return [...picked, ...children.filter((c) => !order.includes(c.id))];
}

function renderRange(html, start, end, children, ordered, hidden, renderChild) {
  const slots = [...children].sort((a, b) => a.start - b.start);
  if (!slots.length) return html.slice(start, end);
  const gaps = slots.slice(1).map((s, k) => html.slice(slots[k].end, s.start));
  const indexOf = new Map(slots.map((s, i) => [s.id, i]));
  const visible = ordered.filter((c) => !hidden.has(c.id));
  let out = html.slice(start, slots[0].start);
  visible.forEach((c, k) => {
    out += renderChild(c);
    if (k >= visible.length - 1) return;
    // The gap right after a hidden slot can carry markup that belongs to
    // neither neighbor (a company heading shared by a grouped company's
    // roles, sitting between the previous entry and the group's first
    // role). Concatenating every original boundary the hidden run spans
    // reattaches that markup to the next surviving slot instead of letting
    // it land on whichever slot happens to sit at this loop position once a
    // sibling in between is hidden. Only applies when both slots are known
    // and still run forward in source order; a reordered slot falls back to
    // the old position-matched gap.
    const from = indexOf.get(c.id);
    const to = indexOf.get(visible[k + 1].id);
    out += from !== undefined && to !== undefined && to > from ? gaps.slice(from, to).join("") : (gaps[Math.min(k, gaps.length - 1)] ?? "\n    ");
  });
  return out + html.slice(slots[slots.length - 1].end, end);
}

/**
 * A bullet or a competency tag that is not in the tailored HTML — one the
 * tailor dropped and the user added back, or one the user typed from
 * scratch. Its id takes part in `view.order` like a source block's.
 *
 * @typedef {{id: string, text: string}} AddedBullet
 */

/**
 * @param {BlockTree} tree
 * @param {BlockView} view
 * @param {{added?: Record<string, AddedBullet[]>, addedTags?: Record<string, AddedBullet[]>}} [extra]
 *   `added`: new bullets for an entry, by item id. `addedTags`: new competency
 *   tags for a section, by section id. Both are placed by `view.order`, after
 *   the source blocks when the order does not name them, and both need at
 *   least one source block in the same parent to anchor the insertion on —
 *   there is no boundary to splice into an empty item or section.
 * @returns {string}
 */
export function renderBlocks(tree, view, extra = {}) {
  const { html } = tree;
  const renderBullet = (b) => {
    const text = view.text[b.id];
    if (text === undefined) return html.slice(b.start, b.end);
    return html.slice(b.start, b.inner[0]) + escapeHtml(text) + html.slice(b.inner[1], b.end);
  };
  // The job title ("designation") sits in the item's own markup before its
  // first bullet, same position regardless of what the bullets below it do
  // (reordered, added to, retexted) — so it is always still a verbatim slice
  // of `html` at `role.inner`, offset from `item.start` the same way `out`'s
  // own prefix is. Applied as one more pass over whatever `out` the bullet
  // logic below produced, rather than folded into it, so a role edit never
  // has to reason about which of that logic's branches ran.
  const withRole = (item, out) => {
    if (!item.role) return out;
    const text = view.text[item.role.id];
    if (text === undefined) return out;
    const from = item.role.inner[0] - item.start;
    const to = item.role.inner[1] - item.start;
    return out.slice(0, from) + escapeHtml(text) + out.slice(to);
  };
  const renderItem = (item) => {
    if (item.inner) {
      const text = view.text[item.id];
      if (text !== undefined) return html.slice(item.start, item.inner[0]) + escapeHtml(text) + html.slice(item.inner[1], item.end);
    }
    if (!item.bullets.length) return withRole(item, html.slice(item.start, item.end));
    const added = item.kind === "entry" ? (extra.added?.[item.id] ?? []).filter((a) => a.text.trim()) : [];
    if (!added.length) return withRole(item, renderRange(html, item.start, item.end, item.bullets, arrange(item.bullets, view.order[item.id]), view.hidden, renderBullet));
    const li = html.slice(item.bullets[0].start, item.bullets[0].inner[0]);
    const fresh = added.map((a) => ({ id: a.id, markup: `${li}${escapeHtml(a.text)}</li>` }));
    /** @type {(Bullet | {id: string, markup: string})[]} */
    const all = [...item.bullets, ...fresh];
    return withRole(item, renderRange(html, item.start, item.end, item.bullets, arrange(all, view.order[item.id]), view.hidden, (c) => ("markup" in c ? c.markup : renderBullet(c))));
  };
  const renderSection = (s) => {
    if (s.items.length && s.items.every((i) => view.hidden.has(i.id))) return "";
    const addedTags = s.kind === "competencies" ? (extra.addedTags?.[s.id] ?? []).filter((a) => a.text.trim()) : [];
    if (!addedTags.length) return renderRange(html, s.start, s.end, s.items, arrange(s.items, view.order[s.id]), view.hidden, renderItem);
    // Mirror an existing tag's own opening/closing markup (same as a new
    // bullet reuses its sibling <li>'s tag, above) instead of a hardcoded
    // `<span class="competency-tag">`: the sunil pack's tags carry a `dot`
    // class that drives the " · " separator between them (.dot + .dot). A
    // plain span without that class gets no separator, which is why an
    // added tag used to need a typed "· " of its own — and that literal
    // character, unlike the CSS-generated one, printed as "|" in the PDF.
    const tagOpen = s.items.length ? html.slice(s.items[0].start, s.items[0].inner[0]) : '<span class="competency-tag">';
    const tagClose = s.items.length ? html.slice(s.items[0].inner[1], s.items[0].end) : "</span>";
    const fresh = addedTags.map((a) => ({ id: a.id, markup: `${tagOpen}${escapeHtml(a.text)}${tagClose}` }));
    /** @type {(Item | {id: string, markup: string})[]} */
    const all = [...s.items, ...fresh];
    return renderRange(html, s.start, s.end, s.items, arrange(all, view.order[s.id]), view.hidden, (c) => ("markup" in c ? c.markup : renderItem(c)));
  };
  return renderRange(html, 0, html.length, tree.sections, arrange(tree.sections, view.order.root), view.hidden, renderSection);
}
