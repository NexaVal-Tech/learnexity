// components/admin/courses/PageCopyFields.tsx
//
// Admin → Courses → Edit → "Page text": this course's own wording for the
// course details page. Every box shows the shared text (Website CMS →
// Course pages) as its placeholder; leave a box empty to keep using it.
import React, { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { COURSE_DETAIL_FIELDS } from "@/lib/cms/globalSchemas";
import { useCoursePageCopy } from "@/lib/cms/coursePage";
import type { Field } from "@/lib/cms/fields";
import type { PathwayKey } from "@/components/catalog/pathways";

export type PageCopy = Record<string, string>;

const PATHWAY_OVERRIDES: { key: string; label: string; rows?: number }[] = [
  { key: "tag", label: "Tag at the top" },
  { key: "who", label: "Who this is for", rows: 3 },
  { key: "prereqs", label: "Prerequisites", rows: 2 },
  { key: "format", label: "Program structure — format" },
  { key: "schedule", label: "Program structure — schedule" },
  { key: "support", label: "Program structure — support" },
];

const input =
  "w-full px-3 py-2 text-sm border border-gray-200 dark:border-white/20 bg-white dark:bg-white/5 text-gray-900 dark:text-white rounded-lg placeholder:text-gray-400";

/** Flatten "section" groups into rows of plain text fields. */
function sections(): { label: string; help?: string; fields: Field[] }[] {
  return COURSE_DETAIL_FIELDS.map((s) => ({
    label: s.label,
    help: s.help,
    fields: s.type === "group" ? s.fields.filter((f) => f.type === "text" || f.type === "textarea" || f.type === "url") : [],
  })).filter((s) => s.fields.length);
}

export default function PageCopyFields({
  value,
  onChange,
  pathway,
}: {
  value: PageCopy;
  onChange: (v: PageCopy) => void;
  pathway: PathwayKey;
}) {
  const shared = useCoursePageCopy();
  const [open, setOpen] = useState<string | null>("Pathway text");
  const set = (k: string, v: string) => {
    const next = { ...value };
    if (v.trim() === "") delete next[k];
    else next[k] = v;
    onChange(next);
  };
  const count = Object.keys(value).length;

  // Plain render helpers (not components) so typing never remounts the inputs.
  const row = ({ k, label, rows, placeholder }: { k: string; label: string; rows?: number; placeholder: string }) => (
    <label key={k} className="block">
      <span className="flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
        {label}
        {value[k] !== undefined && (
          <button type="button" onClick={() => set(k, "")} className="text-[11px] font-normal text-[#4A3AFF] hover:underline">
            Use shared text
          </button>
        )}
      </span>
      {rows && rows > 1 ? (
        <textarea rows={rows} className={`${input} resize-y`} value={value[k] ?? ""} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} />
      ) : (
        <input className={input} value={value[k] ?? ""} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} />
      )}
    </label>
  );

  const section = (title: string, help: string | undefined, children: React.ReactNode) => (
    <div key={title} className="border border-gray-200 dark:border-white/10 rounded-lg">
      <button type="button" onClick={() => setOpen(open === title ? null : title)} className="w-full flex items-center gap-2 px-3 py-2 text-sm font-semibold text-gray-800 dark:text-gray-200">
        {open === title ? <ChevronDown size={15} /> : <ChevronRight size={15} />} {title}
      </button>
      {open === title && (
        <div className="px-3 pb-3 space-y-3">
          {help && <p className="text-[11px] text-gray-500">{help}</p>}
          {children}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Change any text on this course&apos;s page. Empty boxes use the shared text from Website CMS → Course pages (shown in grey).
        {count > 0 && <span className="ml-1 font-semibold text-gray-700 dark:text-gray-300">{count} custom {count === 1 ? "text" : "texts"} on this course.</span>}
      </p>

      {section(
        "Pathway text",
        "These normally come from the course's pathway.",
        PATHWAY_OVERRIDES.map((o) => row({ k: o.key, label: o.label, rows: o.rows, placeholder: String((shared.pathways[pathway] as any)?.[o.key] ?? "") }))
      )}

      {sections().map((s) =>
        section(
          s.label,
          s.help,
          s.fields.map((f) =>
            row({
              k: f.key,
              label: f.label,
              rows: f.type === "textarea" ? (f as any).rows ?? 2 : undefined,
              placeholder: String((shared.detail as any)[f.key] ?? ""),
            })
          )
        )
      )}
    </div>
  );
}
