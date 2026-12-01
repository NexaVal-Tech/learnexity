// components/courses/courseLayout.ts
// Section order + show/hide for the course details page. Mirrors
// server/app/Support/CourseLayout.php (the server cleans what's saved).

export type LayoutItem = { key: string; show: boolean };
export type CourseLayout = { main: LayoutItem[]; side: LayoutItem[] };

export const SECTION_LABEL: Record<string, string> = {
  who: 'Who This Is For (+ prerequisites)',
  learn: 'What you will learn (outcomes)',
  tools: 'Key Tools & Technologies',
  build: "What You'll Build (capstone + key benefits)",
  job_roles: 'Job Roles',
  industries: 'Industries & Applications',
  instructors: 'Your Instructors',
  next: 'What Comes Next (+ Apply button)',
  commitment: 'Our Commitment',
  includes: 'Program Includes',
  structure: 'Program Structure',
  salary: 'Salary expectations (Avg. Earning Potential)',
  validation: 'Learnexity Validation',
};

export const MAIN_DEFAULT = ['who', 'learn', 'tools', 'build', 'job_roles', 'industries', 'instructors', 'next', 'commitment'];
export const SIDE_DEFAULT = ['includes', 'structure', 'salary', 'validation'];
/** Small sections that can also sit in the sidebar. */
export const SIDE_CAPABLE = ['includes', 'structure', 'salary', 'validation'];

export const DEFAULT_LAYOUT: CourseLayout = {
  main: MAIN_DEFAULT.map((key) => ({ key, show: true })),
  side: SIDE_DEFAULT.map((key) => ({ key, show: true })),
};

/** Same rules as the server: unknown keys dropped, missing ones restored. */
export function normalizeLayout(raw: unknown): CourseLayout {
  const all = [...MAIN_DEFAULT, ...SIDE_DEFAULT];
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<'main' | 'side', unknown>>;
  const seen = new Set<string>();
  const out: CourseLayout = { main: [], side: [] };
  (['main', 'side'] as const).forEach((col) => {
    const list = Array.isArray(r[col]) ? (r[col] as any[]) : [];
    list.forEach((it) => {
      const key = String(it?.key ?? '');
      if (!all.includes(key) || seen.has(key)) return;
      const target = col === 'side' && !SIDE_CAPABLE.includes(key) ? 'main' : col;
      out[target].push({ key, show: it?.show !== false });
      seen.add(key);
    });
  });
  MAIN_DEFAULT.forEach((k) => { if (!seen.has(k)) out.main.push({ key: k, show: true }); });
  SIDE_DEFAULT.forEach((k) => { if (!seen.has(k)) out.side.push({ key: k, show: true }); });
  return out;
}
