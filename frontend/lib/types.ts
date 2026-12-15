// lib/types.ts

export type LearningTrack = 'one_on_one' | 'group_mentorship' | 'self_paced' | 'intermediate';

// ===============================
// Auth Types
// ===============================

export interface CourseCreateInput {
  title: string;
  course_id: string;
  description: string;
  project?: string;
  duration?: string;
  level?: string;
  is_freemium: boolean;
  is_free: boolean;
  is_premium: boolean;
  hero_image?: string;
  secondary_image?: string;
  price_usd: number;
  price_ngn: number;
  offers_one_on_one: boolean;
  offers_group_mentorship: boolean;
  offers_self_paced: boolean;
  offers_intermediate?: boolean;
  one_on_one_price_usd?: number;
  group_mentorship_price_usd?: number;
  self_paced_price_usd?: number;
  intermediate_price_usd?: number;
  one_on_one_price_ngn?: number;
  group_mentorship_price_ngn?: number;
  self_paced_price_ngn?: number;
  intermediate_price_ngn?: number;
  onetime_discount_usd?: number;
  onetime_discount_ngn?: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  email_verified_at?: string;
  google_id?: string;
  role?: string;
  created_at: string;
  updated_at: string;
}

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  phone?: string;
  referral_code?: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  token?: string;
}

export interface ApiError {
  message?: string;
  errors?: Record<string, string[]>;
  error?: string;
}

// ===============================
// Course Types
// ===============================

export interface Tool {
  id: number;
  name: string;
  icon: string;
  icon_url: string | null;
  order: number;
}

export interface Learning {
  id: number;
  learning_point: string;
  order: number;
}

export interface Benefit {
  id: number;
  title: string;
  text: string;
  order: number;
}

export interface CareerPath {
  id: number;
  level: 'entry' | 'mid' | 'advanced' | 'specialized';
  position: string;
  order: number;
}

export interface Industry {
  id: number;
  title: string;
  text: string;
  order: number;
}

export interface Salary {
  id: number;
  entry_level: string;
  mid_level: string;
  senior_level: string;
}

export interface CourseInstructor {
  name: string;
  role: string;
  /** Storage path or URL of the photo. */
  photo: string | null;
  website: string | null;
  socials: { platform: string; url: string }[];
  bio?: string | null;
  /** Name on Meet Our Team when picked from there (details read live). */
  team_member?: string | null;
  /** True when the details came from the current Meet Our Team page. */
  synced?: boolean;
}

export type ComparePriceTrack = 'self_paced' | 'group_mentorship' | 'one_on_one' | 'intermediate';
/** Optional struck-through "was" prices, per track and currency. */
export type ComparePrices = Partial<Record<ComparePriceTrack, { usd: number | null; ngn: number | null }>>;

export interface Course {
  id: number;
  course_id: string;
  title: string;
  project: string | null;
  description: string;
  hero_image: string | null;
  secondary_image: string | null;
  duration: string | null;
  level: string | null;
  price: number;
  is_freemium: boolean;
  is_free: boolean;
  is_premium: boolean;
  // Learning tracks
  offers_one_on_one: boolean;
  offers_group_mentorship: boolean;
  offers_self_paced: boolean;
  offers_intermediate?: boolean;
  offers_real_world_exposure: boolean;
  one_on_one_price: number | null;
  group_mentorship_price: number | null;
  self_paced_price: number | null;
  available_tracks: LearningTrack[];
  track_pricing: {
    one_on_one: number;
    group_mentorship: number;
    self_paced: number;
    intermediate?: number;
  };
    // USD Pricing
  price_usd?: number;
  one_on_one_price_usd?: number;
  group_mentorship_price_usd?: number;
  self_paced_price_usd?: number;
  intermediate_price_usd?: number;
  onetime_discount_usd?: number;
    // NGN Pricing
  price_ngn?: number;
  one_on_one_price_ngn?: number;
  group_mentorship_price_ngn?: number;
  self_paced_price_ngn?: number;
  intermediate_price_ngn?: number;
  onetime_discount_ngn?: number;

  created_at: string;
  updated_at: string;
  tools?: Tool[];
  learnings?: Learning[];
  benefits?: Benefit[];
  career_paths?: CareerPath[];
  industries?: Industry[];
  salary?: Salary;
  course_instructors?: CourseInstructor[] | null;
  compare_prices?: ComparePrices | null;
  /** Section order + show/hide on the details page (see components/courses/courseLayout). */
  page_layout?: import('@/components/courses/courseLayout').CourseLayout | null;
  /** This course's own details-page wording (Admin → Edit → Page text). */
  page_copy?: Record<string, string> | null;
}

// ===============================
// Enrollment Types
// ===============================

export interface CourseEnrollment {
  id: number;
  user_id: number;
  course_id: number;
  course_slug: string
  course_name: string;
  course_price?: number;
  learning_track: 'one_on_one' | 'group_mentorship' | 'self_paced' | 'intermediate';
  deep_tech_screening_passed?: boolean | null;

  // Payment fields
  payment_type: 'onetime' | 'installment';
  currency: 'USD' | 'NGN';
  total_amount: number;
  amount_paid: number;
  total_installments: number;
  installments_paid: number;
  installment_amount: number;
  payment_status: 'pending' | 'completed' | 'failed';
  is_registration_fee?: boolean;
  registration_fee_split_allowed?: boolean;
  scholarship_id?: number | null;

  // Access fields
  has_access: boolean;
  access_blocked_reason?: string | null;
  next_payment_due?: string | null;
  
  // Timestamps
  transaction_id?: string;
  enrollment_date: string;
  payment_date?: string | null;
  last_installment_paid_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrollmentStatusResponse {
  isEnrolled: boolean;
  enrollment: CourseEnrollment | null;
}

export interface EnrollmentResponse {
  message: string;
  enrollment_id: number;
  course_id: string;
  total_amount?: number;
  installment_amount?: number;
  total_installments?: number;
  currency?: 'USD' | 'NGN';
  payment_type?: 'onetime' | 'installment';
  is_registration_fee?: boolean;
  registration_fee_split_allowed?: boolean;
}

export interface UserEnrollmentsResponse {
  enrollments: CourseEnrollment[];
}

// ===============================
// Course Materials Types
// ===============================

export interface CourseMaterial {
  id: number;
  sprint_name: string;
  sprint_number: number;
  progress_percentage: number;
  completed_items: number;
  total_items: number;
  items: MaterialItem[];
}

export interface MaterialItem {
  id: number;
  title: string;
  type: 'pdf' | 'video' | 'document' | 'link';
  file_size: string | null;
  download_url: string | null;
  is_completed: boolean;
}

export interface CourseStatistics {
  overall_progress: number;
  time_spent: string;
  sprints_ahead: number;
  completed_sprints: number;
  total_sprints: number;
}

export interface ExternalResource {
  id: number;
  category: 'video_tutorials' | 'industry_articles' | 'recommended_reading';
  title: string;
  description: string | null;
  url: string;
  source: string;
  duration: string | null;
  order: number;
}

export interface AchievementBadge {
  id: number;
  name: string;
  description: string;
  badge_color: string;
  unlock_type: 'sprint_completion' | 'course_completion' | 'milestone';
  unlock_value: number;
  is_unlocked: boolean;
  unlocked_at: string | null;
}

export interface Certificate {
  id: number;
  certificate_uid: string;
  reference_number?: string | null;
  user_id: number;
  course_id: string;
  course_title: string;
  recipient_name: string;
  issue_type: 'auto' | 'manual';
  issued_at: string;
  revoked_at: string | null;
  pdf_path?: string | null;
  is_revoked?: boolean;
  download_url?: string;
}

export interface LeaderboardParticipant {
  rank: number;
  user_id: number;
  user_name: string;
  sprint1_score: number;
  sprint2_score: number;
  sprint3_score: number;
  sprint4_score: number;
  overall_score: number;
  is_current_user: boolean;
}

export interface Leaderboard {
  cohort_name: string;
  participants: LeaderboardParticipant[];
}

export interface CourseResourcesResponse {
  materials: CourseMaterial[];
  statistics: CourseStatistics;
  external_resources: {
    video_tutorials: ExternalResource[];
    industry_articles: ExternalResource[];
    recommended_reading: ExternalResource[];
  };
  badges: AchievementBadge[];
  leaderboard: Leaderboard | null;
  course_average: number;
}

// ===============================
// Referral Types
// ===============================

export interface ReferralCode {
  id: number;
  user_id: number;
  referral_code: string;
  referral_link: string;
  total_referrals: number;
  successful_referrals: number;
  pending_referrals: number;
  total_rewards: number;
  current_streak_months: number;
  created_at: string;
  updated_at: string;
}

export interface ReferralHistory {
  id: number;
  referrer_id: number;
  referred_user_id: number;
  referred_user_name: string;
  status: 'pending' | 'completed' | 'failed';
  reward_amount: number;
  referred_at: string;
  completed_at: string | null;
}

export interface ReferralStats {
  total_referrals: number;
  successful_referrals: number;
  pending_referrals: number;
  total_rewards: number;
  current_streak_months: number;
}

export interface ReferralResponse {
  referral_code: ReferralCode;
  statistics: ReferralStats;
  history: ReferralHistory[];
}

export interface PayoutBalance {
  available_balance: number;
  bank_name: string | null;
  account_number: string | null;
  account_name: string | null;
}

export interface PayoutRequestItem {
  id: number;
  payee_type: 'user' | 'public_referrer';
  payee_id: number;
  amount: number;
  bank_name: string;
  account_number: string;
  account_name: string;
  status: 'pending' | 'approved' | 'declined';
  admin_note: string | null;
  processed_at: string | null;
  created_at: string;
}

export interface CreateReferralResponse {
  message: string;
  referral_code: string;
  referral_link: string;
}

// ===============================
// Admin Types
// ===============================

export interface AdminStats {
  total_students: StatCard;
  active_courses: StatCard;
  pending_consultations: StatCard;
  completion_rate: StatCard;
  paid_users: StatCard;
  unpaid_users: StatCard;
}

export interface StatCard {
  value: string;
  trend: 'up' | 'down';
  percentage: string;
  label: string;
}

export interface DashboardData {
  stats: AdminStats;
  enrollment_chart: Array<{ month: string; enrollments: number }>;
  distribution_chart: Array<{ name: string; value: number; color: string }>;
  performance_chart: Array<{ course: string; students: number }>;
  recent_activity: ActivityItem[];
  top_courses: TopCourse[];
  new_enrollments: NewEnrollmentsWidget;
  upcoming_consultations: ConsultationsWidget;
  recent_milestones: MilestoneItem[];
}

export interface ActivityItem {
  type: string;
  title: string;
  time: string;
  icon: string;
  color: string;
  bg: string;
}

export interface TopCourse {
  id: number;
  course_id: string;
  title: string;
  students: number;
  revenue: string;
  completion_rate: string;
}

export interface NewEnrollmentsWidget {
  today: number;
  this_week: number;
  recent: Array<{
    student_name: string;
    course_name: string;
    time: string;
  }>;
}

export interface ConsultationsWidget {
  total: number;
  upcoming: Array<{
    student_name: string;
    course: string;
    time: string;
  }>;
}

export interface MilestoneItem {
  title: string;
  description: string;
  date: string;
  icon: string;
  color: string;
  bg: string;
}

export interface StudentListItem {
  id: number;
  name: string;
  email: string;
  courses_count: number;
  courses?: Array<{ course_name: string; payment_status: string }>;
  activity_status: 'active' | 'inactive';
  has_paid: boolean;
  created_at: string;
}

export interface StudentDetail {
  student: {
    id: number;
    name: string;
    email: string;
    phone: string;
    location: string;
    initials: string;
    registration_date: string;
    payment_status: string;
    activity_status: string;
    courses_enrolled_count: number;
  };
  courses: Array<{
    id: number;
    course_id: string;
    course_name: string;
    status: string;
    enrolled_date: string;
    completed_date?: string;
    overall_progress: number;
    sprints: { completed: number; total: number };
    topics: { completed: number; total: number };
    sprint_progress: number;
    topic_progress: number;
    enrollment_id: number;
    has_access: boolean;
    payment_status: string;
    access_blocked_reason: string | null;
    access_manually_granted: boolean;
  }>;
  performance: {
    last_active: string;
    attendance_rate: number;
    average_progress: number;
  };
  activities: Array<{
    title: string;
    description: string;
    date: string;
    type: string;
    icon: string;
    color: string;
  }>;
}

export interface AdminCourseListItem {
  id: number;
  course_id: string;
  title: string;
  is_active: boolean;
  stats: {
    total_enrollments: number;
    active_students: number;
    completion_rate: number;
    sprint_count: number;
    week_count: number;
    is_active: boolean;
  };
}

// ===============================
// Admin Course Detail Types
// ===============================
// ===============================
// Admin Course Detail Types
// ===============================

export interface AdminCourseSprint {
  id: number;
  number: number;
  week: number;
  title: string;
  topics: AdminCourseTopic[];
}

export interface AdminCourseTopic {
  id: number;
  title: string;
  type: string;
  order: number;
  text_content?: string | null; 
  file_url?: string;
  /** Sprint task requirements (null/disabled = normal material). */
  task_config?: import('@/components/tasks/types').TaskConfig | null;
}

export interface AdminCourseMaterial {
  id: number;
  sprint_id?: number;
  order?: number;
  name: string;
  type: string;
  sprint: string;
  size: string;
  access: string;
  upload_date: string;
}

export interface AdminCourseExternalResource {
  id: number;
  category?: 'video_tutorials' | 'industry_articles' | 'recommended_reading';
  order?: number;
  source?: string | null;
  title: string;
  type: string;
  platform: string | null;
  url: string;
  date: string;
}

export interface AdminCourseStudent {
  id: number;
  name: string;
  email: string;
  payment: string;
  activity: string;
  progress: number;
  date: string;
}

export interface AdminCourseStatistics {
  total_enrollments: number;
  active_students: number;
  avg_progress: number;
  payment_rate: number;
}

export interface AdminCourseChartData {
  sprint_completion: Array<{ sprint: string; completion: number }>;
  progress_distribution: Array<{ name: string; value: number; color: string }>;
}

export interface AdminCourseDetail {
  course: {
    id: number;
    course_id: string;
    name: string;
    instructor: string;
    sprints_count: number;
    weeks_count: number;
  };
  sprints: AdminCourseSprint[];
  materials: AdminCourseMaterial[];
  external_resources: AdminCourseExternalResource[];
  statistics: AdminCourseStatistics;
  students: AdminCourseStudent[];
  chart_data: AdminCourseChartData;
}

export interface KidsCourse {
  id: number;
  name: string;
  slug: string;
  one_on_one_price_usd: number;
  group_price_usd: number;
  one_on_one_price_ngn: number;
  group_price_ngn: number;
  bundle_one_on_one_usd: number;
  bundle_group_usd: number;
  bundle_one_on_one_ngn: number;
  bundle_group_ngn: number;
  is_active: boolean;
}

export interface KidsEnrollment {
  id: number;
  kids_course_id: number;
  parent_name: string;
  parent_email: string;
  student_name: string;
  student_age: number;
  payment_status: string;
  enrollment_type: string;
  session_type: string;
  total_price: number;
  amount_paid: number;
}

export interface ReferralAdminStats {
  total_referrals: number;
  successful_referrals: number;
  pending_referrals: number;
  total_earnings: number;
}

export interface ReferralHistoryItem {
  id: number;
  referrer_type: string;
  status: string;
  created_at: string;
}

export interface PublicReferrer {
  id: number;
  email: string;
  referral_code: string;
  total_referrals: number;
  total_earnings: number;
}

export interface ScholarshipStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  used: number;
}

export interface ScholarshipApplication {
  id: number;
  user_id: number;
  course_id: string;
  course_name: string;
  status: "pending" | "approved" | "rejected";
  score: number;
  location_bonus: number;
  total_score: number;
  discount_percentage: number;
  answers: any;
  is_used: boolean;
  used_at?: string;
  review_notes?: string;
  applicant_country?: string;
  created_at: string;
  approved_at?: string | null;
  /** Cosmetic 30-day countdown — display only, doesn't affect redeemability. */
  days_remaining?: number | null;
  countdown_ends_at?: string | null;
}

// ── Certificate/Badge Generator (reusable admin template system) ───────────

export interface CertificateBadgeField {
  key: string;
  label: string;
  text: string;
  /** 'admin' means fixed text (the `text` field). Anything else is an
   * auto-fill variable name resolved server-side at render time — e.g.
   * 'visitor_name' (generator/attending-flyer), or 'recipient_name' /
   * 'course_title' / 'reference_number' / 'signer_name' / 'badge_name'
   * (course-completion certificate/badge templates). */
  source: string;
  x_pct: number;
  y_pct: number;
  font: string;
  font_size: number;
  color: string;
  align: 'left' | 'center' | 'right';
  max_width_pct: number;
  line_height: number;
}

export interface CertificateBadgeGenerator {
  id: number;
  title: string;
  slug: string;
  is_active: boolean;
  badge_template_path: string | null;
  certificate_template_path: string | null;
  certificate_signature_path: string | null;
  badge_template_url: string | null;
  certificate_template_url: string | null;
  certificate_signature_url: string | null;
  badge_fields: CertificateBadgeField[];
  certificate_fields: CertificateBadgeField[];
  created_at: string;
  updated_at: string;
}

// ── "I Will Be Attending" flyer (standalone one-off feature) ───────────────

export interface AttendingFlyerSetting {
  id: number;
  slug: string;
  is_active: boolean;
  page_heading: string;
  background_template_path: string | null;
  foreground_template_path: string | null;
  background_template_url: string | null;
  foreground_template_url: string | null;
  photo_x_pct: number;
  photo_y_pct: number;
  photo_width_pct: number;
  photo_height_pct: number;
  fields: CertificateBadgeField[];
  created_at: string;
  updated_at: string;
}

// ── Course-completion certificate/badge templates + signer (global singletons) ──

export interface CertificateSignerSetting {
  id: number;
  signer_name: string;
  signer_title: string | null;
  signature_path: string | null;
  signature_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface CourseCertificateTemplate {
  id: number;
  template_image_path: string | null;
  template_image_url: string | null;
  signature_x_pct: number;
  signature_y_pct: number;
  signature_width_pct: number;
  fields: CertificateBadgeField[];
  created_at: string;
  updated_at: string;
}

export interface CourseBadgeTemplate {
  id: number;
  template_image_path: string | null;
  template_image_url: string | null;
  fields: CertificateBadgeField[];
  created_at: string;
  updated_at: string;
}

export interface LearnerBadgeSummary {
  id: number;
  user_badge_id: number;
  name: string;
  description: string;
  badge_icon: string | null;
  badge_color: string;
  course_id: string;
  unlocked_at: string;
  reference_number: string | null;
  download_url: string | null;
}

// END OF FILE - NOTHING BELOW THIS