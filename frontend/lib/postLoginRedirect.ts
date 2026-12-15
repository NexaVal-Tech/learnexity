// lib/postLoginRedirect.ts
//
// Remembers the payment page a logged-out visitor came from (usually an
// email "Proceed to Payment" link) so login / Google sign-in / sign-up can
// send them straight back to it.
//
// Stored in BOTH sessionStorage and localStorage (with a 2-hour expiry) so
// it survives the common case where login finishes in another tab, e.g.
// after clicking an email-verification link. Only same-site payment paths
// are ever accepted, so this can't be abused as an open redirect.

const KEY = "post_login_redirect";
const MAX_AGE_MS = 2 * 60 * 60 * 1000;
const SAFE = /^\/user\/payment\/[A-Za-z0-9_-]+(\?[A-Za-z0-9_=&%.-]*)?$/;

export function savePostLoginRedirect(path?: string) {
  if (typeof window === "undefined") return;
  // Read the real URL, not router.asPath — on a statically optimised dynamic
  // route asPath can still be the "/user/payment/[enrollmentId]" pattern.
  const p = path ?? window.location.pathname + window.location.search;
  if (!SAFE.test(p)) return;
  try { sessionStorage.setItem(KEY, p); } catch {}
  try { localStorage.setItem(KEY, JSON.stringify({ p, at: Date.now() })); } catch {}
}

export function consumePostLoginRedirect(): string | null {
  if (typeof window === "undefined") return null;
  let p: string | null = null;
  try { p = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch {}
  try {
    const raw = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    if (!p && raw) {
      const v = JSON.parse(raw);
      if (v && typeof v.p === "string" && Date.now() - Number(v.at) < MAX_AGE_MS) p = v.p;
    }
  } catch {}
  return p && SAFE.test(p) ? p : null;
}
