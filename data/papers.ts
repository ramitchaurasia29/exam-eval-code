/*
 * Question Paper Generator data: paper types, chapter catalog, layout helpers, a
 * deterministic sample-question generator and a tiny external store (kept separate from
 * the main store so the generator screens stay self-contained).
 */
import { useSyncExternalStore } from "react";

export type QuestionKind = "mcq" | "fill" | "tf" | "short" | "picture" | "case" | "long";
export type PaperLanguage = "English" | "Hindi";

export const KIND_LABEL: Record<QuestionKind, string> = {
  mcq: "MCQ", fill: "Fill in the Blanks", tf: "True / False", short: "Short Answer", picture: "Picture-based", case: "Case-based", long: "Long Answer",
};
export const KIND_UNIT: Record<QuestionKind, string> = { mcq: "questions", fill: "blanks", tf: "statements", short: "questions", picture: "questions", case: "cases", long: "questions" };
export const KIND_DEFAULT_MARKS: Record<QuestionKind, number> = { mcq: 1, fill: 1, tf: 1, short: 2, picture: 2, case: 4, long: 5 };
export const KIND_HINT: Record<QuestionKind, string> = {
  mcq: "Direct · 4 options · Tick", fill: "Word bank (help box)", tf: "True / False", short: "Short (2–3 marks) · Define, Give reason",
  picture: "Observe & answer · Short", case: "60 words · 3 · Mixed", long: "Explain, Describe",
};

export interface LayoutRow { id: string; kind: QuestionKind; count: number; marks: number; withPicture: number }
export interface LayoutSection { id: string; letter: string; title: string; rows: LayoutRow[] }

export interface PaperQuestion { n: number; kind: QuestionKind; text: string; options?: string[]; answer: string; marks: number; hasPicture?: boolean }
export interface PaperSection { letter: string; title: string; marks: number; questions: PaperQuestion[] }
export interface Paper {
  id: string; title: string; school: string; assessmentType: string; grade: string; subject: string; language: PaperLanguage;
  durationMin: number; totalMarks: number; chapters: string[]; ownMaterial?: string; aiNotes?: string;
  createdAt: string; ownerId: string; sections: PaperSection[];
}

export const ASSESSMENT_PRESETS: { name: string; marks: number; duration: number }[] = [
  { name: "Unit Test", marks: 20, duration: 45 },
  { name: "Monthly Test", marks: 30, duration: 60 },
  { name: "FA", marks: 20, duration: 45 },
  { name: "SA", marks: 50, duration: 90 },
  { name: "Half-Yearly", marks: 80, duration: 120 },
  { name: "Annual", marks: 80, duration: 180 },
  { name: "Practice", marks: 25, duration: 60 },
];
export const GRADES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
export const SUBJECTS = ["Science", "Mathematics", "English", "Social Science", "Hindi", "Computer Science"];
export const AI_QUICK_NOTES = ["Use simple language", "Focus on application-based questions", "Skip activity and \"Do you know?\" boxes", "Use Indian names and context", "Avoid questions from the last exam"];

export const CHAPTERS: Record<string, string[]> = {
  Science: ["Food: Where Does It Come From?", "Components of Food", "Fibre to Fabric", "Sorting Materials into Groups", "Separation of Substances", "Changes Around Us", "Light, Shadows and Reflections", "Electricity and Circuits"],
  Mathematics: ["Number Systems", "Fractions and Decimals", "Algebraic Expressions", "Linear Equations", "Ratio and Proportion", "Geometry Basics", "Mensuration", "Data Handling"],
  English: ["Reading Comprehension", "Grammar: Tenses", "Grammar: Prepositions", "Letter Writing", "Poetry Appreciation", "Story: The Lost Letter", "Vocabulary Building", "Essay Writing"],
  "Social Science": ["Early Societies", "Rivers and Civilisations", "Our Constitution", "Resources and Development", "Climate of India", "Democracy and Elections", "Trade and Markets", "Population"],
  Hindi: ["वर्ण विचार", "संज्ञा और सर्वनाम", "कारक", "अपठित गद्यांश", "पत्र लेखन", "कविता: पुष्प की अभिलाषा", "निबंध लेखन", "मुहावरे"],
  "Computer Science": ["Computational Thinking", "Computers: Abacus to Robots", "Tables in MS Word", "Data and AI", "Fun with MS PowerPoint", "Algorithms and Flowcharts", "Scratch: Using Variables in Coding", "Internet Safety"],
};

let rowSeq = 0;
export const rid = () => `r${Date.now().toString(36)}${(rowSeq++).toString(36)}`;
const row = (kind: QuestionKind, count: number, marks = KIND_DEFAULT_MARKS[kind], withPicture = 0): LayoutRow => ({ id: rid(), kind, count, marks, withPicture });

export const rowMarks = (r: LayoutRow) => r.count * r.marks;
export const sectionMarks = (s: LayoutSection) => s.rows.reduce((t, r) => t + rowMarks(r), 0);
export const layoutMarks = (l: LayoutSection[]) => l.reduce((t, s) => t + sectionMarks(s), 0);
export const layoutQuestions = (l: LayoutSection[]) => l.reduce((t, s) => t + s.rows.reduce((u, r) => u + r.count, 0), 0);

/** Balanced three-section layout (objective / short / application & long) scaled to the target marks. */
export function suggestLayout(target: number): LayoutSection[] {
  const f = Math.max(0.2, target / 50);
  const sc = (n: number) => Math.max(1, Math.round(n * f));
  const layout: LayoutSection[] = [
    { id: rid(), letter: "A", title: "Objective", rows: [row("mcq", sc(6)), row("fill", sc(6)), row("tf", sc(5))] },
    { id: rid(), letter: "B", title: "Short answers", rows: [row("short", sc(5), 2), row("picture", sc(2), 2)] },
    { id: rid(), letter: "C", title: "Application & long answers", rows: [row("case", Math.max(1, Math.round(f)), 4), row("long", sc(4), 5)] },
  ];
  let delta = target - layoutMarks(layout);
  const rows = layout.flatMap((s) => s.rows);
  const oneMark = rows.filter((r) => r.marks === 1);
  for (let guard = 0; delta !== 0 && guard < 400; guard++) {
    if (delta > 0) { oneMark[guard % oneMark.length].count += 1; delta -= 1; continue; }
    const trim = rows.filter((r) => r.count > 1 && r.marks <= -delta).sort((a, b) => b.marks - a.marks)[0];
    if (!trim) break;
    trim.count -= 1; delta += trim.marks;
  }
  return layout;
}

/* Sample question generator ---------------------------------------------------------- */
const EN: Record<QuestionKind, ((t: string, i: number) => { text: string; options?: string[]; answer: string })[]> = {
  mcq: [(t, i) => {
    const correct = `It is the central idea studied in "${t}"`;
    const wrong = ["It is unrelated to this chapter", "It is only taught in higher classes", "None of these"];
    const options = [...wrong]; options.splice(i % 4, 0, correct);
    return { text: `Which of the following best describes "${t}"?`, options, answer: `${"ABCD"[i % 4]}. ${correct}` };
  }],
  fill: [(t) => ({ text: `______ is a key term you learnt in "${t}".`, answer: `Key term of "${t}"` })],
  tf: [
    (t) => ({ text: `State whether true or false: The ideas in "${t}" can be seen in everyday life.`, answer: "True" }),
    (t) => ({ text: `State whether true or false: "${t}" has no real-life application.`, answer: "False" }),
  ],
  short: [
    (t) => ({ text: `Define the main idea of "${t}" in two sentences.`, answer: "Any correct two-sentence definition" }),
    (t) => ({ text: `Give two examples related to "${t}".`, answer: "Any two relevant examples" }),
    (t) => ({ text: `State any two points you have learnt in "${t}".`, answer: "Any two relevant points" }),
  ],
  picture: [(t) => ({ text: `Observe the picture and answer: what does it show about "${t}"?`, answer: "Observation matching the picture" })],
  case: [(t) => ({ text: `Read the passage based on "${t}" and answer: (a) What is the main idea? (b) Give one supporting detail. (c) Suggest a suitable title.`, answer: "(a) Main idea  (b) One supporting detail  (c) Suitable title" })],
  long: [
    (t) => ({ text: `Explain "${t}" in detail with a suitable example.`, answer: "Explanation with a relevant example, 5 points" }),
    (t) => ({ text: `Discuss the importance of "${t}" with reference to daily life.`, answer: "Importance discussed with 2–3 daily-life links" }),
  ],
};
const HI: Record<QuestionKind, ((t: string, i: number) => { text: string; options?: string[]; answer: string })[]> = {
  mcq: [(t, i) => {
    const correct = `यह "${t}" का मुख्य विचार है`;
    const wrong = ["इसका इस पाठ से कोई संबंध नहीं है", "यह केवल ऊँची कक्षाओं में पढ़ाया जाता है", "इनमें से कोई नहीं"];
    const options = [...wrong]; options.splice(i % 4, 0, correct);
    return { text: `"${t}" के बारे में निम्नलिखित में से कौन-सा कथन सही है?`, options, answer: `${"ABCD"[i % 4]}. ${correct}` };
  }],
  fill: [(t) => ({ text: `______ "${t}" का एक प्रमुख शब्द है।`, answer: `"${t}" का प्रमुख शब्द` })],
  tf: [(t) => ({ text: `सही या गलत लिखिए: "${t}" के विचार दैनिक जीवन में दिखाई देते हैं।`, answer: "सही" }), (t) => ({ text: `सही या गलत लिखिए: "${t}" का जीवन में कोई उपयोग नहीं है।`, answer: "गलत" })],
  short: [(t) => ({ text: `"${t}" का मुख्य विचार दो वाक्यों में लिखिए।`, answer: "कोई भी सही दो वाक्य" }), (t) => ({ text: `"${t}" से संबंधित दो उदाहरण दीजिए।`, answer: "कोई भी दो उचित उदाहरण" })],
  picture: [(t) => ({ text: `चित्र देखकर बताइए कि यह "${t}" के बारे में क्या दर्शाता है।`, answer: "चित्र के अनुरूप उत्तर" })],
  case: [(t) => ({ text: `"${t}" पर आधारित गद्यांश पढ़कर उत्तर दीजिए: (क) मुख्य विचार क्या है? (ख) एक सहायक तथ्य लिखिए। (ग) उचित शीर्षक दीजिए।`, answer: "(क) मुख्य विचार  (ख) एक तथ्य  (ग) शीर्षक" })],
  long: [(t) => ({ text: `"${t}" को उपयुक्त उदाहरण सहित विस्तार से समझाइए।`, answer: "उदाहरण सहित 5 बिंदु" }), (t) => ({ text: `दैनिक जीवन के संदर्भ में "${t}" का महत्व बताइए।`, answer: "2–3 दैनिक जीवन संबंध सहित महत्व" })],
};

export interface PaperConfig {
  title: string; school: string; assessmentType: string; grade: string; subject: string; language: PaperLanguage;
  durationMin: number; totalMarks: number; chapters: string[]; ownMaterial?: string; aiNotes?: string; layout: LayoutSection[]; ownerId: string;
}

export function generatePaper(cfg: PaperConfig): Paper {
  const topics = cfg.chapters.length ? cfg.chapters : [cfg.language === "Hindi" ? "अपलोड की गई सामग्री" : "your uploaded material"];
  const bank = cfg.language === "Hindi" ? HI : EN;
  let n = 0;
  const used: Record<string, number> = {};
  const sections: PaperSection[] = cfg.layout.map((s) => {
    const questions: PaperQuestion[] = [];
    s.rows.forEach((r) => {
      for (let i = 0; i < r.count; i++) {
        const key = r.kind;
        const idx = (used[key] = (used[key] ?? -1) + 1);
        const topic = topics[(n + i) % topics.length];
        const tpl = bank[r.kind][idx % bank[r.kind].length];
        const q = tpl(topic, idx);
        const hasPicture = r.kind === "picture" || i < r.withPicture;
        questions.push({ n: ++n, kind: r.kind, text: hasPicture && r.kind !== "picture" ? `${q.text} [Picture given]` : q.text, options: q.options, answer: q.answer, marks: r.marks, hasPicture });
      }
    });
    return { letter: s.letter, title: s.title, marks: questions.reduce((t, q) => t + q.marks, 0), questions };
  });
  return {
    id: `qp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, title: cfg.title.trim(), school: cfg.school.trim(), assessmentType: cfg.assessmentType, grade: cfg.grade, subject: cfg.subject,
    language: cfg.language, durationMin: cfg.durationMin, totalMarks: sections.reduce((t, s) => t + s.marks, 0), chapters: cfg.chapters, ownMaterial: cfg.ownMaterial, aiNotes: cfg.aiNotes?.trim() || undefined,
    createdAt: new Date().toISOString(), ownerId: cfg.ownerId, sections,
  };
}

/* Tiny external store ---------------------------------------------------------------- */
function seed(): Paper[] {
  const mk = (title: string, ownerId: string, assessmentType: string, grade: string, subject: string, marks: number, duration: number, chapterCount: number, createdAt: string, language: PaperLanguage = "English"): Paper => {
    const p = generatePaper({ title, school: "Greenfield Public School", assessmentType, grade, subject, language, durationMin: duration, totalMarks: marks, chapters: (CHAPTERS[subject] ?? []).slice(0, chapterCount), layout: suggestLayout(marks), ownerId });
    return { ...p, id: `qp-seed-${title.replace(/\W+/g, "").toLowerCase().slice(0, 14)}`, createdAt };
  };
  return [
    mk("Science Unit Test 2 · Electricity", "u-meera", "Unit Test", "9", "Science", 20, 45, 3, "2026-03-04T09:30:00.000Z"),
    mk("Science Half-Yearly Examination 2025–26", "u-meera", "Half-Yearly", "10", "Science", 80, 120, 8, "2026-02-12T11:10:00.000Z"),
    mk("Class 10 Science Practice Set 1", "u-rahul", "Practice", "10", "Science", 25, 60, 4, "2026-02-27T14:05:00.000Z"),
    mk("Mathematics Monthly Test · Algebra", "u-ananya", "Monthly Test", "9", "Mathematics", 30, 60, 3, "2026-03-01T08:45:00.000Z"),
    mk("English SA 1 · Grammar & Writing", "u-farhan", "SA", "10", "English", 50, 90, 5, "2026-01-30T10:20:00.000Z"),
  ];
}

let papers: Paper[] = seed();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const usePapers = () => useSyncExternalStore(subscribe, () => papers);
export const addPaper = (p: Paper) => { papers = [p, ...papers]; emit(); };
export const removePaper = (id: string) => { papers = papers.filter((p) => p.id !== id); emit(); };
