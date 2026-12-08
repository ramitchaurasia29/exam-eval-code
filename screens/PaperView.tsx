import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Plus, Printer, Trash2 } from "lucide-react";
import { useStore } from "../data/store";
import { fmtDate } from "../data/selectors";
import { addPaper, removePaper, usePapers } from "../data/papers";
import { Button, ButtonLink, EmptyState, Page, PageHeader, Switch, Tag } from "../components/ui";

const L = {
  English: { time: "Time", max: "Maximum marks", grade: "Class", general: "General instructions", marks: "marks", key: "Answer", sec: "Section", rules: ["All questions are compulsory.", "Marks for each question are shown on the right.", "Write neatly and number your answers as in the question paper."] },
  Hindi: { time: "समय", max: "पूर्णांक", grade: "कक्षा", general: "सामान्य निर्देश", marks: "अंक", key: "उत्तर", sec: "खंड", rules: ["सभी प्रश्न अनिवार्य हैं।", "प्रत्येक प्रश्न के अंक दाईं ओर दिए गए हैं।", "साफ़ लिखिए और प्रश्नों के क्रम में उत्तर दीजिए।"] },
} as const;

export default function PaperView() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { state, actions, me } = useStore();
  const papers = usePapers();
  const paper = papers.find((p) => p.id === id);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (paper && params.get("print") === "1") { const t = window.setTimeout(() => window.print(), 400); return () => window.clearTimeout(t); }
  }, [paper, params]);

  if (!paper) return <EmptyState className="py-24" title="Paper not found" body="It may have been deleted, or the link is out of date." action={<ButtonLink to="/teacher/papers" variant="primary">Back to papers</ButtonLink>} />;
  const t = L[paper.language];
  const owner = state.users.find((u) => u.id === paper.ownerId);
  const own = paper.ownerId === me.id;
  const hrs = paper.durationMin >= 60 ? `${Math.floor(paper.durationMin / 60)} hr${paper.durationMin % 60 ? ` ${paper.durationMin % 60} min` : ""}` : `${paper.durationMin} min`;
  const remove = () => { removePaper(paper.id); actions.toast("Paper deleted", { undo: () => addPaper(paper) }); navigate("/teacher/papers"); };

  return <Page>
    <PageHeader
      title={paper.title}
      crumbs={[{ label: "Exam Evaluator", to: "/teacher/assessments" }, { label: "Question Paper Generator", to: "/teacher/papers" }, { label: paper.title }]}
      meta={<><Tag tone="neutral">{paper.assessmentType}</Tag><span>Class {paper.grade} · {paper.subject}</span><span>{paper.totalMarks} marks · {hrs}</span><span>{owner ? `By ${own ? "you" : owner.name}` : ""} · {fmtDate(paper.createdAt)}</span></>}
      actions={<>
        <label className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-[13px] text-ink-2"><Switch checked={showKey} onChange={setShowKey} label="Show answer key" />Answer key</label>
        <Button icon={<Printer size={15} />} onClick={() => window.print()}>Print / PDF</Button>
        <ButtonLink to="/teacher/papers/new" variant="primary" icon={<Plus size={15} />}>New paper</ButtonLink>
        {own && <Button variant="ghost" icon={<Trash2 size={15} />} onClick={remove}>Delete</Button>}
      </>}
    />
    <article id="paper-sheet" className="mx-auto max-w-[820px] rounded-lg border border-border bg-white px-6 py-8 text-ink shadow-xs sm:px-10" lang={paper.language === "Hindi" ? "hi" : "en"}>
      <header className="border-b-2 border-ink pb-4 text-center">
        {paper.school && <p className="text-lg font-semibold tracking-tight">{paper.school}</p>}
        <h2 className="mt-0.5 text-base font-semibold">{paper.title}</h2>
        <p className="mt-0.5 text-sm text-ink-2">{t.grade} {paper.grade} · {paper.subject}</p>
        <div className="mt-3 flex justify-between text-sm font-medium"><span>{t.time}: {hrs}</span><span>{t.max}: {paper.totalMarks}</span></div>
      </header>
      <section className="mt-4"><h3 className="text-sm font-semibold">{t.general}</h3><ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[13px] text-ink-2">{t.rules.map((r) => <li key={r}>{r}</li>)}</ol></section>
      {paper.sections.map((s) => <section key={s.letter} className="mt-6">
        <h3 className="flex items-baseline justify-between border-b border-border pb-1 text-sm font-semibold uppercase tracking-wide"><span>{t.sec} {s.letter} — {s.title}</span><span className="text-xs font-medium normal-case text-ink-3">{s.marks} {t.marks}</span></h3>
        <ol className="mt-3 space-y-3.5">{s.questions.map((q) => <li key={q.n} className="break-inside-avoid text-[14px] leading-relaxed">
          <div className="flex gap-3"><span className="w-6 shrink-0 text-right font-medium">{q.n}.</span><div className="min-w-0 flex-1">
            <p>{q.text}</p>
            {q.hasPicture && <div className="mt-1.5 grid h-16 w-40 place-items-center rounded border border-dashed border-border-strong bg-subtle text-[11px] text-ink-3">Picture placeholder</div>}
            {q.options && <ol className="mt-1 grid gap-x-6 gap-y-0.5 text-[13px] text-ink-2 sm:grid-cols-2">{q.options.map((o, i) => <li key={i}>({"abcd"[i]}) {o}</li>)}</ol>}
            {showKey && <p className="mt-1.5 rounded bg-success-soft px-2 py-1 text-[12.5px] text-ink-2"><span className="font-semibold text-ink">{t.key}:</span> {q.answer}</p>}
          </div><span className="shrink-0 text-[13px] font-medium tabular-nums text-ink-2">[{q.marks}]</span></div>
        </li>)}</ol>
      </section>)}
      <footer className="mt-8 border-t border-border pt-3 text-center text-xs text-ink-3">— End of paper —</footer>
    </article>
    <p className="mx-auto mt-3 max-w-[820px] text-xs text-ink-3">Prototype note: questions here are sample content generated from the chapter names. The live product writes real questions from the textbook or your material.</p>
  </Page>;
}
