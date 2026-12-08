import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, FileUp, Image as ImageIcon, Minus, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import { useStore } from "../data/store";
import {
  AI_QUICK_NOTES, ASSESSMENT_PRESETS, CHAPTERS, GRADES, KIND_DEFAULT_MARKS, KIND_HINT, KIND_LABEL, KIND_UNIT, SUBJECTS,
  addPaper, generatePaper, layoutMarks, layoutQuestions, rid, rowMarks, sectionMarks, suggestLayout,
  type LayoutRow, type LayoutSection, type PaperLanguage, type QuestionKind,
} from "../data/papers";
import { Banner, Button, Checkbox, Field, ICON, Input, Page, PageHeader, Panel, Select, Switch, Textarea, cx } from "../components/ui";

const KINDS = Object.keys(KIND_LABEL) as QuestionKind[];
const BLOOMS = ["Remember", "Understand", "Apply", "Analyse"];
const LETTERS = "ABCDEFGH";

function NumStepper({ value, onChange, min = 0, max = 999, step = 1, label, disabled }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; label: string; disabled?: boolean }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const btn = "grid h-8 w-8 place-items-center text-ink-2 hover:bg-subtle disabled:cursor-not-allowed disabled:text-ink-4 disabled:hover:bg-transparent";
  return <div role="group" aria-label={label} className={cx("inline-flex h-8 items-center overflow-hidden rounded-md border border-border bg-surface", disabled && "opacity-60")}>
    <button type="button" aria-label={`Decrease ${label}`} className={btn} disabled={disabled || value <= min} onClick={() => onChange(clamp(value - step))}><Minus size={14} strokeWidth={ICON} /></button>
    <span className="min-w-9 border-x border-border px-2 text-center text-[13px] font-medium tabular-nums text-ink" aria-live="polite">{value}</span>
    <button type="button" aria-label={`Increase ${label}`} className={btn} disabled={disabled || value >= max} onClick={() => onChange(clamp(value + step))}><Plus size={14} strokeWidth={ICON} /></button>
  </div>;
}

function Chip({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" aria-pressed={active} disabled={disabled} onClick={onClick} className={cx("h-8 rounded-md border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-ring", active ? "border-primary bg-primary-soft text-primary-ink" : "border-border bg-surface text-ink-2 hover:bg-subtle")}>{children}</button>;
}

function StepHead({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return <div className="mb-3 flex items-baseline gap-2.5"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">{n}</span><h3 className="text-sm font-semibold text-ink">{title}</h3>{hint && <span className="text-xs text-ink-3">{hint}</span>}</div>;
}

export default function PaperGenerator() {
  const { state, actions, me } = useStore();
  const navigate = useNavigate();
  const sampleRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState(50);
  const [duration, setDuration] = useState(90);
  const [school, setSchool] = useState(state.settings.schoolName);
  const [title, setTitle] = useState("");
  const [assessmentType, setAssessmentType] = useState("");
  const [grade, setGrade] = useState(me.grades?.[0] ?? "9");
  const [subject, setSubject] = useState(me.subjects?.[0] ?? "Science");
  const [language, setLanguage] = useState<PaperLanguage>("English");
  const [useBook, setUseBook] = useState(true);
  const [chapters, setChapters] = useState<string[]>([]);
  const [useOwn, setUseOwn] = useState(false);
  const [ownFile, setOwnFile] = useState<string | null>(null);
  const [aiNotes, setAiNotes] = useState("");
  const [diffOn, setDiffOn] = useState(false);
  const [difficulty, setDifficulty] = useState({ easy: 30, medium: 50, hard: 20 });
  const [blooms, setBlooms] = useState<string[]>(["Remember", "Understand", "Apply"]);
  const [layout, setLayout] = useState<LayoutSection[]>(() => suggestLayout(50));
  const [layoutTouched, setLayoutTouched] = useState(false);
  const [generating, setGenerating] = useState(false);

  const chapterList = CHAPTERS[subject] ?? [];
  const total = layoutMarks(layout);
  const questionCount = layoutQuestions(layout);
  const diff = total - target;
  const diffSum = difficulty.easy + difficulty.medium + difficulty.hard;
  const hasSource = (useBook && chapters.length > 0) || (useOwn && !!ownFile);
  const problems = [
    !title.trim() && "Add a paper title",
    !hasSource && "Select at least one chapter or upload your own material",
    diff !== 0 && (diff > 0 ? `Sections are ${diff} mark${diff === 1 ? "" : "s"} over the target` : `Sections are ${-diff} mark${diff === -1 ? "" : "s"} short of the target`),
    diffOn && diffSum !== 100 && "Difficulty split must add up to 100%",
    layout.length === 0 && "Add at least one section",
  ].filter(Boolean) as string[];

  const relayout = (marks: number) => { if (!layoutTouched) setLayout(suggestLayout(marks)); };
  const changeTarget = (v: number) => { setTarget(v); relayout(v); };
  const pickType = (name: string) => {
    setAssessmentType(name);
    const preset = ASSESSMENT_PRESETS.find((p) => p.name === name);
    if (preset) { setDuration(preset.duration); setTarget(preset.marks); relayout(preset.marks); }
  };
  const pickSubject = (s: string) => { setSubject(s); setChapters([]); };
  const toggleChapter = (c: string) => setChapters((cur) => cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]);
  const edit = (fn: (l: LayoutSection[]) => LayoutSection[]) => { setLayout(fn); setLayoutTouched(true); };
  const patchRow = (sid: string, rowId: string, patch: Partial<LayoutRow>) => edit((l) => l.map((s) => s.id !== sid ? s : { ...s, rows: s.rows.map((r) => {
    if (r.id !== rowId) return r;
    const next = { ...r, ...patch };
    next.withPicture = Math.min(next.withPicture, next.count);
    return next;
  }) }));
  const addRow = (sid: string, kind: QuestionKind) => edit((l) => l.map((s) => s.id !== sid ? s : { ...s, rows: [...s.rows, { id: rid(), kind, count: 1, marks: KIND_DEFAULT_MARKS[kind], withPicture: 0 }] }));
  const removeRow = (sid: string, rowId: string) => edit((l) => l.map((s) => s.id !== sid ? s : { ...s, rows: s.rows.filter((r) => r.id !== rowId) }));
  const removeSection = (sid: string) => edit((l) => l.filter((s) => s.id !== sid).map((s, i) => ({ ...s, letter: LETTERS[i] })));
  const moveSection = (sid: string, dir: -1 | 1) => edit((l) => {
    const i = l.findIndex((s) => s.id === sid); const j = i + dir;
    if (i < 0 || j < 0 || j >= l.length) return l;
    const next = l.slice(); [next[i], next[j]] = [next[j], next[i]];
    return next.map((s, k) => ({ ...s, letter: LETTERS[k] }));
  });
  const addSection = () => edit((l) => l.length >= LETTERS.length ? l : [...l, { id: rid(), letter: LETTERS[l.length], title: "New section", rows: [{ id: rid(), kind: "short", count: 1, marks: 2, withPicture: 0 }] }]);
  const renameSection = (sid: string, name: string) => edit((l) => l.map((s) => s.id === sid ? { ...s, title: name } : s));
  const loadSuggested = () => { setLayout(suggestLayout(target)); setLayoutTouched(false); actions.toast("Suggested layout loaded"); };
  const onSample = (file?: File) => {
    if (!file) return;
    setLayout(suggestLayout(target)); setLayoutTouched(true);
    actions.toast(`Sections filled from ${file.name}`, { tone: "success" });
    if (sampleRef.current) sampleRef.current.value = "";
  };
  const toggleBloom = (b: string) => setBlooms((cur) => cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b]);
  const setSplit = (key: "easy" | "medium" | "hard", v: number) => setDifficulty((d) => ({ ...d, [key]: Math.min(100, Math.max(0, v || 0)) }));

  const generate = () => {
    if (problems.length || generating) return;
    setGenerating(true);
    window.setTimeout(() => {
      const notes = [aiNotes.trim(), diffOn ? `Difficulty: ${difficulty.easy}% easy, ${difficulty.medium}% medium, ${difficulty.hard}% hard. Bloom's: ${blooms.join(", ")}.` : ""].filter(Boolean).join("\n");
      const paper = generatePaper({
        title, school, assessmentType: assessmentType || "Practice", grade, subject, language, durationMin: duration, totalMarks: total,
        chapters: useBook ? chapters : [], ownMaterial: useOwn && ownFile ? ownFile : undefined, aiNotes: notes, layout, ownerId: me.id,
      });
      addPaper(paper);
      actions.toast("Question paper generated", { tone: "success" });
      navigate(`/teacher/papers/${paper.id}`);
    }, 1400);
  };

  const sectionTotals = layout.map((s) => ({ s, marks: sectionMarks(s) }));
  const hrs = duration >= 60 ? `${Math.floor(duration / 60)} hour${Math.floor(duration / 60) > 1 ? "s" : ""}${duration % 60 ? ` ${duration % 60} min` : ""}` : `${duration} min`;

  return <Page wide>
    <PageHeader
      title="New question paper"
      meta={<span>Greetings, {me.name.split(" ")[0]}. Set up the paper and generate it in one go.</span>}
      crumbs={[{ label: "Exam Evaluator", to: "/teacher/assessments" }, { label: "Question Paper Generator", to: "/teacher/papers" }, { label: "New paper" }]}
    />
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-5">
        <Banner tone="info" title="Have a sample paper?" action={<><input ref={sampleRef} id="sample-paper" type="file" accept=".pdf,.doc,.docx,image/*" className="sr-only" onChange={(e) => onSample(e.target.files?.[0])} /><Button size="sm" icon={<Upload size={14} strokeWidth={ICON} />} onClick={() => sampleRef.current?.click()}>Upload sample</Button></>}>Upload it and the sections fill in from its layout. Only the layout is used, never its questions.</Banner>

        <Panel>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target marks" helper="Multiples of 5 · the sections below add up to this">
              <div className="flex items-center gap-3"><NumStepper label="target marks" value={target} min={5} max={200} step={5} onChange={changeTarget} /><span className="text-xs text-ink-3">/ 200</span></div>
            </Field>
            <Field label="Duration" helper={`Printed as Time: ${hrs}`}>
              <div className="flex items-center gap-3"><NumStepper label="duration" value={duration} min={15} max={300} step={15} onChange={setDuration} /><span className="text-xs text-ink-3">min</span></div>
            </Field>
          </div>
        </Panel>

        <Panel>
          <StepHead n={1} title="School & title" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="School name" htmlFor="pg-school" helper="Optional · printed at the top"><Input id="pg-school" value={school} onChange={(e) => setSchool(e.target.value)} placeholder="e.g. Delhi Public School" /></Field>
            <Field label="Paper title" htmlFor="pg-title" helper={`Required · ${title.length}/80`}><Input id="pg-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Half-Yearly Examination 2026–27" /></Field>
          </div>

          <div className="mt-6"><StepHead n={2} title="Assessment type" hint="suggests a duration; you can still change it" />
            <div className="flex flex-wrap gap-2">{ASSESSMENT_PRESETS.map((p) => <Chip key={p.name} active={assessmentType === p.name} onClick={() => pickType(p.name)}>{p.name}</Chip>)}</div>
          </div>

          <div className="mt-6"><StepHead n={3} title="Grade & subject" />
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">Grade</p>
            <div className="flex flex-wrap gap-1.5">{GRADES.map((g) => <Chip key={g} active={grade === g} onClick={() => setGrade(g)}>{g}</Chip>)}</div>
            <p className="mb-1.5 mt-4 text-xs font-medium uppercase tracking-wide text-ink-3">Subject</p>
            <div className="flex flex-wrap gap-2">{SUBJECTS.map((s) => <Chip key={s} active={subject === s} onClick={() => pickSubject(s)}>{s}</Chip>)}</div>
          </div>

          <div className="mt-6"><StepHead n={4} title="Paper language" hint="questions and instructions print in this language" />
            <div className="flex flex-wrap gap-2"><Chip active={language === "English"} onClick={() => setLanguage("English")}>English</Chip><Chip active={language === "Hindi"} onClick={() => setLanguage("Hindi")}>हिन्दी</Chip></div>
          </div>

          <div className="mt-6"><StepHead n={5} title="Sources" hint="tick one or both" />
            <div className="grid gap-3 md:grid-cols-2">
              <div className={cx("rounded-lg border p-3", useBook ? "border-primary/50 bg-primary-soft/30" : "border-border")}>
                <label className="flex items-center gap-2 text-[13px] font-medium text-ink"><Checkbox checked={useBook} onChange={setUseBook} label="Use the textbook" />Textbook · {subject}</label>
                {useBook && <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-medium uppercase tracking-wide text-ink-3">Chapters</span><button type="button" className="text-xs font-medium text-primary-ink hover:underline" onClick={() => setChapters(chapters.length === chapterList.length ? [] : chapterList)}>{chapters.length === chapterList.length ? "Clear all" : "Select all"}</button></div>
                  <ul className="max-h-52 space-y-0.5 overflow-y-auto rounded-md border border-border bg-surface p-1.5">
                    {chapterList.map((c, i) => <li key={c}><label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-[13px] text-ink-2 hover:bg-subtle"><Checkbox className="mt-0.5" checked={chapters.includes(c)} onChange={() => toggleChapter(c)} label={c} /><span>{i + 1}. {c}</span></label></li>)}
                  </ul>
                  <p className="mt-1.5 text-xs text-ink-3">{chapters.length} of {chapterList.length} chapters selected</p>
                </div>}
              </div>
              <div className={cx("rounded-lg border p-3", useOwn ? "border-primary/50 bg-primary-soft/30" : "border-border")}>
                <label className="flex items-center gap-2 text-[13px] font-medium text-ink"><Checkbox checked={useOwn} onChange={setUseOwn} label="Use my own material" />My own material</label>
                <p className="mt-1 text-xs text-ink-3">Any file type · no limit on size or number.</p>
                {useOwn && (ownFile
                  ? <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2"><FileUp size={16} strokeWidth={ICON} className="shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{ownFile}</span><Button size="sm" variant="ghost" icon={<X size={14} strokeWidth={ICON} />} onClick={() => setOwnFile(null)}>Remove</Button></div>
                  : <label htmlFor="pg-own" className="mt-3 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-border-strong bg-subtle px-3 py-4 text-center hover:bg-muted"><Upload size={18} strokeWidth={ICON} className="mb-1.5 text-ink-3" /><span className="text-[13px] font-medium text-ink">Choose files to upload</span><input id="pg-own" type="file" multiple className="sr-only" onChange={(e) => { const f = e.target.files; if (f?.length) setOwnFile(f.length > 1 ? `${f[0].name} +${f.length - 1} more` : f[0].name); }} /></label>)}
              </div>
            </div>
          </div>

          <div className="mt-6"><StepHead n={6} title="Instructions for the AI" hint="optional" />
            <div className="mb-2 flex flex-wrap gap-1.5">{AI_QUICK_NOTES.map((n) => <button key={n} type="button" onClick={() => setAiNotes((cur) => cur.includes(n) ? cur : `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${n}`.slice(0, 500))} className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-ink-2 hover:bg-subtle">+ {n}</button>)}</div>
            <Textarea rows={3} maxLength={500} value={aiNotes} onChange={(e) => setAiNotes(e.target.value)} placeholder="Anything the paper should follow — topics to stress, things to avoid, the tone…" aria-label="Instructions for the AI" />
            <p className="mt-1 text-xs text-ink-3">{aiNotes.length}/500</p>
          </div>

          <div className="mt-5 rounded-lg border border-border">
            <div className="flex items-center justify-between gap-3 px-3 py-2.5"><div><p className="text-[13px] font-medium text-ink">Set difficulty &amp; Bloom's levels</p><p className="text-xs text-ink-3">{diffOn ? "Custom split below" : "Off · a balanced mix for the grade"}</p></div><Switch checked={diffOn} onChange={setDiffOn} label="Set difficulty and Bloom's levels" /></div>
            {diffOn && <div className="space-y-3 border-t border-border px-3 py-3">
              <div className="grid grid-cols-3 gap-3">{(["easy", "medium", "hard"] as const).map((k) => <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} %`} htmlFor={`pg-${k}`}><Input id={`pg-${k}`} type="number" min={0} max={100} value={difficulty[k]} onChange={(e) => setSplit(k, Number(e.target.value))} /></Field>)}</div>
              {diffSum !== 100 && <p className="text-xs text-danger" role="alert">Split adds up to {diffSum}% — it needs to be 100%.</p>}
              <div><p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-ink-3">Bloom's levels</p><div className="flex flex-wrap gap-2">{BLOOMS.map((b) => <Chip key={b} active={blooms.includes(b)} onClick={() => toggleBloom(b)}>{b}</Chip>)}</div></div>
            </div>}
          </div>
        </Panel>

        <Panel title="Sections & question types" actions={<span className="text-xs text-ink-3">numbers run on across sections; each section's marks add up on the right</span>}>
          <div className="space-y-4">
            {layout.map((s, si) => <section key={s.id} className="rounded-lg border border-border bg-subtle/60" aria-label={`Section ${s.letter}`}>
              <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
                <span className="grid h-6 w-6 place-items-center rounded bg-ink text-xs font-semibold text-white">{s.letter}</span>
                <Input aria-label={`Section ${s.letter} title`} className="h-8 w-52 bg-transparent font-medium" value={s.title} onChange={(e) => renameSection(s.id, e.target.value)} />
                <span className="ml-auto text-[13px] font-medium tabular-nums text-ink">{sectionMarks(s)} marks</span>
                <span className="text-xs text-ink-3">{new Set(s.rows.map((r) => r.kind)).size} types</span>
                <button type="button" aria-label={`Move section ${s.letter} up`} disabled={si === 0} onClick={() => moveSection(s.id, -1)} className="grid h-7 w-7 place-items-center rounded text-ink-3 hover:bg-muted disabled:opacity-40"><ChevronUp size={15} strokeWidth={ICON} /></button>
                <button type="button" aria-label={`Move section ${s.letter} down`} disabled={si === layout.length - 1} onClick={() => moveSection(s.id, 1)} className="grid h-7 w-7 place-items-center rounded text-ink-3 hover:bg-muted disabled:opacity-40"><ChevronDown size={15} strokeWidth={ICON} /></button>
                <button type="button" aria-label={`Delete section ${s.letter}`} onClick={() => removeSection(s.id)} className="grid h-7 w-7 place-items-center rounded text-ink-3 hover:bg-muted hover:text-danger"><Trash2 size={15} strokeWidth={ICON} /></button>
              </header>
              <div className="space-y-2 p-2.5">
                {s.rows.map((r) => <div key={r.id} className="rounded-md border border-border bg-surface p-2.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <Select aria-label="Question type" className="h-8 w-44" value={r.kind} onChange={(e) => { const kind = e.target.value as QuestionKind; patchRow(s.id, r.id, { kind, marks: KIND_DEFAULT_MARKS[kind], withPicture: kind === "picture" ? r.count : 0 }); }}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select>
                    <NumStepper label={`${KIND_LABEL[r.kind]} ${KIND_UNIT[r.kind]}`} value={r.count} min={1} max={50} onChange={(v) => patchRow(s.id, r.id, { count: v })} />
                    <span className="text-xs text-ink-3">{KIND_UNIT[r.kind]} ×</span>
                    <NumStepper label={`${KIND_LABEL[r.kind]} marks each`} value={r.marks} min={1} max={20} onChange={(v) => patchRow(s.id, r.id, { marks: v })} />
                    <span className="text-xs text-ink-3">marks</span>
                    <span className="ml-auto text-[13px] font-semibold tabular-nums text-ink">= {rowMarks(r)} marks</span>
                    <button type="button" aria-label="Remove question type" onClick={() => removeRow(s.id, r.id)} disabled={s.rows.length === 1} className="grid h-7 w-7 place-items-center rounded text-ink-3 hover:bg-muted hover:text-danger disabled:opacity-40"><Trash2 size={14} strokeWidth={ICON} /></button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-3">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-subtle px-2 py-1"><ImageIcon size={13} strokeWidth={ICON} />With picture<NumStepper label="questions with picture" value={r.kind === "picture" ? r.count : r.withPicture} min={0} max={r.count} disabled={r.kind === "picture"} onChange={(v) => patchRow(s.id, r.id, { withPicture: v })} />of {r.count}</span>
                    <span>{r.count}×{r.marks}M={rowMarks(r)}M</span><span>{KIND_HINT[r.kind]}</span>
                  </div>
                </div>)}
                <Select aria-label={`Add question type to section ${s.letter}`} className="h-8 w-48 border-dashed text-primary-ink" value="" onChange={(e) => { if (e.target.value) addRow(s.id, e.target.value as QuestionKind); }}><option value="">+ Add question type</option>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select>
              </div>
            </section>)}
            {layout.length === 0 && <p className="rounded-md border border-dashed border-border-strong px-3 py-6 text-center text-sm text-ink-3">No sections yet. Add one, or load the suggested layout.</p>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2"><Button size="sm" icon={<Plus size={14} strokeWidth={ICON} />} onClick={addSection} disabled={layout.length >= LETTERS.length}>Add section</Button><Button size="sm" variant="ghost" icon={<Sparkles size={14} strokeWidth={ICON} />} onClick={loadSuggested}>Load suggested layout</Button></div>
        </Panel>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20" aria-label="Paper summary">
        <Panel title={<span className="text-xs font-semibold uppercase tracking-wide text-ink-3">Paper details</span>}>
          <dl className="space-y-1.5 text-[13px]">
            {[["Title", title.trim() || "—"], ["Class", `Grade ${grade} · ${subject}`], ["Time", hrs], ["Language", language], ["Sources", [useBook && chapters.length ? `Textbook · ${chapters.length} ch.` : "", useOwn && ownFile ? "Own material" : ""].filter(Boolean).join(" + ") || "—"]].map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-ink-3">{k}</dt><dd className="min-w-0 truncate text-right text-ink" title={v}>{v}</dd></div>)}
          </dl>
          <div className="mt-4 rounded-lg bg-ink p-3.5 text-white">
            <p className="text-[11px] font-medium uppercase tracking-wide text-white/60">Paper total</p>
            <p className="mt-0.5 text-3xl font-semibold tabular-nums">{total}<span className="text-base font-normal text-white/60"> / {target}</span></p>
            <p className={cx("mt-1 text-xs", diff === 0 ? "text-emerald-300" : "text-amber-300")}>{diff === 0 ? "✓ Matches target" : diff > 0 ? `${diff} over target` : `${-diff} short of target`}</p>
            <p className="mt-1 text-xs text-white/60">{questionCount} questions · {layout.length} section{layout.length === 1 ? "" : "s"}</p>
          </div>
          <div className="mt-4"><p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-3">By section</p>
            <ul className="space-y-1 text-[13px]">{sectionTotals.map(({ s, marks }) => <li key={s.id} className="flex justify-between gap-2"><span className="truncate text-ink-2">{s.letter} · {s.title}</span><span className="tabular-nums text-ink">{marks}</span></li>)}</ul>
          </div>
          <Button variant="primary" className="mt-4 w-full justify-center" loading={generating} disabled={problems.length > 0} icon={<Sparkles size={15} strokeWidth={ICON} />} onClick={generate}>{generating ? "Generating paper…" : "Generate paper"}</Button>
          {problems.length > 0 && <div className="mt-3 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-ink-2" role="status">
            <p className="font-semibold text-ink">Can't generate yet: {problems.length} thing{problems.length === 1 ? "" : "s"} left</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>}
        </Panel>
      </aside>
    </div>
  </Page>;
}
