"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Loader2, Pencil, Plus, Sparkles, TriangleAlert, Undo2, X } from "lucide-react";
import { readSavedCliId } from "@/lib/saved-cli";
import { cn } from "@/lib/cn";
import { arrange } from "@/lib/cv-studio/html-blocks.mjs";
import { bulletShown, restoredId, roleShown, wordDiff, type StudioAction, type StudioBullet, type StudioEdits, type StudioItem, type StudioRole, type StudioSection } from "@/lib/cv-studio/studio.mjs";

type Dispatch = (a: StudioAction) => void;
/** A bullet the tailor dropped and the user added back; `index` points into the item's `restorable`. */
type RestoredRow = { id: string; index: number; text: string };
/** A bullet or a skill the user typed from scratch, with no source in cv.md. */
type CustomRow = { id: string; custom: true; text: string };

// Below this overlap a word diff is mostly red and green; the original reads better as its own line.
const REWRITE_FLOOR = 0.45;
type Common = { n: string; edits: StudioEdits; hidden: Set<string>; dispatch: Dispatch };

const iconButton = "inline-flex size-7 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-30 max-sm:size-11";

/** Keywords for a piece of user-typed text, via the same endpoint the bullet editor uses. Empty on any failure. */
async function fetchKeywords(n: string, text: string): Promise<string[]> {
  return fetch(`/api/cv-studio/${encodeURIComponent(n)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "keywords", text }) })
    .then((r) => (r.ok ? (r.json() as Promise<{ keywords: string[] }>) : { keywords: [] }))
    .then((b) => b.keywords, () => []);
}

function MoveButtons({ parent, id, siblings, first, last, dispatch, label }: { parent: string; id: string; siblings: string[]; first: boolean; last: boolean; dispatch: Dispatch; label: string }) {
  return (
    <>
      <button className={iconButton} disabled={first} aria-label={`Move ${label} up`} onClick={() => dispatch({ type: "move", parent, id, by: -1, siblings })}>
        <ArrowUp className="size-3.5" />
      </button>
      <button className={iconButton} disabled={last} aria-label={`Move ${label} down`} onClick={() => dispatch({ type: "move", parent, id, by: 1, siblings })}>
        <ArrowDown className="size-3.5" />
      </button>
    </>
  );
}

function HideButton({ id, hidden, dispatch, label }: { id: string; hidden: boolean; dispatch: Dispatch; label: string }) {
  return (
    <button className={iconButton} aria-label={hidden ? `Show ${label}` : `Hide ${label}`} aria-pressed={hidden} onClick={() => dispatch({ type: "toggle", id })}>
      {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
    </button>
  );
}

function TagPill({ n, sectionId, id, label, isAdded, isHidden, dispatch }: { n: string; sectionId: string; id: string; label: string; isAdded: boolean; isHidden: boolean; dispatch: Dispatch }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (busy) return;
    const text = draft.trim();
    if (!text || text === label) return setEditing(false);
    setBusy(true);
    const keywords = await fetchKeywords(n, text);
    dispatch(isAdded ? { type: "editTag", section: sectionId, id, text, keywords } : { type: "use", id, use: { kind: "custom", text, keywords } });
    setBusy(false);
    setEditing(false);
  };

  if (editing) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-background px-1 py-0.5">
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") setEditing(false);
          }}
          aria-label="Edit skill wording"
          className="w-28 rounded-md border border-border bg-background px-1.5 py-0.5 text-xs text-foreground focus:border-brand focus:outline-none"
        />
        <button disabled={busy} aria-label="Use this wording" onClick={save} className="rounded-full bg-brand p-0.5 text-brand-foreground disabled:opacity-60">
          <Check className="size-3" />
        </button>
        <button aria-label="Cancel" onClick={() => setEditing(false)} className="rounded-full p-0.5 text-muted hover:text-foreground">
          <X className="size-3" />
        </button>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "group inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        isHidden ? "border-dashed border-border text-faint line-through" : isAdded ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300" : "border-brand/30 bg-brand-soft text-brand-text",
      )}
    >
      <button aria-pressed={!isHidden} disabled={isAdded} onClick={() => dispatch({ type: "toggle", id })} title={isAdded ? "Not in your base CV. Make sure it is true before you send it." : undefined}>
        {label}
      </button>
      <button aria-label="Edit skill wording" onClick={() => { setDraft(label); setEditing(true); }} className="opacity-60 hover:opacity-100">
        <Pencil className="size-2.5" />
      </button>
      {isAdded && (
        <button aria-label="Remove skill" onClick={() => dispatch({ type: "removeTag", section: sectionId, id })} className="opacity-60 hover:opacity-100">
          <X className="size-2.5" />
        </button>
      )}
    </span>
  );
}

function AddTagForm({ n, sectionId, dispatch }: { n: string; sectionId: string; dispatch: Dispatch }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const keywords = await fetchKeywords(n, value);
    dispatch({ type: "addTag", section: sectionId, id: crypto.randomUUID(), text: value, keywords });
    setText("");
    setBusy(false);
  };

  return (
    <form
      className="inline-flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={60}
        placeholder="Add skill"
        aria-label="New skill"
        className="w-24 rounded-full border border-dashed border-border bg-background px-2.5 py-0.5 text-xs text-foreground focus:border-brand focus:outline-none"
      />
      <button type="submit" disabled={busy || !text.trim()} aria-label="Add skill" className="inline-flex size-6 items-center justify-center rounded-full text-faint hover:bg-surface-hover hover:text-foreground disabled:opacity-30">
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
      </button>
    </form>
  );
}

export function SectionCard({ section, siblings, first, last, ...common }: Common & { section: StudioSection; siblings: string[]; first: boolean; last: boolean }) {
  const { n, hidden, dispatch, edits } = common;
  const isHidden = hidden.has(section.id);
  const items = arrange(section.items, edits.order[section.id]);
  const addedTags = edits.addedTags[section.id] ?? [];
  const tagRows = arrange([...items, ...addedTags.map((t) => ({ id: t.id, custom: true as const, text: t.text }))] as (StudioItem | CustomRow)[], edits.order[section.id]);
  return (
    <section aria-label={section.title} className={cn("rounded-2xl border border-border bg-surface/40 px-4 py-3 transition-opacity", isHidden && "opacity-50")}>
      <header className="flex items-center gap-1">
        <h2 className="flex-1 font-mono text-xs uppercase tracking-[0.16em] text-faint">{section.title || "Section"}</h2>
        <MoveButtons parent="root" id={section.id} siblings={siblings} first={first} last={last} dispatch={dispatch} label={`${section.title} section`} />
        <HideButton id={section.id} hidden={isHidden} dispatch={dispatch} label={`${section.title} section`} />
      </header>
      {!isHidden && section.kind === "competencies" && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {tagRows.map((t) =>
            "custom" in t ? (
              <TagPill key={t.id} n={n} sectionId={section.id} id={t.id} label={t.text} isAdded isHidden={false} dispatch={dispatch} />
            ) : (
              <TagPill key={t.id} n={n} sectionId={section.id} id={t.id} label={t.label} isAdded={false} isHidden={hidden.has(t.id)} dispatch={dispatch} />
            ),
          )}
          <AddTagForm n={n} sectionId={section.id} dispatch={dispatch} />
        </div>
      )}
      {!isHidden && section.kind !== "competencies" && (
        <div className="mt-1 divide-y divide-border/60">
          {items.map((item, k) => (
            <ItemBlock key={item.id} item={item} section={section} siblings={items.map((i) => i.id)} first={k === 0} last={k === items.length - 1} {...common} />
          ))}
        </div>
      )}
    </section>
  );
}

function ItemBlock({ item, section, siblings, first, last, ...common }: Common & { item: StudioItem; section: StudioSection; siblings: string[]; first: boolean; last: boolean }) {
  const { n, hidden, dispatch, edits } = common;
  const isHidden = hidden.has(item.id);
  const restored = edits.restored[item.id] ?? [];
  const custom = edits.added[item.id] ?? [];
  // Added-back and freshly typed bullets join the tailored ones in one ordered list, so they move like any other.
  const added: RestoredRow[] = restored.filter((idx) => item.restorable[idx]).map((idx) => ({ id: restoredId(item.id, idx), index: idx, text: item.restorable[idx].text }));
  const typed: CustomRow[] = custom.map((c) => ({ id: c.id, custom: true, text: c.text }));
  const rows = arrange([...item.bullets, ...added, ...typed] as (StudioBullet | RestoredRow | CustomRow)[], edits.order[item.id]);
  const rowIds = rows.map((r) => r.id);
  const movable = item.kind === "entry";
  const showHeader = item.kind === "entry";
  return (
    <div className={cn("py-2", isHidden && "opacity-50")}>
      {showHeader && (
        <div className="flex items-center gap-1">
          <p className="flex-1 truncate text-sm font-medium text-foreground">{item.label}</p>
          {section.items.length > 1 && <MoveButtons parent={section.id} id={item.id} siblings={siblings} first={first} last={last} dispatch={dispatch} label={item.label} />}
          <HideButton id={item.id} hidden={isHidden} dispatch={dispatch} label={item.label} />
        </div>
      )}
      {!isHidden && item.role && <RoleRow n={n} role={item.role} edits={edits} dispatch={dispatch} />}
      {!isHidden && (
        <ul className="mt-1 space-y-1.5">
          {rows.map((b, k) =>
            "index" in b ? (
              <li key={b.id} data-bullet={b.id} className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm">
                <span className="flex-1 text-foreground">{b.text}</span>
                {movable && <MoveButtons parent={item.id} id={b.id} siblings={rowIds} first={k === 0} last={k === rows.length - 1} dispatch={dispatch} label="added-back bullet" />}
                <button className={iconButton} aria-label="Remove the added-back bullet" onClick={() => dispatch({ type: "unrestore", item: item.id, index: b.index })}>
                  <Undo2 className="size-3.5" />
                </button>
              </li>
            ) : "custom" in b ? (
              <CustomBulletRow key={b.id} n={n} itemId={item.id} id={b.id} text={b.text} siblings={rowIds} first={k === 0} last={k === rows.length - 1} movable={movable} dispatch={dispatch} />
            ) : (
              <BulletRow key={b.id} bullet={b} parent={item.id} siblings={rowIds} first={k === 0} last={k === rows.length - 1} movable={movable} {...common} />
            ),
          )}
          {item.restorable.map((r, idx) =>
            restored.includes(idx) ? null : (
              <li key={`r${idx}`} className="flex items-start gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-faint">
                <span className="flex-1">
                  <span className="mr-1.5 text-[10px] font-medium uppercase tracking-wide">Dropped by the tailor</span>
                  {r.text}
                </span>
                <button className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted hover:border-brand/40 hover:text-brand-text" onClick={() => dispatch({ type: "restore", item: item.id, index: idx })}>
                  <Plus className="size-3" /> Add back
                </button>
              </li>
            ),
          )}
          {/* The renderer anchors a new bullet on the item's first source bullet, same constraint as "Add back" above. */}
          {movable && item.bullets.length > 0 && <AddBulletForm n={n} itemId={item.id} dispatch={dispatch} />}
        </ul>
      )}
    </div>
  );
}

/** A job entry's own title ("Product Lead — Vertical AI Agents & Banking Infrastructure"), editable the same way a bullet's wording is. */
function RoleRow({ n, role, edits, dispatch }: { n: string; role: StudioRole; edits: StudioEdits; dispatch: Dispatch }) {
  const shown = roleShown(role, edits);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(shown.text);
  const [busy, setBusy] = useState(false);

  const saveDraft = async () => {
    if (busy) return;
    const text = draft.trim();
    if (!text || text === shown.text) return setEditing(false);
    setBusy(true);
    const keywords = await fetchKeywords(n, text);
    dispatch({ type: "use", id: role.id, use: { kind: "custom", text, keywords } });
    setBusy(false);
    setEditing(false);
  };

  return (
    <div className="mt-0.5">
      {editing ? (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveDraft();
              if (e.key === "Escape") setEditing(false);
            }}
            aria-label="Edit designation"
            className="flex-1 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground focus:border-brand focus:outline-none"
          />
          <button disabled={busy} onClick={saveDraft} className="rounded-full bg-brand px-2.5 py-0.5 text-xs font-medium text-brand-foreground disabled:opacity-60">
            Save
          </button>
          <button onClick={() => setEditing(false)} className="rounded-full px-2.5 py-0.5 text-xs text-muted hover:text-foreground">
            Cancel
          </button>
        </div>
      ) : (
        <div className="group flex items-center gap-1">
          <p className="flex-1 truncate text-sm text-muted">{shown.text}</p>
          <button
            className={iconButton}
            aria-label="Edit designation"
            onClick={() => {
              setDraft(shown.text);
              setEditing(true);
            }}
          >
            <Pencil className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function BulletRow({ n, bullet, parent, siblings, first, last, movable, edits, hidden, dispatch }: Common & { bullet: StudioBullet; parent: string; siblings: string[]; first: boolean; last: boolean; movable: boolean }) {
  const shown = bulletShown(bullet, edits);
  const isHidden = hidden.has(bullet.id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(shown.text);
  const [busy, setBusy] = useState(false);
  const [rewriting, setRewriting] = useState(false);

  const saveDraft = async () => {
    if (busy) return;
    const text = draft.trim();
    if (!text || text === shown.text) return setEditing(false);
    setBusy(true);
    const keywords = await fetchKeywords(n, text);
    dispatch({ type: "use", id: bullet.id, use: { kind: "custom", text, keywords } });
    setBusy(false);
    setEditing(false);
  };

  return (
    <li data-bullet={bullet.id} className={cn("group rounded-lg border px-3 py-2 text-sm transition-colors", isHidden ? "border-dashed border-border opacity-50" : "border-transparent hover:border-border")}>
      {editing ? (
        <div>
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveDraft();
              if (e.key === "Escape") setEditing(false);
            }}
            rows={3}
            aria-label="Edit bullet"
            className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground focus:border-brand focus:outline-none"
          />
          <div className="mt-1.5 flex gap-2">
            <button disabled={busy} onClick={saveDraft} className="rounded-full bg-brand px-3 py-0.5 text-xs font-medium text-brand-foreground disabled:opacity-60">
              Use this wording
            </button>
            <button onClick={() => setEditing(false)} className="rounded-full px-3 py-0.5 text-xs text-muted hover:text-foreground">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className={cn("leading-relaxed", isHidden ? "text-faint line-through" : "text-foreground")}>
          {shown.source === "tailored" && bullet.change === "edited" && bullet.base !== null && bullet.similarity >= REWRITE_FLOOR ? <Diff before={bullet.base} after={bullet.tailored} /> : shown.text}
        </p>
      )}
      {!editing && shown.source === "tailored" && bullet.change === "edited" && bullet.base !== null && bullet.similarity < REWRITE_FLOOR && (
        <p className="mt-1 text-xs text-faint">
          <span className="font-medium uppercase tracking-wide">Rewritten from</span> {bullet.base}
        </p>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {bullet.change === "new" && shown.source === "tailored" && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-800 dark:text-amber-300" title="No matching bullet in cv.md. Make sure it is true before you send it.">
            <TriangleAlert className="size-3" /> Not in your base CV
          </span>
        )}
        {shown.source === "tailored" &&
          bullet.drivenBy.map((k) => (
            <span key={k} className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] text-brand-text" title="Job keyword this rewrite added">
              +{k}
            </span>
          ))}
        {shown.source === "custom" && <span className="rounded-full bg-surface-hover px-2 py-0.5 text-[11px] text-muted">Your wording</span>}
        <span className="flex-1" />
        {bullet.base !== null && bullet.change !== "same" && (
          <div role="radiogroup" aria-label="Wording" className="inline-flex rounded-full border border-border p-0.5 text-[11px]">
            {(["tailored", "base"] as const).map((kind) => (
              <button
                key={kind}
                role="radio"
                aria-checked={shown.source === kind}
                onClick={() => dispatch({ type: "use", id: bullet.id, use: { kind } })}
                className={cn("rounded-full px-2 py-0.5 transition-colors", shown.source === kind ? "bg-brand-soft font-medium text-brand-text" : "text-muted hover:text-foreground")}
              >
                {kind === "tailored" ? "Tailored" : "Original"}
              </button>
            ))}
          </div>
        )}
        <button className={iconButton} aria-label="Rewrite with AI" aria-expanded={rewriting} onClick={() => setRewriting((v) => !v)}>
          <Sparkles className="size-3.5" />
        </button>
        <button
          className={iconButton}
          aria-label="Edit wording"
          onClick={() => {
            setDraft(shown.text);
            setEditing(true);
          }}
        >
          <Pencil className="size-3.5" />
        </button>
        {movable && <MoveButtons parent={parent} id={bullet.id} siblings={siblings} first={first} last={last} dispatch={dispatch} label="bullet" />}
        {movable && <HideButton id={bullet.id} hidden={isHidden} dispatch={dispatch} label="bullet" />}
      </div>
      {rewriting && <RewritePanel n={n} bullet={bullet} current={shown.text} onUse={(text, keywords) => { dispatch({ type: "use", id: bullet.id, use: { kind: "custom", text, keywords } }); setRewriting(false); }} />}
    </li>
  );
}

function CustomBulletRow({ n, itemId, id, text, siblings, first, last, movable, dispatch }: { n: string; itemId: string; id: string; text: string; siblings: string[]; first: boolean; last: boolean; movable: boolean; dispatch: Dispatch }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (busy) return;
    const value = draft.trim();
    if (!value || value === text) return setEditing(false);
    setBusy(true);
    const keywords = await fetchKeywords(n, value);
    dispatch({ type: "editAdded", item: itemId, id, text: value, keywords });
    setBusy(false);
    setEditing(false);
  };

  return (
    <li data-bullet={id} className="group rounded-lg border border-transparent px-3 py-2 text-sm transition-colors hover:border-border">
      {editing ? (
        <div>
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
              if (e.key === "Escape") setEditing(false);
            }}
            rows={3}
            aria-label="Edit bullet"
            className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground focus:border-brand focus:outline-none"
          />
          <div className="mt-1.5 flex gap-2">
            <button disabled={busy} onClick={save} className="rounded-full bg-brand px-3 py-0.5 text-xs font-medium text-brand-foreground disabled:opacity-60">
              Use this wording
            </button>
            <button onClick={() => setEditing(false)} className="rounded-full px-3 py-0.5 text-xs text-muted hover:text-foreground">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="leading-relaxed text-foreground">{text}</p>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-800 dark:text-amber-300" title="No matching bullet in cv.md. Make sure it is true before you send it.">
          <TriangleAlert className="size-3" /> Not in your base CV
        </span>
        <span className="flex-1" />
        {!editing && (
          <button className={iconButton} aria-label="Edit wording" onClick={() => { setDraft(text); setEditing(true); }}>
            <Pencil className="size-3.5" />
          </button>
        )}
        {movable && <MoveButtons parent={itemId} id={id} siblings={siblings} first={first} last={last} dispatch={dispatch} label="bullet" />}
        <button className={iconButton} aria-label="Remove bullet" onClick={() => dispatch({ type: "removeAdded", item: itemId, id })}>
          <X className="size-3.5" />
        </button>
      </div>
    </li>
  );
}

function AddBulletForm({ n, itemId, dispatch }: { n: string; itemId: string; dispatch: Dispatch }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const keywords = await fetchKeywords(n, value);
    dispatch({ type: "add", item: itemId, id: crypto.randomUUID(), text: value, keywords });
    setText("");
    setBusy(false);
    setAdding(false);
  };

  if (!adding) {
    return (
      <li>
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2 py-0.5 text-xs text-muted hover:border-brand/40 hover:text-brand-text">
          <Plus className="size-3" /> Add bullet
        </button>
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-dashed border-border px-3 py-2 text-sm">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add();
          if (e.key === "Escape") setAdding(false);
        }}
        rows={2}
        placeholder="Type a new bullet. Make sure it's true before you send it."
        aria-label="New bullet"
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground focus:border-brand focus:outline-none"
      />
      <div className="mt-1.5 flex gap-2">
        <button disabled={busy || !text.trim()} onClick={add} className="rounded-full bg-brand px-3 py-0.5 text-xs font-medium text-brand-foreground disabled:opacity-60">
          Add bullet
        </button>
        <button onClick={() => { setAdding(false); setText(""); }} className="rounded-full px-3 py-0.5 text-xs text-muted hover:text-foreground">
          Cancel
        </button>
      </div>
    </li>
  );
}

type Proposal = { kind: "idle" } | { kind: "running" } | { kind: "ready"; text: string; keywords: string[]; warning: string | null } | { kind: "failed"; error: string };
const QUICK = ["Shorter", "Lead with the result", "Plainer wording", "Use a job keyword only if it is true"];

function RewritePanel({ n, bullet, current, onUse }: { n: string; bullet: StudioBullet; current: string; onUse: (text: string, keywords: string[]) => void }) {
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<Proposal>({ kind: "idle" });
  const run = async (text: string) => {
    if (proposal.kind === "running") return;
    const cliId = readSavedCliId();
    if (!cliId) return setProposal({ kind: "failed", error: "No AI CLI is set up. Choose one in Config, or edit the wording by hand." });
    setProposal({ kind: "running" });
    try {
      const r = await fetch(`/api/cv-studio/${encodeURIComponent(n)}/rewrite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bulletId: bullet.id, instruction: text, cliId }) });
      const body = (await r.json().catch(() => ({}))) as { text?: string; keywords?: string[]; warning?: string | null; error?: string };
      setProposal(r.ok && body.text ? { kind: "ready", text: body.text, keywords: body.keywords ?? [], warning: body.warning ?? null } : { kind: "failed", error: body.error ?? "The rewrite failed." });
    } catch {
      setProposal({ kind: "failed", error: "The rewrite failed. Is the dashboard still running?" });
    }
  };
  return (
    <div className="mt-2 rounded-lg border border-brand/30 bg-brand-soft/40 p-2.5" data-testid="rewrite-panel">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (instruction.trim()) run(instruction.trim());
        }}
      >
        <input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          maxLength={300}
          placeholder="How should this bullet change?"
          aria-label="Rewrite instruction"
          className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground focus:border-brand focus:outline-none"
        />
        <button type="submit" disabled={proposal.kind === "running" || !instruction.trim()} className="inline-flex items-center gap-1 rounded-full bg-brand px-3 py-1 text-xs font-medium text-brand-foreground disabled:opacity-50">
          {proposal.kind === "running" ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />} Rewrite
        </button>
      </form>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {QUICK.map((q) => (
          <button key={q} type="button" disabled={proposal.kind === "running"} onClick={() => { setInstruction(q); run(q); }} className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-muted hover:border-brand/40 hover:text-brand-text disabled:opacity-50">
            {q}
          </button>
        ))}
      </div>
      {proposal.kind === "running" && <p className="mt-2 text-xs text-muted">Your AI CLI is drafting a rewrite. This uses tokens and can take a minute.</p>}
      {proposal.kind === "failed" && <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">{proposal.error}</p>}
      {proposal.kind === "ready" && (
        <div className="mt-2 rounded-md border border-border bg-background p-2 text-sm">
          <p className="leading-relaxed text-foreground" aria-label="Suggested rewrite">
            <Diff before={current} after={proposal.text} />
          </p>
          {proposal.warning && <p role="status" className="mt-1.5 text-xs text-amber-800 dark:text-amber-300">{proposal.warning}. It could read or change files while drafting this.</p>}
          <div className="mt-1.5 flex gap-2">
            <button onClick={() => onUse(proposal.text, proposal.keywords)} className="rounded-full bg-brand px-3 py-0.5 text-xs font-medium text-brand-foreground">Accept</button>
            <button onClick={() => setProposal({ kind: "idle" })} className="rounded-full px-3 py-0.5 text-xs text-muted hover:text-foreground">Reject</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Diff({ before, after }: { before: string; after: string }) {
  return (
    <>
      {wordDiff(before, after).map((part, k) =>
        part.op === "same" ? (
          <span key={k}>{part.text}</span>
        ) : part.op === "del" ? (
          <del key={k} className="rounded bg-red-500/10 text-red-700 decoration-red-400/70 dark:text-red-300">{part.text}</del>
        ) : (
          <ins key={k} className="rounded bg-emerald-500/15 text-emerald-800 no-underline dark:text-emerald-300">{part.text}</ins>
        ),
      )}
    </>
  );
}
