// components/admin/courses/PageLayoutFields.tsx
// Admin editor for the course page layout: reorder sections (up / down),
// show or hide each one, and move the small ones between the main column
// and the sidebar.
import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ArrowLeftRight, RotateCcw } from 'lucide-react';
import { DEFAULT_LAYOUT, SECTION_LABEL, SIDE_CAPABLE, type CourseLayout } from '@/components/courses/courseLayout';

type Col = 'main' | 'side';

export default function PageLayoutFields({ value, onChange }: { value: CourseLayout; onChange: (v: CourseLayout) => void }) {
  const move = (col: Col, i: number, d: -1 | 1) => {
    const list = [...value[col]];
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    onChange({ ...value, [col]: list });
  };
  const toggle = (col: Col, i: number) => {
    onChange({ ...value, [col]: value[col].map((it, k) => (k === i ? { ...it, show: !it.show } : it)) });
  };
  const switchCol = (col: Col, i: number) => {
    const other: Col = col === 'main' ? 'side' : 'main';
    const item = value[col][i];
    onChange({ ...value, [col]: value[col].filter((_, k) => k !== i), [other]: [...value[other], item] } as CourseLayout);
  };

  const renderCol = (col: Col, title: string, hint: string) => (
    <div>
      <p className="text-sm font-semibold text-gray-900 dark:text-white">{title}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">{hint}</p>
      <ol className="space-y-2">
        {value[col].map((it, i) => (
          <li
            key={it.key}
            className={`flex items-center gap-2 p-2.5 rounded-xl border ${it.show ? 'border-gray-200 dark:border-white/10 bg-white dark:bg-white/5' : 'border-dashed border-gray-300 dark:border-white/15 bg-gray-50 dark:bg-white/[0.02]'}`}
          >
            <span className="w-6 text-center text-xs font-semibold text-gray-400">{i + 1}</span>
            <span className={`flex-1 min-w-0 text-sm ${it.show ? 'text-gray-900 dark:text-white' : 'text-gray-400 line-through'}`}>
              {SECTION_LABEL[it.key] ?? it.key}
            </span>
            <button type="button" onClick={() => move(col, i, -1)} disabled={i === 0} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-30" aria-label="Move up"><ArrowUp size={15} /></button>
            <button type="button" onClick={() => move(col, i, 1)} disabled={i === value[col].length - 1} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-30" aria-label="Move down"><ArrowDown size={15} /></button>
            {SIDE_CAPABLE.includes(it.key) && (
              <button type="button" onClick={() => switchCol(col, i)} className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10" title={col === 'main' ? 'Move to sidebar' : 'Move to main column'} aria-label={col === 'main' ? 'Move to sidebar' : 'Move to main column'}>
                <ArrowLeftRight size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={() => toggle(col, i)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${it.show ? 'bg-[#4A3AFF]/10 text-[#4A3AFF]' : 'bg-gray-100 dark:bg-white/10 text-gray-500'}`}
            >
              {it.show ? <Eye size={13} /> : <EyeOff size={13} />} {it.show ? 'Shown' : 'Hidden'}
            </button>
          </li>
        ))}
        {value[col].length === 0 && <li className="text-xs text-gray-400 p-2">Nothing here.</li>}
      </ol>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xl">
          Use the arrows to change the order sections appear on this course&apos;s page, and Shown / Hidden to turn a section off.
          A section with no content (for example no tools added) stays hidden automatically. The price and Apply buttons always stay in the sidebar.
        </p>
        <button type="button" onClick={() => onChange(JSON.parse(JSON.stringify(DEFAULT_LAYOUT)))} className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:text-[#4A3AFF] whitespace-nowrap">
          <RotateCcw size={13} /> Reset to default
        </button>
      </div>
      {renderCol('main', 'Main column', 'Top to bottom, under the course header.')}
      {renderCol('side', 'Sidebar', 'Above the price and Apply button (Learnexity Validation shows below them).')}
    </div>
  );
}
