// lib/cms/globalSchemas.ts — admin form schemas for the navbar and footer.
import { f, type Field } from "./fields";
import { NAVBAR_DEFAULTS, FOOTER_DEFAULTS, SCHOLARSHIP_DEFAULTS } from "./globalDefaults";
import { COURSE_PAGE_DEFAULTS, mergeCoursePage } from "./coursePageDefaults";

const linkFields = (labelHelp?: string): Field[] => [
  f.text("label", "Text", labelHelp ? { help: labelHelp } : {}),
  f.url("href", "Link", "A page path like /about, or a full https:// URL."),
  f.bool("newTab", "Open in a new tab"),
];

export const NAVBAR_FIELDS: Field[] = [
  f.image("logo", "Logo", "Shown at the top-left. A wide PNG/SVG about 136×38 works best."),
  f.text("logoAlt", "Logo description (for screen readers)"),
  f.list(
    "entries",
    "Menu items",
    [
      f.select("kind", "Type", [
        { value: "link", label: "Single link" },
        { value: "group", label: "Dropdown menu" },
      ]),
      f.text("label", "Menu text", { help: "e.g. Home, Courses, About…" }),
      { ...f.url("href", "Link"), showIf: { key: "kind", equals: "link" } },
      { ...f.bool("newTab", "Open in a new tab"), showIf: { key: "kind", equals: "link" } },
      {
        ...f.list(
          "items",
          "Dropdown items",
          [
            f.text("label", "Text"),
            f.url("href", "Link"),
            f.text("description", "Short description"),
            f.select(
              "coursePanel",
              "Show a live course list beside it",
              [
                { value: "none", label: "No — just a link" },
                { value: "deeptech", label: "Deep Tech courses" },
                { value: "intermediate", label: "Career Accelerator courses" },
                { value: "flex", label: "Flexible / self-paced courses" },
                { value: "free", label: "Free courses" },
              ],
              "The course list comes from Course Management and updates automatically."
            ),
            { ...f.text("panelTitle", "Course list heading"), showIf: { key: "coursePanel", equals: ["deeptech", "intermediate", "flex", "free"] } },
            f.bool("hidden", "Hide this item"),
          ],
          {
            itemLabelKey: "label",
            addLabel: "Add dropdown item",
            itemDefaults: { label: "New item", href: "/", description: "", coursePanel: "none", panelTitle: "", hidden: false },
          }
        ),
        showIf: { key: "kind", equals: "group" },
      },
      f.bool("hidden", "Hide this menu item"),
    ],
    {
      itemLabelKey: "label",
      addLabel: "Add menu item",
      max: 12,
      itemDefaults: { kind: "link", label: "New link", href: "/", newTab: false, items: [], hidden: false },
    }
  ),
  f.group("cta", "Highlighted button (right side)", [...linkFields(), f.bool("show", "Show this button")]),
  f.text("loginLabel", "“Log in” text"),
  f.url("loginHref", "“Log in” link"),
  f.text("dashboardLabel", "“Dashboard” text (signed-in students)"),
  f.text("browseAllLabel", "“Browse all” text in course lists"),
  f.bool("showThemeToggle", "Show the light/dark theme switch"),
];

export const FOOTER_FIELDS: Field[] = [
  f.bool("showCta", "Show the call-to-action band at the top"),
  { ...f.textarea("ctaHeading", "Heading", { rows: 2 }), showIf: { key: "showCta", equals: true } },
  { ...f.textarea("ctaText", "Text", { rows: 2 }), showIf: { key: "showCta", equals: true } },
  { ...f.group("ctaPrimary", "Main button (white)", linkFields()), showIf: { key: "showCta", equals: true } },
  { ...f.group("ctaSecondary", "Second button (text link)", linkFields()), showIf: { key: "showCta", equals: true } },
  f.image("logo", "Logo (optional)"),
  f.textarea("copyright", "Copyright line", { rows: 1 }),
  f.list(
    "columns",
    "Link columns",
    [
      f.text("title", "Column heading"),
      f.list("links", "Links", linkFields(), {
        itemLabelKey: "label",
        addLabel: "Add link",
        itemDefaults: { label: "New link", href: "/", newTab: false },
      }),
    ],
    { itemLabelKey: "title", addLabel: "Add column", max: 5, itemDefaults: { title: "New column", links: [] } }
  ),
  f.list(
    "socials",
    "Social media icons",
    [
      f.select("platform", "Platform", [
        { value: "instagram", label: "Instagram" },
        { value: "facebook", label: "Facebook" },
        { value: "linkedin", label: "LinkedIn" },
        { value: "youtube", label: "YouTube" },
        { value: "x", label: "X / Twitter" },
        { value: "whatsapp", label: "WhatsApp" },
        { value: "email", label: "Email" },
        { value: "website", label: "Website" },
      ]),
      f.url("href", "URL"),
    ],
    { itemLabelKey: "platform", addLabel: "Add social icon", itemDefaults: { platform: "instagram", href: "" } }
  ),
  f.bool("showPoweredBy", "Show “Powered by”"),
  { ...f.text("poweredByLabel", "“Powered by” text"), showIf: { key: "showPoweredBy", equals: true } },
  { ...f.image("poweredByLogo", "“Powered by” logo"), showIf: { key: "showPoweredBy", equals: true } },
  { ...f.url("poweredByHref", "“Powered by” link"), showIf: { key: "showPoweredBy", equals: true } },
];

const PH = "{course} is replaced with the course name.";
export const SCHOLARSHIP_FIELDS: Field[] = [
  f.text("welcomeTitle", "Welcome title"),
  f.textarea("welcomeText", "Welcome text", { rows: 3, help: PH }),
  f.text("applyButton", "Apply button"),
  f.text("skipButton", "Skip button"),
  f.text("pickerTitle", "Course picker — title"),
  f.textarea("pickerSubtitle", "Course picker — text", { rows: 2 }),
  f.text("pickerNote", "Course picker — important note", { help: "Shown in a highlighted box, e.g. One scholarship per user across all courses." }),
  f.text("pickerContinue", "Course picker — continue button"),
  f.text("applicationLabel", "Application — small label above each question"),
  f.text("submitButton", "Application — submit button"),
  f.text("awardBadge", "Award — badge text"),
  f.text("awardHeading", "Award — heading"),
  f.textarea("awardMessage", "Award — message", { rows: 3, help: PH + " Also used in the reply right after applying." }),
  f.text("awardButton", "Award — button"),
  f.textarea("paymentBanner", "Payment page — scholarship banner", { rows: 2, help: PH }),
  f.text("paymentDiscountLabel", "Payment page — discount line label"),
  f.text("paymentFeeLabel", "Payment page — registration fee label"),
  f.textarea("alreadyAppliedMessage", "Message — already applied", { rows: 2 }),
  f.textarea("alreadyUsedMessage", "Message — scholarship already used", { rows: 2 }),
];


// ─── Course pages (details page + pathway pages) ─────────────────────────────
const T = (key: string, label: string, help?: string) => f.text(key, label, help ? { help } : {});
const A = (key: string, label: string, rows = 2, help?: string) => f.textarea(key, label, { rows, ...(help ? { help } : {}) });
const LINES = "One item per line.";

export const COURSE_DETAIL_FIELDS: Field[] = [
  f.section("Top of the page", [
    T("backLink", "Back link"), T("inDemandBadge", "In-demand badge"), T("freeBadge", "Free badge"), T("enrolledBadge", "Enrolled badge"),
    T("applyButton", "Apply button"), T("freeButton", "Free course button"), T("enrollingLabel", "Button while enrolling"),
    T("completePaymentButton", "Complete payment button"), T("continueButton", "Continue learning button"),
    T("talkToExpertHero", "Talk to expert button (top)"), T("talkToExpertSide", "Talk to expert button (side card)"),
    f.url("talkToExpertHref", "Talk to expert link"),
  ]),
  f.section("Who this is for", [T("whoTitle", "Heading"), T("prereqTitle", "Prerequisites heading")], "The paragraphs themselves are set per pathway below."),
  f.section("What you will learn", [T("learnTitle", "Heading")], "The points come from each course's settings."),
  f.section("Tools", [T("toolsTitle", "Heading"), T("toolsSubtitle", "Sub-heading")]),
  f.section("What you'll build", [T("buildTitle", "Heading"), T("buildSubtitle", "Sub-heading"), T("capstoneBadge", "Capstone badge"), T("capstoneTitle", "Capstone title"), T("benefitsLabel", "Benefits label")]),
  f.section("Job roles", [
    T("jobRolesTitle", "Heading"), A("jobRolesSubtitle", "Sub-heading"), f.image("jobRolesImage", "Picture"),
    T("levelEntry", "Entry level label"), T("levelMid", "Mid level label"), T("levelAdvanced", "Advanced level label"), T("levelSpecialized", "Specialized label"),
  ]),
  f.section("Industries", [T("industriesTitle", "Heading"), A("industriesSubtitle", "Sub-heading")]),
  f.section("Instructors", [T("instructorTitle", "Heading (one instructor)"), T("instructorsTitle", "Heading (several)"), T("readBio", "Read full bio button"), T("showLess", "Show less button"), T("teamProfile", "Meet Our Team button")]),
  f.section("What comes next", [T("nextTitle", "Heading"), T("nextIntro", "Intro line"), A("nextSteps", "Options", 6, LINES), T("nextReady", "Line before the button"), T("nextContinue", "Line before the button (enrolled students)")]),
  f.section("Our commitment", [T("commitmentTitle", "Heading"), A("commitmentLead", "Highlighted line"), A("commitmentText1", "Paragraph 1", 3), A("commitmentText2", "Paragraph 2", 3)]),
  f.section("Program includes", [T("includesTitle", "Heading"), A("includes", "Items", 6, LINES)]),
  f.section("Program structure", [T("structureTitle", "Heading"), T("structureDuration", "Duration label"), T("structureLevel", "Level label"), T("structureFormat", "Format label"), T("structureSchedule", "Schedule label"), T("structureSupport", "Support label")], "The values (format, schedule, support) are set per pathway below; duration and level come from the course settings."),
  f.section("Earning potential", [T("salaryTitle", "Heading"), T("salaryEntry", "Entry label"), T("salaryMid", "Mid label"), T("salarySenior", "Senior label"), T("salaryNote", "Note")]),
  f.section("Price box", [T("investmentLabel", "Label above the price"), T("freePrice", "Free price text"), T("checkoutPricing", "No price set text"), T("freeNote", "Note (free course)"), T("paymentNote", "Note (paid course)")]),
  f.section("Learnexity validation", [T("validationTitle", "Heading"), T("validationLead", "Line"), T("validationBadge", "Highlighted words"), A("validationText", "Paragraph", 3)]),
  f.section("Scholarship pop-up", [T("scholarshipLabel", "Small label"), T("preparingPayment", "Button while preparing"), T("cancelLabel", "Cancel")], "The pop-up's heading, text and buttons are in Website CMS → Scholarship."),
];

const PATHWAY_FIELDS: Field[] = [
  T("title", "Name"), T("tagline", "Tagline"), A("audience", "Who it's for (listing pages)", 3), A("outcome", "Outcome", 3), T("outcomeNote", "Outcome note"),
  T("tag", "Tag on the course page"), A("who", "Who this is for (course page)", 3), A("prereqs", "Prerequisites", 2),
  T("format", "Program structure — format"), T("schedule", "Program structure — schedule"), T("support", "Program structure — support"),
];

const LISTING_FIELDS: Field[] = [
  T("heroTitle", "Heading"), A("heroSubtitle", "Text under the heading"), T("heroBadge", "Badge above the heading"),
  T("metaTitle", "Browser tab / Google title"), A("metaDescription", "Google description"),
];

export const COURSE_PAGE_FIELDS: Field[] = [
  f.group("detail", "Course details page (every course)", COURSE_DETAIL_FIELDS, "Any of these can also be changed for a single course in Admin → Courses → Edit → Page text."),
  f.group("pathways", "Pathways", [
    f.group("flex", "Foundation / Flex", PATHWAY_FIELDS),
    f.group("accelerator", "Accelerator", PATHWAY_FIELDS),
    f.group("deeptech", "DeepTech", PATHWAY_FIELDS),
    f.group("free", "Free courses", PATHWAY_FIELDS),
  ]),
  f.group("catalog", "Pathway cards & listings", [
    T("cardsLabel", "Small label"), T("cardsTitle", "Heading"), T("cardsSubtitle", "Sub-heading"), T("flagshipCard", "Flagship label (card)"),
    T("flagshipHeader", "Flagship label (listing)"), T("explore", "Explore button"), T("outcomeLabel", "Outcome label"),
    T("emptyText", "No courses yet"), T("emptyFree", "No free courses yet"), T("popularBadge", "Popular badge"),
  ]),
  f.group("listings", "Listing pages", [
    f.group("overview", "/courses (all pathways)", LISTING_FIELDS),
    f.group("flex", "/flex", LISTING_FIELDS),
    f.group("accelerator", "/intermediate", LISTING_FIELDS),
    f.group("deeptech", "/courses/courses", LISTING_FIELDS),
    f.group("free", "/free-courses", LISTING_FIELDS),
  ]),
];

export const GLOBAL_EDITORS = {
  navbar: { title: "Navbar", fields: NAVBAR_FIELDS, defaults: NAVBAR_DEFAULTS, subtitle: "Shown on every page of the website.", preview: true },
  footer: { title: "Footer", fields: FOOTER_FIELDS, defaults: FOOTER_DEFAULTS, subtitle: "Shown on every page of the website.", preview: true },
  scholarship: {
    title: "Scholarship",
    fields: SCHOLARSHIP_FIELDS,
    defaults: SCHOLARSHIP_DEFAULTS,
    subtitle: "All the scholarship wording students see — dashboard, course picker, application, award and payment page. The award email is under Emails.",
    preview: false,
  },
  course_page: {
    title: "Course pages",
    fields: COURSE_PAGE_FIELDS,
    defaults: COURSE_PAGE_DEFAULTS,
    subtitle: "Every fixed text on the course details page and the pathway pages. Course details (title, prices, what you'll learn…) stay in Admin → Courses.",
    preview: false,
    merge: mergeCoursePage,
  },
} as const;
