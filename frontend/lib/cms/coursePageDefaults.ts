// lib/cms/coursePageDefaults.ts — data only (no React), so globalDefaults can import it.
//
// Every fixed piece of text on the course pages — the course details page
// (/courses/[id]), the pathway listing pages (/courses, /flex,
// /intermediate, /courses/courses, /free-courses) and the pathway cards —
// editable in Admin → Website CMS → Course pages.
//
// Course data itself (title, description, prices, learnings, tools, …)
// still comes from the course settings. Any detail-page text can also be
// overridden for ONE course in Admin → Courses → Edit → Page text
// (course.page_copy); an empty override falls back to the shared text.
import { PATHWAYS, type PathwayDef, type PathwayKey } from "@/components/catalog/pathways";

export type PathwayCopy = {
  title: string;
  tagline: string;
  audience: string;
  outcome: string;
  outcomeNote: string;
  tag: string;
  who: string;
  prereqs: string;
  format: string;
  schedule: string;
  support: string;
};

export type ListingCopy = {
  metaTitle: string;
  metaDescription: string;
  heroTitle: string;
  heroSubtitle: string;
  heroBadge: string;
};

export const DETAIL_DEFAULTS = {
  backLink: "Back to Programs",
  inDemandBadge: "In-Demand",
  freeBadge: "Free",
  enrolledBadge: "You're enrolled",
  applyButton: "Apply Now",
  freeButton: "Enroll for Free",
  enrollingLabel: "Enrolling…",
  completePaymentButton: "Complete Payment",
  continueButton: "Continue Learning",
  talkToExpertHero: "Talk to Expert",
  talkToExpertSide: "Talk to an expert",
  talkToExpertHref: "/consultation",
  whoTitle: "Who This Is For",
  prereqTitle: "Prerequisites",
  learnTitle: "By the end of the program, you should be able to:",
  toolsTitle: "Key Tools & Technologies",
  toolsSubtitle: "The stack you'll work with.",
  buildTitle: "What You'll Build",
  buildSubtitle: "Real-world systems for your portfolio.",
  capstoneBadge: "CAPSTONE",
  capstoneTitle: "Capstone Project",
  benefitsLabel: "Key Benefits",
  jobRolesTitle: "Job Roles",
  jobRolesSubtitle: "The roles this program prepares you for — from your first job to senior positions.",
  jobRolesImage: "/images/career-path.png",
  levelEntry: "Entry Level",
  levelMid: "Mid Level",
  levelAdvanced: "Advanced Level",
  levelSpecialized: "Specialized Roles",
  industriesTitle: "Industries & Applications",
  industriesSubtitle: "Discover how this course translates into real-world impact across industries.",
  instructorTitle: "Your Instructor",
  instructorsTitle: "Your Instructors",
  readBio: "Read full bio",
  showLess: "Show less",
  teamProfile: "View profile on Meet Our Team",
  nextTitle: "What Comes Next",
  nextIntro: "After the program, you can use your capability to pursue:",
  nextSteps: "Employment\nFreelance Projects\nConsulting\nInternships\nEntrepreneurship\nFurther Specialization",
  nextReady: "Ready to start your journey?",
  nextContinue: "Pick up where you left off.",
  commitmentTitle: "Our Commitment",
  commitmentLead: "We don’t believe learning should end with a certificate.",
  commitmentText1:
    "We are committed to developing practical skills through relevant learning, real-world application, performance validation, and structured support.",
  commitmentText2:
    "Our goal is to help people become more capable, more adaptable, and better prepared to create value as technology and the economy evolve.",
  includesTitle: "Program Includes",
  includes:
    "Structured instruction\nPractical projects & Assessments\nMentorship/support\nPortfolio development\n2 months global certifications support",
  structureTitle: "Program Structure",
  structureDuration: "Duration",
  structureLevel: "Level",
  structureFormat: "Format",
  structureSchedule: "Schedule",
  structureSupport: "Support",
  salaryTitle: "Avg. Earning Potential",
  salaryEntry: "Entry level",
  salaryMid: "Mid level",
  salarySenior: "Senior level",
  salaryNote: "Global remote opportunities",
  investmentLabel: "Program Investment",
  freePrice: "Free",
  checkoutPricing: "See pricing at checkout",
  freeNote: "No payment required",
  paymentNote: "Flexible payment options available",
  validationTitle: "Learnexity Validation",
  validationLead: "Qualified individuals will get",
  validationBadge: "Learnexity Verified",
  validationText:
    "Which allows you to join our verified talent pool for potential employment opportunities, projects, and employer partnerships.",
  scholarshipLabel: "Scholarship available",
  preparingPayment: "Preparing payment…",
  cancelLabel: "Cancel",
};

export type DetailCopy = typeof DETAIL_DEFAULTS;

const pathwayDefaults = (p: PathwayDef): PathwayCopy => ({
  title: p.title,
  tagline: p.tagline,
  audience: p.audience,
  outcome: p.outcome,
  outcomeNote: p.outcomeNote ?? "",
  tag: p.tag,
  who: p.who,
  prereqs: p.prereqs,
  format: p.structure.format,
  schedule: p.structure.schedule,
  support: p.structure.support,
});

export const COURSE_PAGE_DEFAULTS = {
  detail: DETAIL_DEFAULTS,
  pathways: {
    flex: pathwayDefaults(PATHWAYS.flex),
    accelerator: pathwayDefaults(PATHWAYS.accelerator),
    deeptech: pathwayDefaults(PATHWAYS.deeptech),
    free: pathwayDefaults(PATHWAYS.free),
  } as Record<PathwayKey, PathwayCopy>,
  catalog: {
    cardsLabel: "Our Pathways",
    cardsTitle: "Find Your Next Step",
    cardsSubtitle: "Different starting points. One direction: greater capability.",
    flagshipCard: "Flagship",
    flagshipHeader: "Flagship Pathway",
    explore: "Explore Pathway",
    outcomeLabel: "Outcome:",
    emptyText: "New courses in this pathway are coming soon.",
    emptyFree: "No free courses available yet.",
    popularBadge: "Popular",
  },
  listings: {
    overview: {
      metaTitle: "Courses - Our Pathways | Learnexity",
      metaDescription:
        "Foundation, Accelerator, DeepTech and free courses. Different starting points, one direction: greater capability. Choose the pathway that fits your goals.",
      heroTitle: "Our Pathways",
      heroSubtitle: "Different starting points. One direction: greater capability. Choose the pathway that fits your current goals.",
      heroBadge: "Expert-led programmes, live classes & one-on-one coaching",
    },
    flex: {
      metaTitle: "Flexible Courses - Learn at your own pace | Learnexity",
      metaDescription: "Self-paced programmes designed to fit your schedule. Learn tech skills on your own terms.",
      heroTitle: "Foundation / Flex",
      heroSubtitle: "Flexible programmes, learn at your own pace, on your own schedule.",
      heroBadge: "Self-Paced",
    },
    accelerator: {
      metaTitle: "Career Accelerator Courses - Learnexity",
      metaDescription: "Already have foundational knowledge? Move faster with our Career Accelerator track.",
      heroTitle: "Accelerator",
      heroSubtitle: "Already have the basics? Move faster with our Career Accelerator track.",
      heroBadge: "Career Accelerator",
    },
    deeptech: {
      metaTitle: "Courses - Expert-led mentorship programmes | Learnexity",
      metaDescription: "Group mentorship and one-on-one coaching programmes designed to launch you into high-paying tech careers.",
      heroTitle: "DeepTech",
      heroSubtitle: "Expert-led programmes, live classes & one-on-one coaching to launch you into high-paying tech careers.",
      heroBadge: "Live Classes & Mentorship",
    },
    free: {
      metaTitle: "Free Courses - Learnexity",
      metaDescription: "Enroll in our free courses and get full access to resources — no payment required.",
      heroTitle: "Free Courses",
      heroSubtitle: "Enroll in our free courses, no payment required, full access from day one.",
      heroBadge: "100% Free",
    },
  } as Record<"overview" | PathwayKey, ListingCopy>,
};

export type CoursePageCopy = typeof COURSE_PAGE_DEFAULTS;

export const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);

/** Saved strings over defaults; empty/blank saved strings fall back to the default. */
export function overlay<T extends Record<string, any>>(def: T, saved: unknown): T {
  if (!isObj(saved)) return def;
  const out: Record<string, any> = { ...def };
  for (const k of Object.keys(def)) {
    const d = def[k];
    const v = saved[k];
    if (isObj(d)) out[k] = overlay(d, v);
    else if (typeof d === "string" && typeof v === "string" && v.trim() !== "") out[k] = v;
  }
  return out as T;
}

export function mergeCoursePage(saved: unknown): CoursePageCopy {
  return overlay(COURSE_PAGE_DEFAULTS, saved);
}

/** One line per item (used for "Program Includes" and "What Comes Next"). */
export function lines(text: string): string[] {
  return String(text ?? "")
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);
}

