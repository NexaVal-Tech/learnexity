// lib/cms/coursePage.ts — hooks for the CMS-edited course page text.
// Defaults, types and the merge live in ./coursePageDefaults.
import { useMemo } from "react";
import { useCmsGlobals } from "@/contexts/CmsGlobalsContext";
import { PATHWAYS, type PathwayDef, type PathwayKey } from "@/components/catalog/pathways";
import {
  COURSE_PAGE_DEFAULTS, isObj, overlay,
  type CoursePageCopy, type DetailCopy, type PathwayCopy,
} from "./coursePageDefaults";

export * from "./coursePageDefaults";

/** Shared CMS copy for the course pages. */
export function useCoursePageCopy(): CoursePageCopy {
  const g = useCmsGlobals();
  return g.coursePage ?? COURSE_PAGE_DEFAULTS;
}

/** Pathway definitions with their CMS-edited text (hrefs/endpoints unchanged). */
export function usePathways(): Record<PathwayKey, PathwayDef> {
  const copy = useCoursePageCopy();
  return useMemo(() => {
    const out = {} as Record<PathwayKey, PathwayDef>;
    (Object.keys(PATHWAYS) as PathwayKey[]).forEach((k) => {
      const c = copy.pathways[k];
      out[k] = {
        ...PATHWAYS[k],
        title: c.title,
        tagline: c.tagline,
        audience: c.audience,
        outcome: c.outcome,
        outcomeNote: c.outcomeNote || undefined,
        tag: c.tag,
        who: c.who,
        prereqs: c.prereqs,
        structure: { format: c.format, schedule: c.schedule, support: c.support },
      };
    });
    return out;
  }, [copy]);
}

/** Keys a single course may override in its own settings. */
export const COURSE_OVERRIDE_PATHWAY_KEYS = ["tag", "who", "prereqs", "format", "schedule", "support"] as const;

/**
 * Detail-page text for one course: shared CMS text, the pathway's text,
 * then the course's own overrides (course.page_copy) on top.
 */
export function useCourseDetailCopy(
  pageCopy: Record<string, unknown> | null | undefined,
  pathway: PathwayKey
): { d: DetailCopy; pw: PathwayCopy } {
  const copy = useCoursePageCopy();
  return useMemo(() => {
    const own = isObj(pageCopy) ? pageCopy : {};
    return { d: overlay(copy.detail, own), pw: overlay(copy.pathways[pathway], own) };
  }, [copy, pageCopy, pathway]);
}
