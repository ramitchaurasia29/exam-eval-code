import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, MoreHorizontal, Plus, Printer, Sparkles } from "lucide-react";
import { useStore } from "../data/store";
import { fmtDate, num } from "../data/selectors";
import { addPaper, removePaper, usePapers, type Paper } from "../data/papers";
import { Avatar, Button, ButtonLink, EmptyState, IconButton, Menu, Page, PageHeader, Panel, SearchInput, Segmented, Select, StatStrip, Table, TableFooter, Tag, Td, Th, Tr } from "../components/ui";

type Scope = "mine" | "all";
const questionCount = (p: Paper) => p.sections.reduce((t, s) => t + s.questions.length, 0);

/** Teacher's Question Paper Generator home: every generated paper, theirs and the school's. */
export default function PaperList() {
  const { state, actions, me } = useStore();
  const navigate = useNavigate();
  const papers = usePapers();
  const [scope, setScope] = useState<Scope>("mine");
  const [search, setSearch] = useState("");
  const [grade, setGrade] = useState("");
  const [subject, setSubject] = useState("");

  const mine = papers.filter((p) => p.ownerId === me.id);
  const pool = scope === "mine" ? mine : papers;
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return pool.filter((p) => (!term || `${p.title} ${p.subject} class ${p.grade} ${p.assessmentType}`.toLowerCase().includes(term)) && (!grade || p.grade === grade) && (!subject || p.subject === subject))
      .slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [pool, search, grade, subject]);
  const grades = Array.from(new Set(pool.map((p) => p.grade))).sort((a, b) => Number(a) - Number(b));
  const subjects = Array.from(new Set(pool.map((p) => p.subject))).sort();
  const filtered = Number(!!search.trim()) + Number(!!grade) + Number(!!subject);
  const clear = () => { setSearch(""); setGrade(""); setSubject(""); };
  const ownerOf = (id: string) => state.users.find((u) => u.id === id);
  const remove = (p: Paper) => { removePaper(p.id); actions.toast("Paper deleted", { undo: () => addPaper(p) }); };
  const newPaper = <ButtonLink to="/teacher/papers/new" variant="primary" icon={<Plus size={16} />}>New paper</ButtonLink>;

  return <Page>
    <PageHeader
      title="Question Paper Generator"
      meta={`${num(papers.length)} ${papers.length === 1 ? "paper" : "papers"} across the school · ${num(mine.length)} yours`}
      crumbs={[{ label: "Exam Evaluator", to: "/teacher/assessments" }, { label: "Question Paper Generator" }]}
      actions={newPaper}
    />
    <StatStrip className="mb-4" items={[
      { label: "My papers", value: num(mine.length), sub: mine[0] ? `Latest: ${fmtDate(mine.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0].createdAt)}` : "None yet" },
      { label: "School papers", value: num(papers.length), sub: `${num(new Set(papers.map((p) => p.ownerId)).size)} teachers` },
      { label: "Questions generated", value: num(papers.reduce((t, p) => t + questionCount(p), 0)) },
    ]} />
    <Panel flush>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <Segmented items={[{ id: "mine", label: "My papers" }, { id: "all", label: "All school papers" }]} value={scope} onChange={(v) => { setScope(v); clear(); }} />
        <SearchInput label="Search papers" value={search} onChange={setSearch} placeholder="Search papers" className="w-full sm:w-64" />
        <Select aria-label="Class" value={grade} onChange={(e) => setGrade(e.target.value)} className="w-[140px]"><option value="">All classes</option>{grades.map((g) => <option key={g} value={g}>Class {g}</option>)}</Select>
        <Select aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-[180px]"><option value="">All subjects</option>{subjects.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
        {filtered > 0 && <button onClick={clear} className="text-[13px] font-medium text-primary-ink hover:underline">Clear filters</button>}
      </div>
      {pool.length === 0 ? <EmptyState icon={<FileText size={28} />} title={scope === "mine" ? "You haven't generated a paper yet" : "No papers yet"} body="Pick the class, chapters and marks, and the generator builds a ready-to-print paper with its answer key." action={<ButtonLink to="/teacher/papers/new" variant="primary" icon={<Sparkles size={15} />}>Generate your first paper</ButtonLink>} />
        : rows.length === 0 ? <EmptyState title="No papers match these filters" body="Try another search or clear the filters." action={<button onClick={clear} className="text-sm font-medium text-primary-ink hover:underline">Clear filters</button>} />
        : <>
          <Table>
            <thead><tr><Th sticky>Paper</Th><Th>Type</Th><Th align="right">Marks</Th><Th align="right">Time</Th><Th align="right">Questions</Th><Th>Language</Th><Th>Created</Th><Th>By</Th><Th><span className="sr-only">Actions</span></Th></tr></thead>
            <tbody>{rows.map((p) => {
              const owner = ownerOf(p.ownerId);
              const own = p.ownerId === me.id;
              return <Tr key={p.id} onClick={() => navigate(`/teacher/papers/${p.id}`)}>
                <Td sticky className="max-w-72"><span className="block truncate font-medium text-ink">{p.title}</span><span className="block text-xs text-ink-3">Class {p.grade} · {p.subject}</span></Td>
                <Td><Tag tone="neutral">{p.assessmentType}</Tag></Td>
                <Td align="right">{p.totalMarks}</Td><Td align="right">{p.durationMin} min</Td><Td align="right">{questionCount(p)}</Td><Td>{p.language}</Td><Td>{fmtDate(p.createdAt)}</Td>
                <Td>{owner ? <span className="flex items-center gap-2"><Avatar name={owner.name} initials={owner.initials} size="sm" /><span>{own ? "You" : owner.name}</span></span> : <span className="text-ink-4">—</span>}</Td>
                <Td><div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button size="sm" onClick={() => navigate(`/teacher/papers/${p.id}`)}>Open</Button>
                  <Menu trigger={(open) => <IconButton label="Paper actions" size="sm" onClick={open}><MoreHorizontal size={17} /></IconButton>} items={[
                    { label: "Open", onSelect: () => navigate(`/teacher/papers/${p.id}`) },
                    { label: "Print / save as PDF", onSelect: () => { navigate(`/teacher/papers/${p.id}?print=1`); } },
                    ...(own ? [{ label: "Delete", onSelect: () => remove(p), danger: true }] : []),
                  ]} />
                </div></Td>
              </Tr>;
            })}</tbody>
          </Table>
          <TableFooter shown={rows.length} total={pool.length} />
        </>}
    </Panel>
    <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3"><Printer size={13} /> Open a paper to print it, or save it as a PDF from the print dialog.</p>
  </Page>;
}
