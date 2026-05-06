import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarDays,
  Check,
  GripVertical,
  ListOrdered,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react";

const STORAGE_KEY = "priority-tracker-v8";
const LEGACY_KEYS = ["priority-tracker-v7", "priority-tracker-v5", "priority-tracker-v4"];
const VALUES = [1, 2, 3, 4, 5];
const nowIso = () => new Date().toISOString();
const rankStyles = {
  5: {
    label: "Critical",
    chip: "border-emerald-900 bg-emerald-900 text-white",
    bar: "bg-emerald-800",
    rail: "bg-emerald-700",
    soft: "border-emerald-200 bg-emerald-50 text-emerald-900",
    segment: "border-emerald-900 bg-emerald-900 text-white shadow-sm",
  },
  4: {
    label: "High",
    chip: "border-emerald-500 bg-emerald-500 text-white",
    bar: "bg-emerald-500",
    rail: "bg-emerald-500",
    soft: "border-emerald-200 bg-emerald-50 text-emerald-800",
    segment: "border-emerald-500 bg-emerald-500 text-white shadow-sm",
  },
  3: {
    label: "Medium",
    chip: "border-amber-300 bg-amber-300 text-amber-950",
    bar: "bg-amber-400",
    rail: "bg-amber-400",
    soft: "border-amber-200 bg-amber-50 text-amber-900",
    segment: "border-amber-300 bg-amber-300 text-amber-950 shadow-sm",
  },
  2: {
    label: "Low",
    chip: "border-rose-300 bg-rose-200 text-rose-900",
    bar: "bg-rose-300",
    rail: "bg-rose-300",
    soft: "border-rose-200 bg-rose-50 text-rose-900",
    segment: "border-rose-300 bg-rose-200 text-rose-900 shadow-sm",
  },
  1: {
    label: "Backlog",
    chip: "border-rose-800 bg-rose-800 text-white",
    bar: "bg-rose-700",
    rail: "bg-rose-700",
    soft: "border-rose-200 bg-rose-50 text-rose-900",
    segment: "border-rose-800 bg-rose-800 text-white shadow-sm",
  },
};

function uid() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const clamp = (n, min = 1, max = 5) => Math.max(min, Math.min(max, Number(n) || min));
const dateKey = (d) => new Date(d).toISOString().slice(0, 10);
const fmtDate = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const fmtDateTime = (d) =>
  new Date(d).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const seed = [
  ["Finalize MBA decision framework", 5],
  ["Prep for Monday leadership meeting", 5],
  ["Plan Austin activities", 4],
  ["Book dinner reservation", 3],
  ["Research travel card benefits", 3],
].map(([text, rank], i) => ({ id: uid(), text, rank, tieOrder: i, createdAt: nowIso() }));

function timeOnList(createdAt, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - new Date(createdAt).getTime()) / 60000));
  if (mins < 60) return `${mins}m on list`;
  if (mins < 1440) return `${Math.max(1, Math.round(mins / 60))}h on list`;
  return `${Math.max(1, Math.round(mins / 1440))}d on list`;
}

function sortItems(items) {
  return [...items].sort((a, b) => b.rank - a.rank || a.tieOrder - b.tieOrder);
}

function normalize(items) {
  const groups = {};
  sortItems(items).forEach((item) => {
    const rank = clamp(item.rank);
    (groups[rank] ||= []).push({ ...item, rank, createdAt: item.createdAt || nowIso() });
  });
  return Object.entries(groups)
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .flatMap(([rank, group]) =>
      group.map((item, tieOrder) => ({ ...item, rank: Number(rank), tieOrder }))
    );
}

function byRank(items) {
  return sortItems(items).reduce((acc, item) => {
    (acc[item.rank] ||= []).push(item);
    return acc;
  }, {});
}

function insertAtRank(items, item, rank, index) {
  const groups = byRank(items);
  const next = [...(groups[rank] || [])];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, { ...item, rank });
  groups[rank] = next;
  return normalize(
    Object.entries(groups).flatMap(([r, group]) => group.map((x) => ({ ...x, rank: Number(r) })))
  );
}

function inferRank(list, index) {
  const above = list[index - 1];
  const below = list[index + 1];
  if (!above && !below) return 3;
  if (!above) return 5;
  if (!below) return 1;
  if (above.rank === below.rank) return above.rank;
  return above.rank - below.rank > 1 ? clamp(above.rank - 1) : below.rank;
}

function reorder(items, id, to) {
  const list = sortItems(items);
  const from = list.findIndex((x) => x.id === id);
  if (from < 0 || from === to) return items;
  const next = [...list];
  const [moving] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moving);
  next[to] = { ...next[to], rank: inferRank(next, to) };
  return normalize(next);
}

function IconButton({ onClick, label, title, tone = "slate", children }) {
  const tones = {
    slate: "text-slate-600 hover:border-slate-300 hover:text-slate-900",
    green: "text-slate-600 hover:border-emerald-200 hover:text-emerald-700",
    rose: "text-slate-500 hover:border-rose-200 hover:text-rose-600",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={title}
      className={`rounded-lg border border-slate-200 bg-white p-2 transition ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

function ValueChip({ rank, editable = false, onChange }) {
  const cls = `flex h-11 min-w-14 items-center justify-center rounded-xl border text-sm font-semibold shadow-sm ${rankStyles[rank].chip}`;
  return editable ? (
    <select
      value={rank}
      onChange={(e) => onChange?.(Number(e.target.value))}
      className={`${cls} cursor-pointer appearance-none px-3 text-center outline-none hover:opacity-90`}
      aria-label="Edit task value"
    >
      {VALUES.map((v) => (
        <option key={v} value={v} className="bg-white text-slate-900">
          {v}
        </option>
      ))}
    </select>
  ) : (
    <div className={cls}>{rank}</div>
  );
}

function PriorityMarker({ rank, editable = false, onChange }) {
  const styles = rankStyles[rank];
  return (
    <div className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl border shadow-sm ${styles.chip}`}>
      <span className="text-[10px] font-semibold uppercase leading-none opacity-80">Value</span>
      {editable ? (
        <select
          value={rank}
          onChange={(e) => onChange?.(Number(e.target.value))}
          className="mt-1 w-full cursor-pointer appearance-none bg-transparent text-center text-2xl font-semibold leading-none outline-none"
          aria-label="Edit task value"
        >
          {VALUES.map((v) => (
            <option key={v} value={v} className="bg-white text-slate-900">
              {v}
            </option>
          ))}
        </select>
      ) : (
        <span className="mt-1 text-2xl font-semibold leading-none">{rank}</span>
      )}
    </div>
  );
}

function RankSelector({ value, onChange }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-1.5">
      <div className="mb-1 flex items-center gap-2 px-1 text-xs font-medium text-slate-500">
        <ListOrdered className="h-3.5 w-3.5" />
        <span>Value</span>
      </div>
      <div className="grid grid-cols-5 gap-1">
        {VALUES.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            aria-pressed={value === v}
            title={`${rankStyles[v].label} value ${v}`}
            className={`h-9 rounded-lg border px-3 text-sm font-semibold transition ${
              value === v
                ? rankStyles[v].segment
                : "border-transparent bg-slate-50 text-slate-600 hover:border-slate-200 hover:bg-white"
            }`}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

function RankHeader({ rank, count }) {
  const styles = rankStyles[rank];
  return (
    <div className={`flex items-center justify-between rounded-xl border px-3 py-2 ${styles.soft}`}>
      <div className="flex items-center gap-2">
        <span className={`h-2.5 w-2.5 rounded-full ${styles.rail}`} />
        <span className="text-sm font-semibold">
          Value {rank} · {styles.label}
        </span>
      </div>
      <span className="text-xs font-medium">
        {count} item{count === 1 ? "" : "s"}
      </span>
    </div>
  );
}

function EmptyState({ icon: Icon, title, body, action }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm">
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-3 text-sm font-semibold text-slate-900">{title}</div>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

function EditableTitle({ item, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.text);
  const ref = useRef(null);

  useEffect(() => setDraft(item.text), [item.text]);
  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus();
      ref.current.select();
    }
  }, [editing]);

  const commit = () => {
    const next = draft.trim();
    if (next) onSave(item.id, next);
    else setDraft(item.text);
    setEditing(false);
  };

  return editing ? (
    <input
      ref={ref}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") {
          setDraft(item.text);
          setEditing(false);
        }
      }}
      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-semibold text-slate-900 outline-none focus:border-slate-900"
    />
  ) : (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="text-left text-base font-semibold leading-snug text-slate-900 underline-offset-4 hover:text-slate-700 hover:underline"
      title="Click to edit"
    >
      {item.text}
    </button>
  );
}

function StatCard({ label, value, sub }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      <div className="mt-2 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

function NowPanel({ item, onComplete }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm text-slate-300">Now</div>
        {item ? <PriorityMarker rank={item.rank} /> : null}
      </div>
      <div className="mt-5">
        <div className="text-2xl font-semibold leading-tight">
          {item ? item.text : "Nothing on deck"}
        </div>
        <div className="mt-2 text-sm text-slate-300">
          {item ? `${rankStyles[item.rank].label} priority · ${timeOnList(item.createdAt)}` : "Add your first priority to start the ladder."}
        </div>
      </div>
      {item ? (
        <button
          type="button"
          onClick={() => onComplete(item.id)}
          className="mt-5 inline-flex w-full items-center justify-center rounded-xl border border-emerald-300/30 bg-emerald-400 px-3 py-3 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
        >
          <Check className="mr-2 h-4 w-4" />
          Complete top priority
        </button>
      ) : null}
    </div>
  );
}

function TieBreakModal({ placement, onAnswer, onClose }) {
  if (!placement) return null;
  const mid = Math.floor((placement.low + placement.high) / 2);
  const candidate = placement.group[mid];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Tie-break for value {placement.item.rank}
            </div>
            <h2 className="text-xl font-semibold text-slate-900">
              Place “{placement.item.text}” among the other items with value {placement.item.rank}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              The app compares against the middle item first so you can place tied priorities quickly.
            </p>
          </div>
          <IconButton onClick={onClose} label="Close" title="Close">
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        <div className="grid gap-5 md:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 text-sm font-medium text-slate-700">Current items with this value</div>
            <div className="space-y-2">
              {placement.group.map((item, idx) => (
                <div
                  key={item.id}
                  className={`rounded-xl border px-4 py-3 text-sm ${
                    item.id === candidate.id
                      ? "border-slate-900 bg-white shadow-sm"
                      : "border-slate-200 bg-white/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-slate-800">{item.text}</span>
                    {item.id === candidate.id && (
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-medium text-white">
                        compare here
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Position {idx + 1} within value {placement.item.rank}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-medium text-slate-700">Decision</div>
            <p className="mt-3 text-base font-semibold text-slate-900">
              Should “{placement.item.text}” be ranked higher than “{candidate.text}”? 
            </p>
            <div className="mt-5 grid gap-3">
              <button
                onClick={() => onAnswer(true)}
                className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:-translate-y-0.5"
              >
                Yes, higher
              </button>
              <button
                onClick={() => onAnswer(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                No, lower
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PriorityTrackerApp() {
  const [items, setItems] = useState(seed);
  const [done, setDone] = useState([]);
  const [tab, setTab] = useState("active");
  const [text, setText] = useState("");
  const [rank, setRank] = useState(3);
  const [dragId, setDragId] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  const [placement, setPlacement] = useState(null);
  const [now, setNow] = useState(Date.now());
  const newPriorityRef = useRef(null);

  useEffect(() => {
    try {
      const raw = [STORAGE_KEY, ...LEGACY_KEYS].map((k) => localStorage.getItem(k)).find(Boolean);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setItems(normalize(parsed));
        return;
      }
      setItems(Array.isArray(parsed?.activeItems) ? normalize(parsed.activeItems) : seed);
      setDone(Array.isArray(parsed?.completedItems) ? parsed.completedItems : []);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ activeItems: normalize(items), completedItems: done })
      );
    } catch {}
  }, [items, done]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const sorted = useMemo(() => sortItems(items), [items]);
  const grouped = useMemo(() => byRank(sorted), [sorted]);
  const top = sorted[0];

  const completedByDay = useMemo(() => {
    const days = done.reduce((acc, item) => {
      const key = dateKey(item.completedAt);
      const day = acc[key] || (acc[key] = { dateKey: key, totalValue: 0, count: 0, items: [] });
      day.totalValue += Number(item.rank) || 0;
      day.count += 1;
      day.items.push(item);
      return acc;
    }, {});
    return Object.values(days)
      .map((day) => ({
        ...day,
        items: day.items.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)),
      }))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [done]);

  const stats = useMemo(() => {
    const totalValue = done.reduce((sum, item) => sum + (Number(item.rank) || 0), 0);
    const today = completedByDay.find((d) => d.dateKey === dateKey(nowIso()));
    const bestDay = [...completedByDay].sort(
      (a, b) => b.totalValue - a.totalValue || b.dateKey.localeCompare(a.dateKey)
    )[0];
    return {
      totalValue,
      totalCount: done.length,
      todayValue: today?.totalValue || 0,
      todayCount: today?.count || 0,
      avgPerDay: completedByDay.length ? (totalValue / completedByDay.length).toFixed(1) : "0.0",
      bestDay,
    };
  }, [done, completedByDay]);

  const patchItem = (id, patch, renormalize = false) => {
    const updater = (list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item));
    setItems((v) => (renormalize ? normalize(updater(v)) : updater(v)));
  };

  const addItem = () => {
    const nextText = text.trim();
    if (!nextText) return;
    const item = { id: uid(), text: nextText, rank: clamp(rank), tieOrder: 0, createdAt: nowIso() };
    const same = grouped[item.rank] || [];
    if (!same.length) {
      setItems((v) => normalize([...v, item]));
      setText("");
      setTab("active");
      return;
    }
    setPlacement({ item, group: same.map((x) => ({ ...x })), low: 0, high: same.length });
    setTab("active");
  };

  const answerPlacement = (higher) => {
    if (!placement) return;
    const mid = Math.floor((placement.low + placement.high) / 2);
    const next = higher ? { ...placement, high: mid } : { ...placement, low: mid + 1 };
    if (next.low >= next.high) {
      setItems((v) => insertAtRank(v, next.item, next.item.rank, next.low));
      setPlacement(null);
      setText("");
    } else {
      setPlacement(next);
    }
  };

  const moveTo = (id, target) => {
    const from = sorted.findIndex((x) => x.id === id);
    if (from < 0 || target == null) return;
    setItems((v) => reorder(v, id, target > from ? target - 1 : target));
  };

  const complete = (id) => {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    setDone((v) => [{ ...item, completedAt: nowIso() }, ...v]);
    setItems((v) => normalize(v.filter((x) => x.id !== id)));
  };

  const restore = (id) => {
    const item = done.find((x) => x.id === id);
    if (!item) return;
    setItems((v) =>
      normalize([
        ...v,
        { id: uid(), text: item.text, rank: item.rank, tieOrder: 0, createdAt: item.createdAt || nowIso() },
      ])
    );
    setDone((v) => v.filter((x) => x.id !== id));
    setTab("active");
  };

  const DropZone = ({ index, end = false }) => (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDropIndex(index);
      }}
      onDrop={(e) => {
        e.preventDefault();
        moveTo(dragId, index);
        setDragId(null);
        setDropIndex(null);
      }}
      className={
        end
          ? `rounded-xl border border-dashed px-4 py-4 text-center text-sm ${
              dropIndex === index && dragId
                ? "border-slate-400 bg-slate-100 text-slate-700"
                : "border-slate-200 bg-slate-50 text-slate-400"
            }`
          : `h-2 rounded-full ${dropIndex === index && dragId ? "bg-slate-300" : "bg-transparent"}`
      }
    >
      {end ? (dragId ? "Drop here to move to the end of the list" : "Drag a row to reorder the list") : null}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100 p-4 text-slate-900 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_0.75fr_0.55fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl bg-slate-900 p-3 text-white">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold">Priority tracker</h1>
                <p className="mt-1 text-sm text-slate-600">
                  A single ranked list where higher values rise to the top, with fast tie-breaking,
                  drag-to-rank behavior, and completed-task tracking.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
              <input
                ref={newPriorityRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addItem()}
                placeholder="Add a new priority..."
                className="h-full min-h-16 rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none placeholder:text-slate-400 focus:border-slate-900"
              />
              <RankSelector value={rank} onChange={setRank} />
              <button
                type="button"
                onClick={addItem}
                className="inline-flex min-h-16 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-medium text-white transition hover:bg-slate-800"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add
              </button>
            </div>
            <div className="mt-3 text-xs text-slate-500">Higher value = higher priority.</div>
          </div>

          <NowPanel item={top} onComplete={complete} />
          <StatCard
            label="Today’s progress"
            value={`${stats.todayValue} value points`}
            sub={`${stats.todayCount} task${stats.todayCount === 1 ? "" : "s"} completed today.`}
          />
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
          {[
            ["active", `Active priorities (${sorted.length})`],
            ["completed", `Completed (${done.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${
                tab === key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "active" ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3 px-2">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Priority list</h2>
                <p className="mt-1 text-sm text-slate-500">Ordered from highest value to lowest value.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                {sorted.length} item{sorted.length === 1 ? "" : "s"}
              </div>
            </div>

            <div className="space-y-2">
              {sorted.length ? sorted.map((item, i) => {
                const showRankHeader = i === 0 || sorted[i - 1].rank !== item.rank;

                return (
                  <React.Fragment key={item.id}>
                    {showRankHeader && (
                      <RankHeader rank={item.rank} count={grouped[item.rank]?.length || 0} />
                    )}
                    <DropZone index={i} />
                    <div
                      draggable
                      onDragStart={() => setDragId(item.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setDropIndex(null);
                      }}
                      className={`group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 transition ${
                        dragId === item.id ? "opacity-40" : "opacity-100"
                      } hover:border-slate-300 hover:shadow-sm`}
                    >
                      <div className={`absolute inset-y-3 left-0 w-1.5 rounded-r-full ${rankStyles[item.rank].rail}`} />
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-start gap-3 pl-2">
                          <PriorityMarker
                            rank={item.rank}
                            editable
                            onChange={(next) => patchItem(item.id, { rank: clamp(next) }, true)}
                          />
                          <div className="min-w-0 flex-1 pt-1">
                            <div className="mb-1 flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500">
                                #{i + 1}
                              </span>
                              <span className="text-xs font-medium text-slate-500">
                                {timeOnList(item.createdAt, now)}
                              </span>
                              <span className="cursor-grab rounded-md p-1 text-slate-400 transition group-hover:bg-slate-100 group-hover:text-slate-700">
                                <GripVertical className="h-4 w-4" />
                              </span>
                            </div>
                            <EditableTitle
                              item={item}
                              onSave={(id, nextText) => patchItem(id, { text: nextText })}
                            />
                          </div>
                        </div>

                        <div className="flex flex-col items-stretch gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between sm:border-t-0 sm:pt-0">
                          <div className="flex items-center gap-1 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                            <IconButton onClick={() => moveTo(item.id, Math.max(i - 1, 0))} label={`Move ${item.text} higher`} title="Move higher">
                              <ArrowUp className="h-4 w-4" />
                            </IconButton>
                            <IconButton onClick={() => moveTo(item.id, Math.min(i + 1, sorted.length - 1))} label={`Move ${item.text} lower`} title="Move lower">
                              <ArrowDown className="h-4 w-4" />
                            </IconButton>
                            <IconButton onClick={() => setItems((v) => normalize(v.filter((x) => x.id !== item.id)))} label={`Delete ${item.text}`} title="Delete" tone="rose">
                              <Trash2 className="h-4 w-4" />
                            </IconButton>
                          </div>
                          <button
                            type="button"
                            onClick={() => complete(item.id)}
                            className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100"
                          >
                            <Check className="mr-2 h-4 w-4" />
                            Done
                          </button>
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              }) : (
                <EmptyState
                  icon={Sparkles}
                  title="Build your priority ladder"
                  body="Add one priority, choose its value, and the list will keep your most important work at the top."
                  action={
                    <button
                      type="button"
                      onClick={() => newPriorityRef.current?.focus()}
                      className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Add first priority
                    </button>
                  }
                />
              )}
              {sorted.length ? <DropZone index={sorted.length} end /> : null}
            </div>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <StatCard label="Total completed value" value={stats.totalValue} sub="Sum of completed task values." />
                <StatCard label="Average value per day" value={stats.avgPerDay} sub="Across days with at least one completed task." />
                <StatCard label="Total tasks completed" value={stats.totalCount} sub="All completed priorities in history." />
                <StatCard
                  label="Best day"
                  value={stats.bestDay ? `${stats.bestDay.totalValue} points` : "No data yet"}
                  sub={stats.bestDay ? fmtDate(stats.bestDay.dateKey) : "Complete a few tasks to see trends."}
                />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-3">
                  <h3 className="text-lg font-semibold text-slate-900">Daily productivity</h3>
                  <p className="mt-1 text-sm text-slate-500">Value points completed each day.</p>
                </div>
                <div className="space-y-3">
                  {completedByDay.length ? (
                    completedByDay.map((day) => {
                      const width = stats.bestDay
                        ? `${Math.max((day.totalValue / stats.bestDay.totalValue) * 100, 8)}%`
                        : "0%";
                      const dayRank = clamp(Math.round(day.totalValue / day.count));
                      return (
                        <div key={day.dateKey} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-slate-900">{fmtDate(day.dateKey)}</div>
                              <div className="text-xs text-slate-500">
                                {day.count} task{day.count === 1 ? "" : "s"} completed
                              </div>
                            </div>
                            <div className="text-sm font-semibold text-slate-900">{day.totalValue} points</div>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200">
                            <div className={`h-2 rounded-full ${rankStyles[dayRank].bar}`} style={{ width }} />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <EmptyState
                      icon={BarChart3}
                      title="No progress chart yet"
                      body="Complete a priority and your daily value points will appear here."
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Completed tasks</h3>
                  <p className="mt-1 text-sm text-slate-500">Stored with completion date and value.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                  {done.length} item{done.length === 1 ? "" : "s"}
                </div>
              </div>

              <div className="space-y-4">
                {done.length ? (
                  completedByDay.map((day) => (
                    <div key={day.dateKey} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-3 flex items-center justify-between gap-3 px-1">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-slate-500" />
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{fmtDate(day.dateKey)}</div>
                            <div className="text-xs text-slate-500">
                              {day.count} task{day.count === 1 ? "" : "s"} · {day.totalValue} points
                            </div>
                          </div>
                        </div>
                        <span className="rounded-lg bg-white px-2 py-1 text-xs font-semibold text-slate-600 shadow-sm">
                          {day.totalValue} pts
                        </span>
                      </div>
                      <div className="space-y-2">
                        {day.items.map((item) => (
                          <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                              <div className="flex min-w-0 flex-1 items-start gap-3">
                                <ValueChip rank={item.rank} />
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-semibold text-slate-900">{item.text}</div>
                                  <div className="mt-1 text-xs text-slate-500">
                                    Completed {fmtDateTime(item.completedAt)}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 self-end sm:self-auto">
                                <IconButton onClick={() => restore(item.id)} label={`Restore ${item.text}`} title="Restore to active list">
                                  <RotateCcw className="h-4 w-4" />
                                </IconButton>
                                <IconButton onClick={() => setDone((v) => v.filter((x) => x.id !== item.id))} label={`Delete completed task ${item.text}`} title="Delete from completed" tone="rose">
                                  <Trash2 className="h-4 w-4" />
                                </IconButton>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    icon={Check}
                    title="No completed tasks yet"
                    body="Mark a priority done and it will appear here grouped by completion date."
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <TieBreakModal placement={placement} onAnswer={answerPlacement} onClose={() => setPlacement(null)} />
    </div>
  );
}
