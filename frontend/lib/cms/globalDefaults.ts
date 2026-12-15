// lib/cms/globalDefaults.ts
//
// Default navbar + footer content — exactly what was hard-coded in
// components/navbar/Navbar.tsx and components/footer/Footer.tsx before the
// CMS. Used until an admin saves their own version, and as the base that
// saved data is merged over (so fields added later always have a value).
import type { CmsGlobals, FooterData, NavbarData, NavEntryData, NavPageLink, ScholarshipCopy } from './types';
import { COURSE_PAGE_DEFAULTS, mergeCoursePage } from './coursePageDefaults';

export const NAVBAR_DEFAULTS: NavbarData = {
  logo: '/images/Logo.png',
  logoAlt: 'Learnexity',
  entries: [
    { kind: 'link', label: 'Home', href: '/' },
    {
      kind: 'group',
      label: 'Courses',
      items: [
        { label: 'Deep Tech Programs', href: '/courses/courses', description: 'Group mentorship & one-on-one coaching', coursePanel: 'deeptech', panelTitle: 'Mentorship Courses' },
        { label: 'Career Accelerator Programs', href: '/intermediate', description: 'For learners past the basics', coursePanel: 'intermediate', panelTitle: 'Career Accelerator Courses' },
        { label: 'Flexible Programs', href: '/flex', description: 'Self-paced programmes', coursePanel: 'flex', panelTitle: 'Self-Paced Courses' },
        { label: 'Free Programs', href: '/free-courses', description: 'Enroll and get full access, no payment', coursePanel: 'free', panelTitle: 'Free Courses' },
      ],
    },
    { kind: 'link', label: 'B2B', href: '/b2b' },
    {
      kind: 'group',
      label: 'Learn More',
      items: [
        { label: 'About Us', href: '/about', description: 'Our story and mission', coursePanel: 'none' },
        { label: 'Contact Us', href: '/contact', description: 'Get in touch', coursePanel: 'none' },
        { label: 'Meet our Team', href: '/our-team', description: 'Get in touch', coursePanel: 'none' },
      ],
    },
    { kind: 'link', label: 'Community', href: '/community' },
    { kind: 'link', label: 'Refer & Earn', href: '/refer&earn' },
  ],
  loginLabel: 'Log in',
  loginHref: '/user/auth/login',
  dashboardLabel: 'Dashboard',
  showThemeToggle: true,
  cta: { label: 'Book a consultation', href: '/consultation', show: true },
  browseAllLabel: 'Browse all',
};

export const FOOTER_DEFAULTS: FooterData = {
  showCta: true,
  ctaHeading: 'Ready to Transform Your Career?',
  ctaText: 'Choose your path and secure your spot in the next cohort starting soon',
  ctaPrimary: { label: 'Explore Courses', href: '/courses/courses' },
  ctaSecondary: { label: 'Talk to Expert', href: '/consultation' },
  logo: '',
  copyright: '© 2025 Learnexity. All rights reserved.',
  columns: [
    {
      title: 'Quick Links',
      links: [
        { label: 'Course Catalog', href: '/courses/courses' },
        { label: 'About Us', href: '/about' },
        { label: 'Community', href: '/community' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: 'Privacy Policy', href: '/privacy-policy' },
        { label: 'Terms of Services', href: '/terms-of-services' },
        { label: 'Refund Policy', href: '/refund-policy' },
      ],
    },
    {
      title: 'Contact Us',
      links: [
        { label: 'info@learnexity.org', href: 'mailto:info@learnexity.org' },
        { label: '+1 (276) 252-8415', href: 'tel:+12762528415' },
      ],
    },
  ],
  socials: [],
  poweredByLabel: 'Powered by',
  poweredByLogo: '/images/logo.svg',
  poweredByHref: 'https://nexavaluable.com',
  showPoweredBy: true,
};

export const SCHOLARSHIP_DEFAULTS: ScholarshipCopy = {
  welcomeTitle: 'One quick step first.',
  welcomeText: 'Before you pay for {course}, you can apply for a scholarship. Every application is reviewed by our team, and approved students only pay the registration fee.',
  applyButton: 'Apply for a Scholarship',
  skipButton: 'Skip — pay full price',
  pickerTitle: 'Apply for a scholarship',
  pickerSubtitle: 'First choose a pathway, then the course you want the scholarship for. Your application will be tied to this course.',
  pickerNote: 'Every application is reviewed by our team. You can have one application open at a time.',
  pickerContinue: 'Continue to Application',
  applicationLabel: 'Scholarship Application',
  submitButton: 'Submit Application',
  awardBadge: 'Scholarship approved',
  awardHeading: 'Congratulations — your scholarship has been approved',
  awardMessage: 'Your scholarship for {course} has been approved. You only pay the registration fee to secure your spot.',
  awardButton: 'Proceed to Payment',
  paymentBanner: "You've been awarded a scholarship for {course} — you only pay the registration fee.",
  paymentDiscountLabel: 'Scholarship',
  paymentFeeLabel: 'Registration fee',
  alreadyAppliedMessage: 'You already have a scholarship application open. Please wait for our response by email before applying again.',
  alreadyUsedMessage: 'You have already used a scholarship on this course.',
};

export const GLOBAL_DEFAULTS: CmsGlobals = {
  navbar: NAVBAR_DEFAULTS,
  footer: FOOTER_DEFAULTS,
  scholarship: SCHOLARSHIP_DEFAULTS,
  navPages: [],
  coursePage: COURSE_PAGE_DEFAULTS,
};

/** Fill {placeholders} in CMS copy. */
export function fillCopy(text: string | undefined | null, vars: Record<string, string | number | null | undefined>): string {
  return String(text ?? '').replace(/\{([a-z0-9_]+)\}/gi, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

/** Merge saved global data over its defaults (top-level keys). */
export function mergeGlobals(saved: Partial<Record<keyof CmsGlobals, any>> | null | undefined): CmsGlobals {
  return {
    navbar: { ...NAVBAR_DEFAULTS, ...(saved?.navbar ?? {}) },
    footer: { ...FOOTER_DEFAULTS, ...(saved?.footer ?? {}) },
    scholarship: { ...SCHOLARSHIP_DEFAULTS, ...dropEmpty(saved?.scholarship) },
    navPages: cleanNavPages((saved as any)?.nav_pages),
    coursePage: mergeCoursePage((saved as any)?.course_page),
  };
}

function cleanNavPages(v: unknown): NavPageLink[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((p) => p && typeof p.href === 'string' && p.href.startsWith('/') && !p.href.startsWith('//') && typeof p.label === 'string' && p.label.trim())
    .map((p) => ({
      label: String(p.label).slice(0, 60),
      href: String(p.href),
      placement: p.placement === 'top' ? 'top' : 'group',
      group: String(p.group || 'Learn More').slice(0, 40),
      order: Number(p.order) || 0,
    }));
}

/**
 * Navbar entries with the CMS pages the admin placed in the menu merged in.
 * Pages already linked somewhere in the menu are skipped (no duplicates).
 */
export function withNavPages(entries: NavEntryData[] | undefined, pages: NavPageLink[] | undefined): NavEntryData[] {
  const out: NavEntryData[] = (entries ?? []).map((e) => (e.kind === 'group' ? { ...e, items: [...(e.items ?? [])] } : e));
  if (!pages?.length) return out;
  const norm = (h?: string) => (h || '').replace(/\/+$/, '') || '/';
  const linked = new Set<string>();
  out.forEach((e) => {
    if (e.href) linked.add(norm(e.href));
    (e.items ?? []).forEach((i) => linked.add(norm(i.href)));
  });
  const sorted = [...pages].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
  for (const p of sorted) {
    if (linked.has(norm(p.href))) continue;
    linked.add(norm(p.href));
    if (p.placement === 'top') {
      out.push({ kind: 'link', label: p.label, href: p.href });
      continue;
    }
    const name = (p.group || 'Learn More').trim();
    let g = out.find((e) => e.kind === 'group' && e.label.trim().toLowerCase() === name.toLowerCase());
    if (!g) {
      g = { kind: 'group', label: name, items: [] };
      out.push(g);
    }
    g.items = [...(g.items ?? []), { label: p.label, href: p.href, description: '', coursePanel: 'none' }];
  }
  return out;
}

/** Empty strings in saved copy fall back to the default text. */
function dropEmpty(o: Record<string, any> | null | undefined): Record<string, any> {
  return Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => !(typeof v === 'string' && v.trim() === '')));
}
