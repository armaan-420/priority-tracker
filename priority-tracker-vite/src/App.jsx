import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  ListOrdered,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  X,
} from "lucide-react";

const STORAGE_KEY = "priority-tracker-v8";
const LEGACY_KEYS = ["priority-tracker-v7", "priority-tracker-v5", "priority-tracker-v4"];
const VALUES = [1, 2, 3, 4, 5];
const nowIso = () => new Date().toISOString();
const chipColors = {
  5: "border-emerald-800 bg-emerald-800 text-white",
  4: "border-emerald-500 bg-emerald-500 text-white",
  3: "border-amber-300 bg-amber-300 text-amber-950",
  2: "border-rose-300 bg-rose-200 text-rose-900",
  1: "border-rose-800 bg-rose-800 text-white",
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
      onClick={onClick}
      aria-label={label}
      title={title}
      className={`rounded-xl border border-slate-200 bg-white p-2 transition ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

function ValueChip({ rank, editable = false, onChange }) {
  const cls = `flex h-12 min-w-[72px] items-center justify-center rounded-2xl border text-sm font-semibold shadow-sm ${chipColors[rank]}`;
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
      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-slate-900"
    />
  ) : (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="text-left text-sm font-semibold text-slate-900 underline-offset-4 hover:text-slate-700 hover:underline"
      title="Click to edit"
    >
      {item.text}
    </button>
  );
}

function StatCard({ label, value, sub }) {
  return (
    <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      <div className="mt-2 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

function TieBreakModal({ placement, onAnswer, onClose }) {
  if (!placement) return null;
  const mid = Math.floor((placement.low + placement.high) / 2);
  const candidate = placement.group[mid];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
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
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 text-sm font-medium text-slate-700">Current items with this value</div>
            <div className="space-y-2">
              {placement.group.map((item, idx) => (
                <div
                  key={item.id}
                  className={`rounded-2xl border px-4 py-3 text-sm ${
                    item.id === candidate.id
                      ? "border-slate-900 bg-white shadow-sm"
                      : "border-slate-200 bg-white/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-slate-800">{item.text}</span>
                    {item.id === candidate.id && (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-medium text-white">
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

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm font-medium text-slate-700">Decision</div>
            <p className="mt-3 text-base font-semibold text-slate-900">
              Should “{placement.item.text}” be ranked higher than “{candidate.text}”? 
            </p>
            <div className="mt-5 grid gap-3">
              <button
                onClick={() => onAnswer(true)}
                className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:-translate-y-0.5"
              >
                Yes, higher
              </button>
              <button
                onClick={() => onAnswer(false)}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
      const day = acc[key] || (acc[key] = { dateKey: key, totalValue: 0, count: 0 });
      day.totalValue += Number(item.rank) || 0;
      day.count += 1;
      return acc;
    }, {});
    return Object.values(days).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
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
          ? `rounded-2xl border border-dashed px-4 py-4 text-center text-sm ${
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
        <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl bg-slate-900 p-3 text-white">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Priority tracker</h1>
                <p className="mt-1 text-sm text-slate-600">
                  A single ranked list where higher values rise to the top, with fast tie-breaking,
                  drag-to-rank behavior, and completed-task tracking.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-3 md:grid-cols-[1fr_auto_auto]">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addItem()}
                placeholder="Add a new priority..."
                className="h-12 rounded-2xl border border-slate-200 bg-white px-4 text-sm outline-none placeholder:text-slate-400 focus:border-slate-900"
              />
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
                  <ListOrdered className="h-4 w-4 text-slate-500" />
                  <span>Value input</span>
                </div>
                <select
                  value={rank}
                  onChange={(e) => setRank(Number(e.target.value))}
                  className="h-12 rounded-xl border-none bg-transparent pr-2 text-sm font-semibold outline-none"
                >
                  {VALUES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={addItem}
                className="inline-flex h-12 items-center justify-center rounded-2xl bg-slate-900 px-4 text-sm font-medium text-white"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add
              </button>
            </div>
            <div className="mt-3 text-xs text-slate-500">Higher value = higher priority.</div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <StatCard
              label="Top priority"
              value={top ? top.text : "Nothing yet"}
              sub={top ? `Value ${top.rank}` : "Add your first item to get started."}
            />
            <StatCard
              label="Today’s progress"
              value={`${stats.todayValue} value points`}
              sub={`${stats.todayCount} task${stats.todayCount === 1 ? "" : "s"} completed today.`}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-[24px] border border-slate-200 bg-white p-2 shadow-sm">
          {[
            ["active", `Active priorities (${sorted.length})`],
            ["completed", `Completed (${done.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-2xl px-4 py-2 text-sm font-medium ${
                tab === key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "active" ? (
          <div className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3 px-2">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Priority list</h2>
                <p className="mt-1 text-sm text-slate-500">Ordered from highest value to lowest value.</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                {sorted.length} item{sorted.length === 1 ? "" : "s"}
              </div>
            </div>

            <div className="space-y-3">
              {sorted.map((item, i) => (
                <React.Fragment key={item.id}>
                  <DropZone index={i} />
                  <div
                    draggable
                    onDragStart={() => setDragId(item.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setDropIndex(null);
                    }}
                    className={`group rounded-3xl border border-slate-200 bg-slate-50 p-4 transition ${
                      dragId === item.id ? "opacity-40" : "opacity-100"
                    } hover:border-slate-300 hover:bg-white`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 text-center text-sm font-semibold text-slate-400">{i + 1}</div>
                      <div className="cursor-grab rounded-2xl p-1.5 text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-700">
                        <GripVertical className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <EditableTitle item={item} onSave={(id, nextText) => patchItem(id, { text: nextText })} />
                        <div className="mt-1 text-xs text-slate-500">{timeOnList(item.createdAt, now)}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <IconButton onClick={() => moveTo(item.id, Math.max(i - 1, 0))} label={`Move ${item.text} higher`} title="Move higher">
                          <ArrowUp className="h-4 w-4" />
                        </IconButton>
                        <IconButton onClick={() => moveTo(item.id, Math.min(i + 1, sorted.length - 1))} label={`Move ${item.text} lower`} title="Move lower">
                          <ArrowDown className="h-4 w-4" />
                        </IconButton>
                        <IconButton onClick={() => complete(item.id)} label={`Complete ${item.text}`} title="Complete" tone="green">
                          <Check className="h-4 w-4" />
                        </IconButton>
                        <IconButton onClick={() => setItems((v) => normalize(v.filter((x) => x.id !== item.id)))} label={`Delete ${item.text}`} title="Delete" tone="rose">
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                        <div className="ml-3">
                          <ValueChip rank={item.rank} editable onChange={(next) => patchItem(item.id, { rank: clamp(next) }, true)} />
                        </div>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              ))}
              <DropZone index={sorted.length} end />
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

              <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm">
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
                      return (
                        <div key={day.dateKey} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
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
                            <div className="h-2 rounded-full bg-slate-900" style={{ width }} />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                      Complete tasks to start tracking daily productivity.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Completed tasks</h3>
                  <p className="mt-1 text-sm text-slate-500">Stored with completion date and value.</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                  {done.length} item{done.length === 1 ? "" : "s"}
                </div>
              </div>

              <div className="space-y-3">
                {done.length ? (
                  [...done]
                    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
                    .map((item) => (
                      <div key={item.id} className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold text-slate-900">{item.text}</div>
                            <div className="mt-1 text-xs text-slate-500">
                              Completed on {fmtDateTime(item.completedAt)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <IconButton onClick={() => restore(item.id)} label={`Restore ${item.text}`} title="Restore to active list">
                              <RotateCcw className="h-4 w-4" />
                            </IconButton>
                            <IconButton onClick={() => setDone((v) => v.filter((x) => x.id !== item.id))} label={`Delete completed task ${item.text}`} title="Delete from completed" tone="rose">
                              <Trash2 className="h-4 w-4" />
                            </IconButton>
                            <div className="ml-3">
                              <ValueChip rank={item.rank} />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
                    No completed tasks yet. Mark a priority complete to see it here.
                  </div>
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
