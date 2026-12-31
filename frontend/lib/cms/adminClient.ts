// lib/cms/adminClient.ts — admin-side CMS API calls + page revalidation.
import { adminApi } from "@/lib/adminApi";
import type { CmsPage, CmsSection, CmsSeo } from "./types";

export interface CmsPageListItem {
  slug: string;
  title: string;
  path: string;
  is_system: boolean;
  is_published: boolean;
  is_customized: boolean;
  section_count: number | null;
  updated_at: string | null;
}

export interface CmsMediaItem {
  id: number;
  type: "image" | "video";
  path: string;
  url: string;
  mime_type: string;
  size: number;
  original_name: string;
  alt: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
}

export interface CmsRevisionItem {
  id: number;
  subject_type: "page" | "global";
  subject_key: string;
  created_at: string;
  admin?: { id: number; name: string; email: string } | null;
  snapshot?: any;
}

export interface EmailTemplateListItem {
  key: string;
  label: string;
  group: string;
  description: string;
  customized: boolean;
  customize_body: boolean;
  /** Off = this email is not sent. */
  enabled: boolean;
  /** Sign-up verification / payment confirmation — always sent. */
  locked: boolean;
  /** Sent by an admin clicking a button — not affected by "Pause all". */
  admin_sent: boolean;
  updated_at: string | null;
}

export interface EmailTemplateDetail {
  key: string;
  label: string;
  description: string;
  placeholders: { name: string; label: string; sample: string }[];
  defaults: { subject: string; heading: string; body: string; button: string };
  enabled?: boolean;
  locked?: boolean;
  all_paused?: boolean;
  admin_sent?: boolean;
  template: {
    subject: string | null;
    customize_body: boolean;
    heading: string | null;
    body: string | null;
    button_label: string | null;
    updated_at: string | null;
  } | null;
}

export interface EmailTemplateInput {
  subject: string;
  customize_body: boolean;
  heading: string;
  body: string;
  button_label: string;
}

export const emailTemplatesAdmin = {
  list: () => adminApi.get<{ templates: EmailTemplateListItem[]; all_paused: boolean }>("/api/admin/cms/emails"),
  setEnabled: (key: string, enabled: boolean) =>
    adminApi.put<{ message: string; enabled: boolean }>(`/api/admin/cms/emails/${encodeURIComponent(key)}/enabled`, { enabled }),
  setAllPaused: (paused: boolean) =>
    adminApi.put<{ message: string; all_paused: boolean }>("/api/admin/cms/email-switches/pause-all", { paused }),
  get: (key: string) => adminApi.get<EmailTemplateDetail>(`/api/admin/cms/emails/${encodeURIComponent(key)}`),
  save: (key: string, input: EmailTemplateInput) => adminApi.put(`/api/admin/cms/emails/${encodeURIComponent(key)}`, input),
  reset: (key: string) => adminApi.delete(`/api/admin/cms/emails/${encodeURIComponent(key)}`),
  preview: (key: string, input: Partial<EmailTemplateInput>) =>
    adminApi.post<{ subject: string; html: string }>(`/api/admin/cms/emails/${encodeURIComponent(key)}/preview`, input),
  test: (key: string, input: Partial<EmailTemplateInput>) =>
    adminApi.post<{ message: string }>(`/api/admin/cms/emails/${encodeURIComponent(key)}/test`, input),
};

export const cmsAdmin = {
  listPages: () =>
    adminApi.get<{ system_pages: CmsPageListItem[]; custom_pages: CmsPageListItem[]; globals: { key: string; updated_at: string }[] }>(
      "/api/admin/cms/pages"
    ),

  getPage: (slug: string) =>
    adminApi.get<{ page: CmsPage | null; meta: { slug: string; is_system: boolean; is_customized: boolean; title: string; path: string } }>(
      `/api/admin/cms/pages/${encodeURIComponent(slug)}`
    ),

  createPage: (payload: { title: string; slug: string; sections?: CmsSection[] }) =>
    adminApi.post<{ page: CmsPage }>("/api/admin/cms/pages", payload),

  savePage: (
    slug: string,
    payload: {
      sections?: CmsSection[];
      seo?: CmsSeo;
      title?: string;
      is_published?: boolean;
      new_slug?: string;
      nav?: import("./types").CmsPageNav;
      base_updated_at?: string | null;
    }
  ) => adminApi.put<{ message: string; page: CmsPage; old_path: string | null }>(`/api/admin/cms/pages/${encodeURIComponent(slug)}`, payload),

  deletePage: (slug: string) => adminApi.delete<{ message: string; path: string }>(`/api/admin/cms/pages/${encodeURIComponent(slug)}`),

  getGlobal: (key: string) => adminApi.get<{ key: string; data: any; updated_at: string | null }>(`/api/admin/cms/globals/${key}`),

  saveGlobal: (key: string, data: any, base_updated_at?: string | null) =>
    adminApi.put<{ key: string; data: any; updated_at: string }>(`/api/admin/cms/globals/${key}`, { data, base_updated_at }),

  resetGlobal: (key: string) => adminApi.delete(`/api/admin/cms/globals/${key}`),

  revisions: (type: "page" | "global", key: string) =>
    adminApi.get<{ revisions: CmsRevisionItem[] }>("/api/admin/cms/revisions", { params: { type, key } }),

  revision: (id: number) => adminApi.get<{ revision: CmsRevisionItem }>(`/api/admin/cms/revisions/${id}`),

  restoreRevision: (id: number) => adminApi.post<{ message: string }>(`/api/admin/cms/revisions/${id}/restore`, {}),

  listMedia: (params: { type?: "image" | "video"; search?: string; page?: number; per_page?: number }) =>
    adminApi.get<{ data: CmsMediaItem[]; current_page: number; last_page: number; total: number }>("/api/admin/cms/media", { params }),

  uploadMedia: async (file: File, alt?: string, onProgress?: (pct: number) => void, signal?: AbortSignal): Promise<{ media: CmsMediaItem }> => {
    const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
    // Videos go up in small pieces, so their size isn't limited by the
    // server's per-request upload limit.
    if (isVideo) return uploadVideoInChunks(file, alt, onProgress, signal);

    const form = new FormData();
    form.append("file", file);
    if (alt) form.append("alt", alt);
    return adminApi.post<{ media: CmsMediaItem }>("/api/admin/cms/media", form, {
      timeout: 10 * 60 * 1000, // large videos on slow connections
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });
  },

  updateMedia: (id: number, alt: string) => adminApi.patch<{ media: CmsMediaItem }>(`/api/admin/cms/media/${id}`, { alt }),

  deleteMedia: (id: number, force = false) =>
    adminApi.delete<{ message: string }>(`/api/admin/cms/media/${id}`, { params: force ? { force: 1 } : undefined }),
};

/**
 * Ask the Next.js server to re-render these public pages now (see
 * pages/api/revalidate.ts). Returns false if it couldn't — the pages then
 * update on their own within ~10 minutes.
 */
export async function revalidatePaths(paths: string[]): Promise<boolean> {
  const token = typeof window !== "undefined" ? localStorage.getItem("admin_token") : null;
  if (!token || paths.length === 0) return false;
  try {
    const res = await fetch("/api/revalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ paths }),
    });
    if (!res.ok) return false;
    const body = await res.json();
    return Array.isArray(body.failed) ? body.failed.length === 0 : true;
  } catch {
    return false;
  }
}

/** Every public CMS path (for navbar/footer saves, which affect all pages). */
export async function allCmsPaths(): Promise<string[]> {
  try {
    const list = await cmsAdmin.listPages();
    return [
      ...list.system_pages.map((p) => p.path),
      ...list.custom_pages.filter((p) => p.is_published).map((p) => p.path),
    ];
  } catch {
    return [];
  }
}

export function apiErrorMessage(e: any, fallback = "Something went wrong."): string {
  return e?.response?.data?.message || e?.friendlyMessage || e?.message || fallback;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Chunked video upload: start → send each piece in order (retried up to 3
 * times on a dropped connection) → finish. Progress is reported 0–100.
 */
async function uploadVideoInChunks(
  file: File,
  alt?: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<{ media: CmsMediaItem }> {
  const start = await adminApi.post<{ upload_id: string; chunk_size: number }>("/api/admin/cms/media/chunked/start", {
    name: file.name,
    size: file.size,
  });
  const id = start.upload_id;
  let size = start.chunk_size || 4 * 1024 * 1024;

  try {
    let offset = 0;
    let index = 0;
    while (offset < file.size) {
      if (signal?.aborted) throw new Error("Upload cancelled");
      const piece = file.slice(offset, Math.min(file.size, offset + size));
      let attempt = 0;
      let shrink = false;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        try {
          await adminApi.post(`/api/admin/cms/media/chunked/${id}`, piece, {
            params: { index },
            timeout: 5 * 60 * 1000,
            signal,
            onUploadProgress: (e) => {
              if (onProgress) onProgress(Math.min(99, Math.round(((offset + (e.loaded ?? 0)) / file.size) * 100)));
            },
          });
          break;
        } catch (err: any) {
          const status = err?.response?.status;
          // Server (nginx) refuses pieces this big → send smaller pieces.
          if (status === 413 && size > 256 * 1024) {
            size = Math.floor(size / 2);
            shrink = true;
            break;
          }
          if (signal?.aborted || (status && status < 500 && status !== 408 && status !== 429) || ++attempt >= 3) throw err;
          await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
      }
      if (shrink) continue; // resend this part of the file in smaller pieces
      offset += piece.size;
      index++;
      onProgress?.(Math.min(99, Math.round((offset / file.size) * 100)));
    }
    const done = await adminApi.post<{ media: CmsMediaItem }>(`/api/admin/cms/media/chunked/${id}/finish`, { alt: alt || null }, { timeout: 5 * 60 * 1000 });
    onProgress?.(100);
    return done;
  } catch (err) {
    adminApi.delete(`/api/admin/cms/media/chunked/${id}`).catch(() => {});
    throw err;
  }
}
