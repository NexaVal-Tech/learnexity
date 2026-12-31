// pages/admin/cms/emails/index.tsx — Website CMS → Emails: every email the site sends.
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Loader2, Lock, Mail, PauseCircle, Search } from "lucide-react";
import AdminLayout from "@/components/layouts/AdminLayout";
import AdminRouteGuard from "@/components/admin/AdminRouteGuard";
import { apiErrorMessage, emailTemplatesAdmin, type EmailTemplateListItem } from "@/lib/cms/adminClient";

export default function CmsEmailsPage() {
  const [items, setItems] = useState<EmailTemplateListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [allPaused, setAllPaused] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    emailTemplatesAdmin
      .list()
      .then((r) => {
        setItems(r.templates);
        setAllPaused(!!r.all_paused);
      })
      .catch((e) => setError(apiErrorMessage(e, "Couldn't load emails.")));
  }, []);

  const toggleEmail = async (t: EmailTemplateListItem) => {
    if (t.locked || busy) return;
    const next = !t.enabled;
    if (!next && !window.confirm(`Turn off “${t.label}”? It will not be sent to anyone until you turn it back on.`)) return;
    setBusy(t.key);
    setError(null);
    try {
      const r = await emailTemplatesAdmin.setEnabled(t.key, next);
      setItems((list) => (list ?? []).map((x) => (x.key === t.key ? { ...x, enabled: r.enabled } : x)));
      setNotice(r.message);
    } catch (e) {
      setError(apiErrorMessage(e, "Couldn't change this email."));
    } finally {
      setBusy(null);
    }
  };

  const togglePauseAll = async () => {
    if (busy) return;
    const next = !allPaused;
    if (next && !window.confirm("Pause ALL emails? Nothing will be sent except sign-up verification, payment confirmations and emails you send yourself (webinar joining link / recording), until you resume.")) return;
    setBusy("__all");
    setError(null);
    try {
      const r = await emailTemplatesAdmin.setAllPaused(next);
      setAllPaused(r.all_paused);
      setNotice(r.message);
    } catch (e) {
      setError(apiErrorMessage(e, "Couldn't change this setting."));
    } finally {
      setBusy(null);
    }
  };

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const map = new Map<string, EmailTemplateListItem[]>();
    (items ?? [])
      .filter((t) => !term || `${t.label} ${t.description}`.toLowerCase().includes(term))
      .forEach((t) => map.set(t.group, [...(map.get(t.group) ?? []), t]));
    return Array.from(map.entries());
  }, [items, q]);

  return (
    <AdminRouteGuard requiredPermission="cms">
      <AdminLayout>
        <div className="p-4 md:p-6 max-w-4xl mx-auto">
          <Link href="/admin/cms" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 mb-4">
            <ArrowLeft size={15} /> Website CMS
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Emails</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
            Change the subject and wording of the emails the site sends. Emails you haven&apos;t customised are sent with their original design.
          </p>

          {/* Master switch */}
          <div className={`mb-5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border p-4 ${allPaused ? "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10" : "border-gray-200 bg-white dark:border-white/10 dark:bg-[#0f0f14]"}`}>
            <PauseCircle size={20} className={allPaused ? "text-amber-600" : "text-[#4A3AFF]"} />
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">{allPaused ? "All emails are paused" : "Pause all emails"}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {allPaused
                  ? "Nothing is being sent except sign-up verification, payment confirmations and emails you send yourself. Turn it back on to resume."
                  : "Stops every email at once (except sign-up verification, payment confirmations and emails you send yourself). Each email below also has its own switch."}
              </p>
            </div>
            <Switch on={!allPaused} busy={busy === "__all"} onClick={togglePauseAll} label={allPaused ? "Paused" : "Sending"} />
          </div>

          {notice && (
            <div className="mb-4 px-4 py-2.5 rounded-lg text-sm bg-[#4A3AFF]/10 text-[#4A3AFF] flex">
              <span className="flex-1">{notice}</span>
              <button onClick={() => setNotice(null)} aria-label="Dismiss">✕</button>
            </div>
          )}

          <div className="relative mb-6">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search emails"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-gray-200 dark:border-white/15 bg-white dark:bg-[#0f0f14] text-sm text-gray-900 dark:text-white"
            />
          </div>

          {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
          {!items && !error && (
            <div className="flex justify-center py-20"><Loader2 className="animate-spin text-gray-400" /></div>
          )}

          <div className="space-y-8">
            {groups.map(([group, list]) => (
              <section key={group}>
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">{group}</h2>
                <div className="rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0f0f14] divide-y divide-gray-100 dark:divide-white/10">
                  {list.map((t) => {
                    const sending = t.locked || (t.enabled && (!allPaused || t.admin_sent));
                    return (
                      <div key={t.key} className="flex items-center gap-3 px-4 py-3">
                        <Link href={`/admin/cms/emails/${t.key}`} className="flex flex-1 min-w-0 items-center gap-3 hover:opacity-80">
                          <Mail size={16} className={`flex-shrink-0 ${sending ? "text-indigo-500" : "text-gray-300 dark:text-gray-600"}`} />
                          <div className="flex-1 min-w-0">
                            <p className={`font-medium text-sm ${sending ? "text-gray-900 dark:text-white" : "text-gray-400 dark:text-gray-500"}`}>{t.label}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                              {t.locked
                                ? "Always sent — needed for sign-ups and payments."
                                : !t.enabled
                                ? "Off — not being sent."
                                : allPaused && !t.admin_sent
                                ? "On, but paused by “Pause all emails”."
                                : t.description}
                            </p>
                          </div>
                          {t.customized && (
                            <span className="hidden sm:inline text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                              {t.customize_body ? "Custom text" : "Custom subject"}
                            </span>
                          )}
                          <ChevronRight size={16} className="text-gray-400" />
                        </Link>
                        {t.locked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 w-[76px] justify-end" title="Always sent">
                            <Lock size={12} /> Always on
                          </span>
                        ) : (
                          <Switch on={t.enabled} busy={busy === t.key} onClick={() => toggleEmail(t)} label={t.enabled ? "On" : "Off"} />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      </AdminLayout>
    </AdminRouteGuard>
  );
}

function Switch({ on, busy, onClick, label }: { on: boolean; busy?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center gap-2 flex-shrink-0 disabled:opacity-60"
    >
      <span className={`text-[11px] font-semibold w-12 text-right ${on ? "text-[#4A3AFF]" : "text-gray-400"}`}>{busy ? "…" : label}</span>
      <span className={`relative w-10 h-6 rounded-full transition-colors ${on ? "bg-[#4A3AFF]" : "bg-gray-300 dark:bg-white/20"}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}
