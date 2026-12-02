// pages/admin/backups.tsx — Admin → Backups (super admins only).
// Shows the backup setup, the last result, the copies kept on the server
// (downloadable), and a "Back up now" button. Backups are encrypted zips
// containing a standard MySQL .sql dump, emailed to the backup address.
import React, { useEffect, useState } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import AdminRouteGuard from '@/components/admin/AdminRouteGuard';
import { adminApi, handleAdminApiError } from '@/lib/adminApi';
import { Loader2, DatabaseBackup, Download, RefreshCw } from 'lucide-react';

interface BackupFile { file: string; size: number; created_at: string }
interface Status {
  recipient: string;
  password_set: boolean;
  daily_at: string;
  keep: number;
  running: boolean;
  last: null | { ok: boolean; file?: string; size?: number; tables?: number; method?: string; emailed?: string; error?: string; at: string; trigger: string; seconds?: number };
  backups: BackupFile[];
}

const CARD = 'bg-white dark:bg-[#0f0f14] border border-gray-200 dark:border-white/10 rounded-xl';
const size = (b?: number) => (!b ? '—' : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function AdminBackupsPage() {
  const [data, setData] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const load = async () => {
    try {
      setLoading(true);
      setData(await adminApi.get<Status>('/api/admin/backups'));
    } catch (e) {
      setMsg({ ok: false, text: handleAdminApiError(e) });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const runNow = async () => {
    if (!confirm(`Create a database backup now and email it to ${data?.recipient}?`)) return;
    try {
      setRunning(true); setMsg(null);
      const r = await adminApi.post<{ message: string }>('/api/admin/backups/run');
      setMsg({ ok: true, text: r.message });
      setTimeout(load, 15000);
    } catch (e) {
      setMsg({ ok: false, text: handleAdminApiError(e) });
    } finally {
      setRunning(false);
    }
  };

  const download = async (file: string) => {
    try {
      setDownloading(file);
      const blob = await adminApi.get<Blob>(`/api/admin/backups/${encodeURIComponent(file)}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setMsg({ ok: false, text: handleAdminApiError(e) });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <AdminRouteGuard requireSuperAdmin>
      <AdminLayout>
        <div className="p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900 dark:text-white flex items-center gap-2"><DatabaseBackup size={22} className="text-[#4A3AFF]" /> Database backups</h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">An encrypted copy of the whole database, emailed every night and whenever you press “Back up now”. Backups are always attached, so they stay in the inbox for good.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-200"><RefreshCw size={14} /> Refresh</button>
              <button onClick={runNow} disabled={running || !data?.password_set} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-[#4A3AFF] text-white disabled:opacity-50">
                {running ? <Loader2 size={15} className="animate-spin" /> : <DatabaseBackup size={15} />} Back up now
              </button>
            </div>
          </div>

          {msg && <p className={`text-sm ${msg.ok ? 'text-[#4A3AFF]' : 'text-red-600'}`}>{msg.text}</p>}

          {loading && !data ? (
            <div className={`${CARD} p-10 flex justify-center`}><Loader2 className="animate-spin text-gray-400" /></div>
          ) : data && (
            <>
              <div className={`${CARD} p-5 grid sm:grid-cols-2 gap-4 text-sm`}>
                <div><p className="text-xs uppercase tracking-wide text-gray-500">Sent to</p><p className="font-medium text-gray-900 dark:text-white mt-1">{data.recipient}</p></div>
                <div><p className="text-xs uppercase tracking-wide text-gray-500">Automatic backup</p><p className="font-medium text-gray-900 dark:text-white mt-1">Every night at {data.daily_at} (server time)</p></div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-gray-500">Backup password</p>
                  <p className={`font-medium mt-1 ${data.password_set ? 'text-gray-900 dark:text-white' : 'text-red-600'}`}>
                    {data.password_set ? 'Set (BACKUP_PASSWORD on the server)' : 'NOT SET — add BACKUP_PASSWORD to the server .env. No backups are sent until it is set.'}
                  </p>
                </div>
                <div><p className="text-xs uppercase tracking-wide text-gray-500">Copies kept on the server</p><p className="font-medium text-gray-900 dark:text-white mt-1">Last {data.keep}</p></div>
              </div>

              <div className={`${CARD} p-5 text-sm`}>
                <p className="font-semibold text-gray-900 dark:text-white mb-2">Last backup</p>
                {!data.last ? (
                  <p className="text-gray-500">No backup has run yet.</p>
                ) : data.last.ok ? (
                  <p className="text-gray-700 dark:text-gray-200">
                    {new Date(data.last.at).toLocaleString()} — <strong>{data.last.file}</strong>, {size(data.last.size)}, {data.last.tables} tables,
                    sent as {data.last.emailed} with the backup attached ({data.last.trigger === 'manual' ? 'Back up now' : 'nightly'}).
                  </p>
                ) : (
                  <p className="text-red-600">{new Date(data.last.at).toLocaleString()} — failed: {data.last.error}</p>
                )}
              </div>

              <div className={`${CARD} overflow-hidden`}>
                <p className="p-4 font-semibold text-gray-900 dark:text-white border-b border-gray-100 dark:border-white/10">Backups on the server</p>
                {data.backups.length === 0 ? (
                  <p className="p-4 text-sm text-gray-500">None yet.</p>
                ) : (
                  <ul className="divide-y divide-gray-100 dark:divide-white/10">
                    {data.backups.map((b) => (
                      <li key={b.file} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                        <span className="min-w-0">
                          <span className="font-medium text-gray-900 dark:text-white break-all">{b.file}</span>
                          <span className="block text-xs text-gray-500">{new Date(b.created_at).toLocaleString()} · {size(b.size)}</span>
                        </span>
                        <button onClick={() => download(b.file)} disabled={downloading === b.file} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-200 disabled:opacity-50">
                          {downloading === b.file ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Download
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={`${CARD} p-5 text-sm text-gray-600 dark:text-gray-300 space-y-1.5`}>
                <p className="font-semibold text-gray-900 dark:text-white">How to import a backup into MySQL</p>
                <p>1. Open the .zip with 7-Zip (Windows), Keka (Mac) or <code>7z x file.zip</code>, and enter the backup password. If it came in several emails (.zip.001, .zip.002 …), save all parts in one folder and open the .001 file with 7-Zip.</p>
                <p>2. Inside is a standard <code>.sql</code> file.</p>
                <p>3. phpMyAdmin → Import → choose the .sql file (or MySQL Workbench → Data Import, or <code>mysql -u USER -p DATABASE &lt; file.sql</code>).</p>
              </div>
            </>
          )}
        </div>
      </AdminLayout>
    </AdminRouteGuard>
  );
}
