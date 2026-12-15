// lib/api.ts
import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';
import type { StudentTask, TaskConfig, TaskListParams, TaskSubmissionList, GradePayload, GraderSubmission } from '@/components/tasks/types';
import { adminApi } from './adminApi';

if (!process.env.NEXT_PUBLIC_API_URL && process.env.NODE_ENV === 'production') {
  throw new Error('NEXT_PUBLIC_API_URL environment variable is not set');
}

import type {
  CourseInstructor,
  ComparePrices,
  User,
  RegisterData,
  LoginData,
  AuthResponse,
  ApiError,
  Course,
  CourseEnrollment,
  EnrollmentStatusResponse,
  EnrollmentResponse,
  UserEnrollmentsResponse,
  LearningTrack,
  CourseMaterial,
  MaterialItem,
  CourseStatistics,
  ExternalResource,
  AchievementBadge,
  Certificate,
  LeaderboardParticipant,
  Leaderboard,
  CourseResourcesResponse,
  ReferralCode,
  ReferralHistory,
  ReferralStats,
  ReferralResponse,
  CreateReferralResponse,
  PayoutBalance,
  PayoutRequestItem,
  AdminStats,
  StatCard,
  DashboardData,
  ActivityItem,
  TopCourse,
  NewEnrollmentsWidget,
  ConsultationsWidget,
  MilestoneItem,
  StudentListItem,
  StudentDetail,
  AdminCourseListItem,
  AdminCourseDetail,
  AdminCourseTopic,
  AdminCourseMaterial,
  AdminCourseExternalResource,
  AdminCourseStudent,
  AdminCourseSprint,
  KidsCourse,
  KidsEnrollment,
  ReferralAdminStats,
  ReferralHistoryItem,
  PublicReferrer,
  ScholarshipApplication,
  ScholarshipStats,
  CertificateBadgeGenerator,
  AttendingFlyerSetting,
  CertificateSignerSetting,
  CourseCertificateTemplate,
  CourseBadgeTemplate,
  LearnerBadgeSummary,
} from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
export { API_URL };

export type { LearningTrack };

// ── New: onboarding modal state (see OnboardingController on the backend) ──
export interface OnboardingScholarship {
  id: number;
  status: 'approved' | 'rejected';
  discount_percentage: number;
  is_used: boolean;
  course_id: string;
  course_name?: string;
  review_notes?: string;
}

export interface OnboardingStatus {
  show_modal: boolean;
  intended_course: { course_id: string; title: string; is_deep_tech?: boolean } | null;
  screening_status: 'not_started' | 'approved' | 'rejected';
  scholarship: OnboardingScholarship | null;
  pending_enrollment_id: number | null;
}

const apiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
  withCredentials: false,
});

apiClient.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.code === 'ERR_NETWORK') {
      return Promise.reject({
        ...error,
        friendlyMessage: 'Server is unresponsive. Please try again later.',
      });
    }
    if (error.code === 'ECONNABORTED') {
      return Promise.reject({
        ...error,
        friendlyMessage: 'Request timed out. Please check your connection and try again.',
      });
    }
    if (error.response?.status === 401) {
      if (typeof window !== 'undefined') {
        const currentPath = window.location.pathname;
        const isAuthPage = currentPath.includes('/auth/');
        localStorage.removeItem('token');
        if (!isAuthPage) {
          window.location.href = '/user/auth/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

// ===============================
// API Methods
// ===============================

export const api = {

  // ── AUTH ────────────────────────────────────────────────────────────────────
  auth: {
    // ── Registration (email verification link, valid 24h) ─────────────────
    sendRegistrationLink: async (data: {
      email: string; referral_code?: string;
    }): Promise<{ message: string; resumed?: boolean; retry_after?: number }> => {
      const response = await apiClient.post('/api/register/send-link', data);
      return response.data;
    },

    verifyRegistrationLink: async (data: {
      email: string; token: string;
    }): Promise<{ message: string; email: string; registration_token: string }> => {
      const response = await apiClient.post('/api/register/verify-link', data);
      return response.data;
    },

    completeRegistration: async (data: {
      email: string;
      registration_token: string;
      password: string;
      password_confirmation: string;
      terms_accepted: boolean;
    }): Promise<AuthResponse> => {
      const response = await apiClient.post<AuthResponse>('/api/register/complete', data);
      if (response.data?.token) localStorage.setItem('token', response.data.token);
      return response.data;
    },

    login: async (data: LoginData): Promise<AuthResponse> => {
      const response = await apiClient.post<AuthResponse>('/api/login', data);
      if (response.data?.token) localStorage.setItem('token', response.data.token);
      return response.data;
    },

    logout: async (): Promise<{ message: string }> => {
      try {
        const response = await apiClient.post('/api/logout');
        localStorage.removeItem('token');
        return response.data;
      } catch (error) {
        localStorage.removeItem('token');
        throw error;
      }
    },

    me: async (): Promise<User> => {
      const response = await apiClient.get<User>('/api/me');
      return response.data;
    },

    sendResetLink: async (email: string): Promise<{ status: string }> => {
      const response = await apiClient.post('/api/password/email', { email });
      return response.data;
    },

    resetPassword: async (data: {
      email: string;
      token: string;
      password: string;
      password_confirmation: string;
    }): Promise<{ message: string }> => {
      const response = await apiClient.post('/api/password/reset', data);
      return response.data;
    },

    googleRedirect: () => {
      const referralCode = sessionStorage.getItem('pending_referral_code');
      let redirectUrl = `${API_URL}/api/auth/google/redirect`;
      if (referralCode) redirectUrl += `?ref=${encodeURIComponent(referralCode)}`;
      window.location.href = redirectUrl;
    },

    resendVerification: async (email: string): Promise<{ message: string }> => {
      const response = await apiClient.post('/api/email/resend-verification', { email });
      return response.data;
    },

    /** Older unverified accounts: email a 6-digit code from the login page. */
    sendLoginVerificationCode: async (email: string): Promise<{ message: string }> => {
      const response = await apiClient.post('/api/email/login-verification/send', { email });
      return response.data;
    },

    /** Verify that code (plus the password) — verifies the email and logs in. */
    verifyLoginCode: async (data: { email: string; password: string; otp: string }): Promise<AuthResponse> => {
      const response = await apiClient.post<AuthResponse>('/api/email/login-verification/verify', data);
      if (response.data?.token) localStorage.setItem('token', response.data.token);
      return response.data;
    },
  },

  // ── ONBOARDING (post-signup screening modal) ──────────────────────────────────
  onboarding: {
    getStatus: async (): Promise<OnboardingStatus> => {
      const response = await apiClient.get<OnboardingStatus>('/api/onboarding/status');
      return response.data;
    },

    setIntendedCourse: async (courseId: string): Promise<{ message: string; intended_course_id: string }> => {
      const response = await apiClient.put('/api/user/intended-course', { course_id: courseId });
      return response.data;
    },

    clearIntendedCourse: async (): Promise<{ message: string }> => {
      const response = await apiClient.delete('/api/user/intended-course');
      return response.data;
    },
  },

  // ── ACHIEVEMENTS (the learner's own badges & certificates) ────────────────────
  achievements: {
    myBadges: async (): Promise<LearnerBadgeSummary[]> => {
      const response = await apiClient.get<{ badges: LearnerBadgeSummary[] }>('/api/badges');
      return response.data.badges;
    },

    myCertificates: async (): Promise<Certificate[]> => {
      const response = await apiClient.get<{ certificates: Certificate[] }>('/api/certificates');
      return response.data.certificates;
    },

    /** Fetches the learner's own rendered badge PDF (auth required) and
     * returns a blob object URL ready for an <a href download> or iframe. */
    downloadBadge: async (userBadgeId: number): Promise<string> => {
      const response = await apiClient.get(`/api/badges/${userBadgeId}/download`, { responseType: 'blob' });
      return URL.createObjectURL(response.data as Blob);
    },
  },

  // ── REGISTRATION FEE (public read) ────────────────────────────────────────────
  registrationFee: {
    getPublic: async (): Promise<{ currency: string; amount: number }> => {
      const response = await apiClient.get('/api/registration-fee');
      return response.data;
    },
  },

  // ── SCHOLARSHIP COUNTDOWN (public read) ─────────────────────────────────────
  scholarshipCountdown: {
    getPublic: async (): Promise<{ deadline: string | null }> => {
      const response = await apiClient.get('/api/scholarship-countdown');
      return response.data;
    },
  },

  // ── CERTIFICATE/BADGE GENERATOR (public, self-serve) ────────────────────────
  certificateBadgeGenerator: {
    getMeta: async (slug: string): Promise<{
      generator: { title: string; slug: string; has_badge: boolean; has_certificate: boolean; needs_name: boolean };
    }> => {
      const response = await apiClient.get(`/api/generator/${slug}`);
      return response.data;
    },
    badgeImageUrl: (slug: string, name: string): string =>
      `${API_URL}/api/generator/${slug}/badge?name=${encodeURIComponent(name)}`,
    certificateImageUrl: (slug: string, name: string): string =>
      `${API_URL}/api/generator/${slug}/certificate?name=${encodeURIComponent(name)}`,
  },

  // ── "I WILL BE ATTENDING" FLYER (public, self-serve, one-off) ──────────────
  attendingFlyer: {
    getMeta: async (slug: string): Promise<{
      setting: { slug: string; page_heading: string; ready: boolean };
    }> => {
      const response = await apiClient.get(`/api/attending-flyer/${slug}`);
      return response.data;
    },
    /** Visitor uploads a photo + types their name — returns a blob object
     * URL ready for an <img src> (this can't be a plain GET URL like the
     * badge/certificate ones since it needs to send a file). */
    generate: async (slug: string, photo: File, name: string): Promise<string> => {
      const formData = new FormData();
      formData.append('photo', photo);
      formData.append('name', name);
      const response = await apiClient.post(`/api/attending-flyer/${slug}/generate`, formData, {
        responseType: 'blob',
      });
      return URL.createObjectURL(response.data as Blob);
    },
  },

  // ── COURSES ─────────────────────────────────────────────────────────────────
  courses: {
    getAll: async (): Promise<Course[]> => {
      const response = await apiClient.get<Course[]>('/api/courses');
      return response.data;
    },

    getById: async (id: number | string): Promise<Course> => {
      const response = await apiClient.get<Course>(`/api/courses/${id}`);
      return response.data;
    },
  },

  // ── ENROLLMENT ──────────────────────────────────────────────────────────────
  enrollment: {
    checkStatus: async (courseId: string): Promise<EnrollmentStatusResponse> => {
      const response = await apiClient.get<EnrollmentStatusResponse>(
        `/api/courses/${courseId}/enrollment-status`
      );
      return response.data;
    },

    enroll: async (
      courseId: string,
      learningTrack?: LearningTrack,
      paymentType?: 'onetime' | 'installment',
      screening?: Record<string, boolean>
    ): Promise<EnrollmentResponse> => {
      const payload = {
        learning_track: learningTrack || 'self_paced',
        payment_type: paymentType || 'onetime',
        ...(screening ? { screening } : {}),
      };
      const response = await apiClient.post<EnrollmentResponse>(
        `/api/courses/${courseId}/enroll`,
        payload
      );
      return response.data;
    },

    submitDeepTechScreening: async (
      enrollmentId: string | number,
      screening: { has_laptop: boolean; has_programming_knowledge: boolean; reliable_internet: boolean }
    ): Promise<{ message: string; deep_tech_screening_passed: boolean }> => {
      const response = await apiClient.post(
        `/api/courses/enrollments/${enrollmentId}/deep-tech-screening`,
        screening
      );
      return response.data;
    },

    getUserEnrollments: async (): Promise<UserEnrollmentsResponse> => {
      const response = await apiClient.get<UserEnrollmentsResponse>('/api/courses/enrollments');
      return response.data;
    },

    updatePayment: async (
      enrollmentId: number,
      paymentStatus: 'pending' | 'completed' | 'failed',
      transactionId?: string,
      learningTrack?: LearningTrack
    ): Promise<{ message: string; enrollment: CourseEnrollment }> => {
      const response = await apiClient.patch(
        `/api/courses/enrollments/${enrollmentId}/payment`,
        {
          payment_status: paymentStatus,
          transaction_id: transactionId,
          learning_track: learningTrack,
        }
      );
      return response.data;
    },
  },

  // inside the api object, after enrollment:
  trackUpgrade: {
      getOptions: async (courseId: string) => {
          const response = await apiClient.get(`/api/courses/${courseId}/upgrade/options`);
          return response.data;
      },
      initiate: async (courseId: string, data: {
          target_track: string;
          payment_type: 'onetime' | 'installment';
          hours?: number;
      }) => {
          const response = await apiClient.post(`/api/courses/${courseId}/upgrade/initiate`, data);
          return response.data;
      },
      finalise: async (
        enrollmentId: number,
        transactionId: string,
        extra: {
          target_track: string;
          upgrade_type: string;
          amount_paid: number;
          currency: string;
          hours?: number;
        }
      ) => {
        const response = await apiClient.post(
          `/api/enrollments/${enrollmentId}/finalise-upgrade`,
          { transaction_id: transactionId, ...extra }
        );
        return response.data;
      },
  },

  profile: {
    get: async () => {
        const r = await apiClient.get('/api/profile');
        return r.data;
    },
    update: async (data: {
        name?: string; phone?: string; bio?: string; location?: string;
        linkedin_url?: string; twitter_url?: string;
        github_url?: string; website_url?: string;
    }) => {
        const r = await apiClient.put('/api/profile', data);
        return r.data;
    },
    uploadAvatar: async (file: File) => {
        const form = new FormData();
        form.append('avatar', file);
        const r = await apiClient.post('/api/profile/avatar', form, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
        return r.data;
    },
    deleteAvatar: async () => {
        const r = await apiClient.delete('/api/profile/avatar');
        return r.data;
    },
    getActivity: async () => {
        const r = await apiClient.get('/api/profile/activity');
        return r.data;
    },
},

consultations: {
  getPricing: async (): Promise<{ currency: string; amount: number; country_code: string | null }> => {
    const response = await apiClient.get('/api/consultations/pricing');
    return response.data;
  },

  getBookedSlots: async (date: string): Promise<{ booked_slots: string[]; is_free_day?: boolean }> => {
    const response = await apiClient.get(`/api/consultations/booked-slots?date=${date}`);
    return response.data;
  },

  getFreeDays: async (): Promise<{ free_days: string[] }> => {
    const response = await apiClient.get('/api/consultations/free-days');
    return response.data;
  },

  getSchedule: async (source?: 'learnexity' | 'advisory'): Promise<{
    recurring: { days: string; hours: string }[];
    one_off: { date: string; label: string; hours: string }[];
    active_weekdays: number[];
    text: string;
  }> => {
    const response = await apiClient.get('/api/consultations/schedule', { params: source ? { source } : {} });
    return response.data;
  },

  getAvailableSlots: async (date: string, source?: 'learnexity' | 'advisory'): Promise<{ available: boolean; slots: string[]; is_free_day: boolean }> => {
    const response = await apiClient.get('/api/consultations/available-slots', { params: { date, ...(source ? { source } : {}) } });
    return response.data;
  },

  initiate: async (data: {
    full_name: string;
    email: string;
    phone?: string;
    consultation_type: string;
    course?: string;
    message?: string;
    preferred_date: string;
    preferred_time: string;
  }): Promise<{
    checkout_url?: string;
    consultation_id: number;
    currency?: string;
    amount?: number;
    is_free?: boolean;
    message?: string;
  }> => {
    const response = await apiClient.post('/api/consultations/initiate', data);
    return response.data;
  },

  verifyPayment: async (params: { provider: 'stripe' | 'paystack'; session_id?: string; reference?: string }) => {
    const response = await apiClient.get('/api/consultations/verify', { params });
    return response.data;
  },
},

settings: {
    get: async () => {
        const r = await apiClient.get('/api/settings');
        return r.data;
    },
    updateNotifications: async (data: {
        email_notifications?: boolean;
        marketing_emails?: boolean;
        sms_notifications?: boolean;
    }) => {
        const r = await apiClient.put('/api/settings/notifications', data);
        return r.data;
    },
    updatePrivacy: async (profilePublic: boolean) => {
        const r = await apiClient.put('/api/settings/privacy', { profile_public: profilePublic });
        return r.data;
    },
    changePassword: async (data: {
        current_password?: string;
        new_password: string;
        new_password_confirmation: string;
    }) => {
        const r = await apiClient.put('/api/settings/password', data);
        return r.data;
    },
    deleteAccount: async (data: { password?: string; confirmation: string }) => {
        const r = await apiClient.delete('/api/settings/account', { data });
        return r.data;
    },
},

  // ── COURSE RESOURCES ────────────────────────────────────────────────────────
  courseResources: {
    getAll: async (courseId: string): Promise<CourseResourcesResponse> => {
      const response = await apiClient.get<CourseResourcesResponse>(
        `/api/courses/${courseId}/resources`
      );
      return response.data;
    },

    markItemCompleted: async (itemId: number): Promise<{ message: string }> => {
      const response = await apiClient.post(`/api/materials/${itemId}/complete`);
      return response.data;
    },

    markItemIncomplete: async (itemId: number): Promise<{ message: string }> => {
      const response = await apiClient.post(`/api/materials/${itemId}/incomplete`);
      return response.data;
    },

    // ── Sprint tasks ──
    getTask: async (itemId: number): Promise<{ task: StudentTask | null }> => {
      const response = await apiClient.get(`/api/materials/${itemId}/task`);
      return response.data;
    },

    submitTask: async (
      itemId: number,
      data: { text?: string; link?: string; file?: File | null },
      onProgress?: (pct: number) => void
    ): Promise<{ message: string; task: StudentTask }> => {
      const form = new FormData();
      if (data.text) form.append('text', data.text);
      if (data.link) form.append('link', data.link);
      if (data.file) form.append('file', data.file);
      const response = await apiClient.post(`/api/materials/${itemId}/task`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      });
      return response.data;
    },

    downloadTaskFile: async (submissionId: number): Promise<Blob> => {
      const response = await apiClient.get(`/api/materials/task-submissions/${submissionId}/file`, { responseType: 'blob', timeout: 120000 });
      return response.data;
    },

    getPreviewUrl: async (itemId: number) => {
        const response = await apiClient.get(`/api/materials/${itemId}/preview-url`);
        return response.data;
    },

    previewMaterial: async (itemId: number): Promise<Blob> => {
        const response = await apiClient.get(`/api/materials/${itemId}/preview`, {
            responseType: 'blob',
        });
        return response.data;
    },

    downloadMaterial: async (itemId: number) => {
      const response = await fetch(`${API_URL}/api/materials/${itemId}/download`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      if (!response.ok) throw new Error(`Download failed (${response.status})`);
      return await response.blob();
    },

    updateTimeSpent: async (
      courseId: string,
      minutes: number
    ): Promise<{ message: string; total_time: string }> => {
      const response = await apiClient.post(
        `/api/courses/${courseId}/resources/time-spent`,
        { minutes }
      );
      return response.data;
    },
  },

  // ── REFERRALS ───────────────────────────────────────────────────────────────
  referrals: {
    checkReferralStatus: async (): Promise<{ has_referral: boolean }> => {
      const response = await apiClient.get('/api/referrals/status');
      return response.data;
    },

    createReferralCode: async (): Promise<CreateReferralResponse> => {
      const response = await apiClient.post<CreateReferralResponse>('/api/referrals/apply');
      return response.data;
    },

    getReferralData: async (): Promise<ReferralResponse> => {
      const response = await apiClient.get<ReferralResponse>('/api/referrals');
      return response.data;
    },

    validateReferralCode: async (code: string): Promise<{ valid: boolean; message: string }> => {
      const response = await apiClient.post('/api/referrals/validate', { code });
      return response.data;
    },
  },

  // ── REFER & EARN PAYOUTS ──────────────────────────────────────────────────────
  payouts: {
    getBalance: async (): Promise<PayoutBalance> => {
      const response = await apiClient.get<PayoutBalance>('/api/payouts/balance');
      return response.data;
    },

    getHistory: async (): Promise<{ history: PayoutRequestItem[] }> => {
      const response = await apiClient.get('/api/payouts/history');
      return response.data;
    },

    requestPayout: async (payload: {
      bank_name: string;
      account_number: string;
      account_name: string;
    }): Promise<{ message: string; payout: PayoutRequestItem }> => {
      const response = await apiClient.post('/api/payouts', payload);
      return response.data;
    },
  },

  // ── ADMIN RESOURCES ─────────────────────────────────────────────────────────
  adminResources: {
    createMaterial: async (
      courseId: string,
      data: { sprint_name: string; sprint_number: number; order?: number }
    ) => {
      const response = await apiClient.post(
        `/api/admin/courses/${courseId}/resources/materials`,
        data
      );
      return response.data;
    },

    updateMaterial: async (
      courseId: string,
      materialId: number,
      data: Partial<{ sprint_name: string; sprint_number: number; order: number }>
    ) => {
      const response = await apiClient.put(
        `/api/admin/courses/${courseId}/resources/materials/${materialId}`,
        data
      );
      return response.data;
    },

    deleteMaterial: async (courseId: string, materialId: number) => {
      const response = await apiClient.delete(
        `/api/admin/courses/${courseId}/resources/materials/${materialId}`
      );
      return response.data;
    },

    addMaterialItem: async (
      courseId: string,
      materialId: number,
      data: {
        title: string;
        type: 'pdf' | 'video' | 'document' | 'link';
        file_url?: string;
        file_size?: string;
        order?: number;
      }
    ) => {
      const response = await apiClient.post(
        `/api/admin/courses/${courseId}/resources/materials/${materialId}/items`,
        data
      );
      return response.data;
    },

    updateMaterialItem: async (
      itemId: number,
      data: Partial<{
        title: string;
        type: 'pdf' | 'video' | 'document' | 'link';
        file_url: string;
        file_size: string;
        order: number;
      }>
    ) => {
      const response = await apiClient.put(
        `/api/admin/courses/resources/items/${itemId}`,
        data
      );
      return response.data;
    },

    deleteMaterialItem: async (itemId: number) => {
      const response = await apiClient.delete(`/api/admin/courses/resources/items/${itemId}`);
      return response.data;
    },

    // ── Sprint tasks (admin) ──
    saveTaskConfig: async (courseId: string, itemId: number, task_config: TaskConfig) => {
      return await adminApi.put<{ message: string; task_config: TaskConfig }>(
        `/api/admin/courses/${courseId}/resources/items/${itemId}/task`,
        { task_config }
      );
    },

    listTaskSubmissions: async (courseId: string, params: TaskListParams = {}): Promise<TaskSubmissionList> => {
      return await adminApi.get(`/api/admin/courses/${courseId}/task-submissions`, { params });
    },

    gradeTaskSubmission: async (submissionId: number, payload: GradePayload) => {
      return await adminApi.post<{ message: string; submission: GraderSubmission }>(
        `/api/admin/courses/task-submissions/${submissionId}/grade`,
        payload
      );
    },

    downloadTaskFile: async (submissionId: number): Promise<Blob> => {
      return await adminApi.get(`/api/admin/courses/task-submissions/${submissionId}/file`, { responseType: 'blob', timeout: 120000 });
    },

    uploadMaterialFile: async (courseId: string, itemId: number, file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const response = await adminApi.post(
        `/api/admin/courses/${courseId}/resources/items/${itemId}/upload`,
        formData
      );
      return response.data;
    },

    reorderExternalResources: async (
      courseId: string,
      category: 'video_tutorials' | 'industry_articles' | 'recommended_reading',
      ids: number[]
    ): Promise<{ message: string }> => {
      return await adminApi.post(`/api/admin/courses/${courseId}/resources/external-resources/reorder`, { category, ids });
    },

    createExternalResource: async (
      courseId: string,
      data: {
        category: 'video_tutorials' | 'industry_articles' | 'recommended_reading';
        title: string;
        description?: string;
        url: string;
        source: string;
        duration?: string;
        order?: number;
      }
    ) => {
      const response = await adminApi.post(
        `/api/admin/courses/${courseId}/resources/external-resources`,
        data
      );
      return response.data;
    },

    updateExternalResource: async (courseId: string, resourceId: number, data: any) => {
      const response = await adminApi.put(
        `/api/admin/courses/${courseId}/resources/external-resources/${resourceId}`,
        data
      );
      return response.data;
    },

    deleteExternalResource: async (courseId: string, resourceId: number) => {
      const response = await adminApi.delete(
        `/api/admin/courses/${courseId}/resources/external-resources/${resourceId}`
      );
      return response.data;
    },

    createBadge: async (
      courseId: string,
      data: {
        name: string;
        description: string;
        badge_color: string;
        unlock_type: 'sprint_completion' | 'course_completion' | 'milestone';
        unlock_value: number;
      }
    ) => {
      const response = await apiClient.post(
        `/api/admin/courses/${courseId}/resources/badges`,
        data
      );
      return response.data;
    },

    updateBadge: async (courseId: string, badgeId: number, data: any) => {
      const response = await apiClient.put(
        `/api/admin/courses/${courseId}/resources/badges/${badgeId}`,
        data
      );
      return response.data;
    },

    deleteBadge: async (courseId: string, badgeId: number) => {
      const response = await apiClient.delete(
        `/api/admin/courses/${courseId}/resources/badges/${badgeId}`
      );
      return response.data;
    },

    createCohort: async (
      courseId: string,
      data: { cohort_name: string; start_date: string; end_date?: string }
    ) => {
      const response = await apiClient.post(
        `/api/admin/courses/${courseId}/resources/cohort`,
        data
      );
      return response.data;
    },

    updateCohort: async (courseId: string, cohortId: number, data: any) => {
      const response = await apiClient.put(
        `/api/admin/courses/${courseId}/resources/cohort/${cohortId}`,
        data
      );
      return response.data;
    },

    addParticipant: async (
      courseId: string,
      cohortId: number,
      data: {
        user_id: number;
        rank?: number;
        sprint1_score?: number;
        sprint2_score?: number;
        sprint3_score?: number;
        sprint4_score?: number;
        overall_score?: number;
      }
    ) => {
      const response = await apiClient.post(
        `/api/admin/courses/${courseId}/resources/cohort/${cohortId}/participants`,
        data
      );
      return response.data;
    },

    updateParticipant: async (participantId: number, data: any) => {
      const response = await apiClient.put(
        `/api/admin/courses/resources/cohort/participants/${participantId}`,
        data
      );
      return response.data;
    },

    removeParticipant: async (participantId: number) => {
      const response = await apiClient.delete(
        `/api/admin/courses/resources/cohort/participants/${participantId}`
      );
      return response.data;
    },
  },

  // ── ADMIN ───────────────────────────────────────────────────────────────────
  admin: {
    getDashboard: async (): Promise<DashboardData> => {
      return await adminApi.get<DashboardData>('/api/admin/dashboard');
    },


    consultations: {
      getSettings: async (): Promise<{ price_usd: number; price_ngn: number }> => {
        return await adminApi.get('/api/admin/consultations/settings');
      },
      updateSettings: async (data: { price_usd: number; price_ngn: number }) => {
        return await adminApi.put('/api/admin/consultations/settings', data);
      },
      getFreeDays: async (): Promise<{ free_days: { id: number; date: string; note: string | null }[] }> => {
        return await adminApi.get('/api/admin/consultations/free-days');
      },
      addFreeDay: async (data: { date: string; note?: string }) => {
        return await adminApi.post('/api/admin/consultations/free-days', data);
      },
      removeFreeDay: async (id: number) => {
        return await adminApi.delete(`/api/admin/consultations/free-days/${id}`);
      },
    },

    // ── Two-tier platform-wide registration fee: "deeptech" (one_on_one /
    // group_mentorship) and "flexible" (self_paced) — see PricingService. ──
    registrationFee: {
      getSettings: async (): Promise<{
        price_usd: number; price_ngn: number;
        deeptech_price_usd: number; deeptech_price_ngn: number;
        flexible_price_usd: number; flexible_price_ngn: number;
        intermediate_price_usd: number; intermediate_price_ngn: number;
        partial_scholarship_percentage: number;
      }> => {
        return await adminApi.get('/api/admin/registration-fee/settings');
      },
      updateSettings: async (data: {
        deeptech_price_usd: number; deeptech_price_ngn: number;
        flexible_price_usd: number; flexible_price_ngn: number;
        intermediate_price_usd?: number; intermediate_price_ngn?: number;
        partial_scholarship_percentage?: number;
      }) => {
        return await adminApi.put('/api/admin/registration-fee/settings', data);
      },
    },

    // ── Single platform-wide scholarship application deadline, driving
    // the homepage countdown banner. ──
    scholarshipCountdown: {
      getSettings: async (): Promise<{ deadline: string | null; is_active: boolean }> => {
        return await adminApi.get('/api/admin/scholarship-countdown/settings');
      },
      updateSettings: async (data: { deadline: string | null; is_active: boolean }) => {
        return await adminApi.put('/api/admin/scholarship-countdown/settings', data);
      },
    },

    // ── Reusable certificate/badge generators ──────────────────────────────
    certificateBadgeGenerators: {
      getAll: async (): Promise<{ generators: CertificateBadgeGenerator[]; font_options: string[] }> => {
        return await adminApi.get('/api/admin/certificate-badge-generators');
      },
      get: async (id: number): Promise<{ generator: CertificateBadgeGenerator; font_options: string[] }> => {
        return await adminApi.get(`/api/admin/certificate-badge-generators/${id}`);
      },
      create: async (formData: FormData): Promise<{ message: string; generator: CertificateBadgeGenerator }> => {
        return await adminApi.post('/api/admin/certificate-badge-generators', formData);
      },
      update: async (id: number, formData: FormData): Promise<{ message: string; generator: CertificateBadgeGenerator }> => {
        return await adminApi.post(`/api/admin/certificate-badge-generators/${id}`, formData);
      },
      delete: async (id: number): Promise<{ message: string }> => {
        return await adminApi.delete(`/api/admin/certificate-badge-generators/${id}`);
      },
      /** Renders straight from in-progress (unsaved) field edits, not what's
       * persisted yet — returns a blob object URL ready for an <img src>. */
      previewBadge: async (id: number, fields: unknown[], previewName?: string): Promise<string> => {
        const formData = new FormData();
        formData.append('badge_fields', JSON.stringify(fields));
        if (previewName) formData.append('preview_name', previewName);
        const blob = await adminApi.post<Blob>(
          `/api/admin/certificate-badge-generators/${id}/preview-badge`,
          formData,
          { responseType: 'blob' }
        );
        return URL.createObjectURL(blob);
      },
      previewCertificate: async (id: number, fields: unknown[], previewName?: string): Promise<string> => {
        const formData = new FormData();
        formData.append('certificate_fields', JSON.stringify(fields));
        if (previewName) formData.append('preview_name', previewName);
        const blob = await adminApi.post<Blob>(
          `/api/admin/certificate-badge-generators/${id}/preview-certificate`,
          formData,
          { responseType: 'blob' }
        );
        return URL.createObjectURL(blob);
      },
    },

    // ── Standalone "I will be attending" flyer (singleton settings) ────────
    attendingFlyer: {
      getSettings: async (): Promise<{ setting: AttendingFlyerSetting; font_options: string[] }> => {
        return await adminApi.get('/api/admin/attending-flyer/settings');
      },
      updateSettings: async (formData: FormData): Promise<{ message: string; setting: AttendingFlyerSetting }> => {
        return await adminApi.post('/api/admin/attending-flyer/settings', formData);
      },
      /** Sample photo upload + field overrides, rendered from in-progress
       * (unsaved) edits — returns a blob object URL for an <img src>. */
      preview: async (photo: File, fields: unknown[], previewName: string, photoRect?: {
        photo_x_pct?: number; photo_y_pct?: number; photo_width_pct?: number; photo_height_pct?: number;
      }): Promise<string> => {
        const formData = new FormData();
        formData.append('photo', photo);
        formData.append('fields', JSON.stringify(fields));
        formData.append('preview_name', previewName);
        if (photoRect) {
          Object.entries(photoRect).forEach(([k, v]) => {
            if (v !== undefined) formData.append(k, String(v));
          });
        }
        const blob = await adminApi.post<Blob>('/api/admin/attending-flyer/preview', formData, { responseType: 'blob' });
        return URL.createObjectURL(blob);
      },
    },

    // ── Global certificate signer (director name + signature) ──────────────
    certificateSigner: {
      getSettings: async (): Promise<{ setting: CertificateSignerSetting }> => {
        return await adminApi.get('/api/admin/certificate-signer');
      },
      updateSettings: async (formData: FormData): Promise<{ message: string; setting: CertificateSignerSetting }> => {
        return await adminApi.post('/api/admin/certificate-signer', formData);
      },
    },

    // ── Course-completion certificate design (singleton) ────────────────────
    courseCertificateTemplate: {
      getSettings: async (): Promise<{ template: CourseCertificateTemplate; signer: CertificateSignerSetting; font_options: string[] }> => {
        return await adminApi.get('/api/admin/course-certificate-template');
      },
      updateSettings: async (formData: FormData): Promise<{ message: string; template: CourseCertificateTemplate }> => {
        return await adminApi.post('/api/admin/course-certificate-template', formData);
      },
      preview: async (fields: unknown[], previewName?: string): Promise<string> => {
        const formData = new FormData();
        formData.append('fields', JSON.stringify(fields));
        if (previewName) formData.append('preview_name', previewName);
        const blob = await adminApi.post<Blob>('/api/admin/course-certificate-template/preview', formData, { responseType: 'blob' });
        return URL.createObjectURL(blob);
      },
    },

    // ── Sprint/course-completion badge design (singleton) ───────────────────
    courseBadgeTemplate: {
      getSettings: async (): Promise<{ template: CourseBadgeTemplate; font_options: string[] }> => {
        return await adminApi.get('/api/admin/course-badge-template');
      },
      updateSettings: async (formData: FormData): Promise<{ message: string; template: CourseBadgeTemplate }> => {
        return await adminApi.post('/api/admin/course-badge-template', formData);
      },
      preview: async (fields: unknown[], previewName?: string): Promise<string> => {
        const formData = new FormData();
        formData.append('fields', JSON.stringify(fields));
        if (previewName) formData.append('preview_name', previewName);
        const blob = await adminApi.post<Blob>('/api/admin/course-badge-template/preview', formData, { responseType: 'blob' });
        return URL.createObjectURL(blob);
      },
    },

    students: {
      getAll: async (params?: {
        search?: string;
        activity_status?: 'active' | 'inactive';
        payment_status?: 'completed' | 'pending' | 'failed' | 'unpaid';
        course_id?: string;
        country?: string;
        enrollment_period?: '1_month' | '3_months' | '6_months' | '12_plus_months';
        course_progress?: 'active' | 'completed' | 'inactive';
        multi_course?: boolean;
        per_page?: number;
        page?: number;
      }): Promise<{ data: StudentListItem[]; meta: any }> => {
        return await adminApi.get('/api/admin/students', { params } as any);
      },

      getById: async (id: number): Promise<StudentDetail> => {
        return await adminApi.get<StudentDetail>(`/api/admin/students/${id}`);
      },

      getFilterOptions: async (): Promise<{
        courses: { course_id: string; title: string }[];
        countries: string[];
      }> => {
        return await adminApi.get('/api/admin/students/filter-options');
      },

      getStatistics: async (): Promise<{
        total_students: number;
        active_students: number;
        paid_students: number;
        unpaid_students: number;
        new_this_month: number;
      }> => {
        return await adminApi.get('/api/admin/students/statistics');
      },

      sendMessage: async (data: {
        student_ids: number[];
        subject: string;
        message: string;
        attachment?: File;
      }): Promise<{ message: string }> => {
        const formData = new FormData();
        formData.append('student_ids', JSON.stringify(data.student_ids));
        formData.append('subject', data.subject);
        formData.append('message', data.message);
        if (data.attachment) formData.append('attachment', data.attachment);
        return await adminApi.post('/api/admin/students/send-message', formData);
      },

      /** Server-rendered preview of the email (exactly what students get). */
      previewMessage: async (data: { subject: string; message: string; sample_name?: string }): Promise<{ subject: string; html: string }> => {
        return await adminApi.post('/api/admin/students/send-message/preview', data);
      },

      /** Sends the email only to the signed-in admin. */
      sendTestMessage: async (data: { subject: string; message: string; attachment?: File }): Promise<{ message: string }> => {
        const formData = new FormData();
        formData.append('subject', data.subject);
        formData.append('message', data.message);
        if (data.attachment) formData.append('attachment', data.attachment);
        return await adminApi.post('/api/admin/students/send-message/test', formData);
      },

      grantAccess: async (enrollmentId: number): Promise<{
        message: string;
        enrollment: { enrollment_id: number; has_access: boolean; access_manually_granted: boolean; access_blocked_reason: string | null };
      }> => {
        return await adminApi.post(`/api/admin/students/enrollments/${enrollmentId}/grant-access`);
      },

      revokeAccess: async (enrollmentId: number): Promise<{
        message: string;
        enrollment: { enrollment_id: number; has_access: boolean; access_manually_granted: boolean; access_blocked_reason: string | null };
      }> => {
        return await adminApi.post(`/api/admin/students/enrollments/${enrollmentId}/revoke-access`);
      },
    },

    kids: {
      getCourses: async (): Promise<{ courses: KidsCourse[]; stats: any }> => {
        return await adminApi.get('/api/admin/kids/courses');
      },

      updateCoursePrices: async (
        courseId: number,
        data: Partial<KidsCourse>
      ): Promise<{ message: string; course: KidsCourse }> => {
        return await adminApi.put(`/api/admin/kids/courses/${courseId}/prices`, data);
      },

      getEnrollments: async (params?: {
        page?: number;
        per_page?: number;
        payment_status?: string;
        track?: string;
      }): Promise<{ data: KidsEnrollment[]; meta: any }> => {
        return await adminApi.get('/api/admin/kids/enrollments', { params } as any);
      },
    },

    referralAdmin: {
      getStats: async (): Promise<ReferralAdminStats> => {
        return await adminApi.get('/api/admin/referrals/stats');
      },

      getHistory: async (params?: {
        page?: number;
        per_page?: number;
        search?: string;
        status?: string;
        referrer_type?: 'user' | 'public';
      }): Promise<{ data: ReferralHistoryItem[]; meta: any }> => {
        return await adminApi.get('/api/admin/referrals/history', { params } as any);
      },

      getPublicReferrers: async (params?: {
        page?: number;
        per_page?: number;
        search?: string;
      }): Promise<{ data: PublicReferrer[]; meta: any }> => {
        return await adminApi.get('/api/admin/referrals/public-referrers', { params } as any);
      },
    },

    scholarships: {
      getStats: async (): Promise<ScholarshipStats> => {
        return await adminApi.get('/api/admin/scholarships/stats');
      },

      getAll: async (params?: {
        page?: number;
        per_page?: number;
        search?: string;
        status?: 'pending' | 'approved' | 'rejected';
      }): Promise<{ data: ScholarshipApplication[]; meta: any }> => {
        return await adminApi.get('/api/admin/scholarships', { params } as any);
      },

      review: async (
        id: number,
        data: {
          discount_percentage: number;
          review_notes?: string;
        }
      ): Promise<{ message: string }> => {
        return await adminApi.patch<any>(`/api/admin/scholarships/${id}/review`, data);
      },
    },

    courses: {
      getAll: async (params?: {
        search?: string;
        status?: 'active' | 'inactive';
        per_page?: number;
        page?: number;
      }): Promise<{ data: AdminCourseListItem[]; meta: any }> => {
        return await adminApi.get('/api/admin/courses', { params } as any);
      },

      getById: async (courseId: string): Promise<AdminCourseDetail> => {
        return await adminApi.get<AdminCourseDetail>(`/api/admin/courses/${courseId}`);
      },

      getStatistics: async (): Promise<{
        total_courses: number;
        active_courses: number;
        total_enrollments: number;
        average_completion_rate: number;
      }> => {
        return await adminApi.get('/api/admin/courses/statistics');
      },

      create: async (data: Record<string, any>): Promise<{ message: string; course: any }> => {
        return await adminApi.post('/api/admin/courses', data);
      },

      createFormData: async (data: FormData): Promise<{ message: string; course: any }> => {
        return await adminApi.post('/api/admin/courses', data);
      },

      update: async (
        courseId: string,
        data: Record<string, any>
      ): Promise<{ message: string; course: any }> => {
        return await adminApi.put(`/api/admin/courses/${courseId}`, data);
      },

      updateFormData: async (
        courseId: string,
        data: FormData
      ): Promise<{ message: string; course: any }> => {
        return await adminApi.post(`/api/admin/courses/${courseId}/update`, data);
      },

      toggleStatus: async (courseId: string): Promise<{ message: string; is_active: boolean }> => {
          return await adminApi.patch(`/api/admin/courses/${courseId}/toggle-status`);
      },

      delete: async (courseId: string): Promise<{ message: string }> => {
        return await adminApi.delete(`/api/admin/courses/${courseId}`);
      },

      getDetails: async (courseId: string): Promise<{
        tools: any[];
        learnings: any[];
        benefits: any[];
        career_paths: any[];
        industries: any[];
        salary: any;
      }> => {
        return await adminApi.get(`/api/admin/courses/${courseId}/details`);
      },

      syncTools: async (courseId: string, data: FormData): Promise<{ message: string }> => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/details/tools/sync`,
          data
        );
      },

      syncLearnings: async (
        courseId: string,
        data: { learnings: { learning_point: string }[] }
      ): Promise<{ message: string }> => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/details/learnings/sync`,
          data
        );
      },

      syncBenefits: async (
        courseId: string,
        data: { benefits: { title: string; text: string }[] }
      ): Promise<{ message: string }> => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/details/benefits/sync`,
          data
        );
      },

      syncCareerPaths: async (
        courseId: string,
        data: { career_paths: { level: string; position: string }[] }
      ): Promise<{ message: string }> => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/details/career-paths/sync`,
          data
        );
      },

      syncIndustries: async (
        courseId: string,
        data: { industries: { title: string; text: string }[] }
      ): Promise<{ message: string }> => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/details/industries/sync`,
          data
        );
      },

      upsertSalary: async (
        courseId: string,
        data: { entry_level?: string; mid_level?: string; senior_level?: string }
      ): Promise<{ message: string }> => {
        return await adminApi.post(`/api/admin/courses/${courseId}/details/salary`, data);
      },

      syncInstructors: async (courseId: string, data: FormData): Promise<{ message: string; instructors: CourseInstructor[] }> => {
        return await adminApi.post(`/api/admin/courses/${courseId}/instructors`, data);
      },

      /** Section order + show/hide on this course's details page. */
      updateLayout: async (courseId: string, page_layout: import('@/components/courses/courseLayout').CourseLayout): Promise<{ message: string; page_layout: any }> => {
        return await adminApi.put(`/api/admin/courses/${courseId}/layout`, { page_layout });
      },

      /** This course's own details-page wording (empty keys = shared CMS text). */
      updatePageCopy: async (courseId: string, page_copy: Record<string, string>): Promise<{ message: string; page_copy: Record<string, string> }> => {
        return await adminApi.put(`/api/admin/courses/${courseId}/page-copy`, { page_copy });
      },

      /** Copy one layout onto every course. */
      applyLayoutToAll: async (page_layout: import('@/components/courses/courseLayout').CourseLayout): Promise<{ message: string; count: number }> => {
        return await adminApi.post('/api/admin/courses/layout/apply-all', { page_layout });
      },

      updateComparePrices: async (
        courseId: string,
        compare_prices: ComparePrices
      ): Promise<{ message: string; compare_prices: ComparePrices }> => {
        return await adminApi.put(`/api/admin/courses/${courseId}/compare-prices`, { compare_prices });
      },

      /** Save a new sprint + material order (sprints are renumbered 1, 2, 3…). */
      reorderMaterials: async (
        courseId: string,
        sprints: { id: number; items: number[] }[]
      ): Promise<{ message: string }> => {
        return await adminApi.post(`/api/admin/courses/${courseId}/resources/reorder`, { sprints });
      },

      createSprint: async (
        courseId: string,
        data: { sprint_name: string; sprint_number: number; order?: number }
      ) => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/resources/materials`,
          data
        );
      },

      updateSprint: async (
        courseId: string,
        sprintId: number,
        data: { sprint_name?: string; sprint_number?: number; order?: number }
      ) => {
        return await adminApi.put(
          `/api/admin/courses/${courseId}/resources/materials/${sprintId}`,
          data
        );
      },

      deleteSprint: async (courseId: string, sprintId: number) => {
        return await adminApi.delete(
          `/api/admin/courses/${courseId}/resources/materials/${sprintId}`
        );
      },

      createTopic: async (
        courseId: string,
        sprintId: number,
        data: {
          title: string;
          type: 'pdf' | 'video' | 'document' | 'link' | 'text';
          file_url?: string;
          file_size?: string;
          order?: number;
          text_content?: string | null;
        }
      ) => {
        return await adminApi.post(
          `/api/admin/courses/${courseId}/resources/materials/${sprintId}/items`,
          data
        );
      },

      updateTopic: async (
        courseId: string,
        topicId: number,
        data: Partial<{
          title: string;
          type: 'pdf' | 'video' | 'document' | 'link';
          file_url: string;
          file_size: string;
          order: number;
          text_content: string | null;
        }>
      ) => {
        return await adminApi.put(
          `/api/admin/courses/${courseId}/resources/items/${topicId}`,
          data
        );
      },

      deleteTopic: async (courseId: string, topicId: number) => {
        return await adminApi.delete(
          `/api/admin/courses/${courseId}/resources/items/${topicId}`
        );
      },
    },
  },

  // ── ADMIN COURSE DETAILS ─────────────────────────────────────────────────────
  adminCourseDetails: {
    addTool: async (courseId: string, formData: FormData) => {
      return await adminApi.post(
        `/api/admin/courses/${courseId}/details/tools`,
        formData
      );
    },

    addLearning: async (
      courseId: string,
      data: { learning_point: string; order: number }
    ) => {
      return await adminApi.post(`/api/admin/courses/${courseId}/details/learnings`, data);
    },

    addBenefit: async (
      courseId: string,
      data: { title: string; text: string; order: number }
    ) => {
      return await adminApi.post(`/api/admin/courses/${courseId}/details/benefits`, data);
    },

    addCareerPath: async (
      courseId: string,
      data: { level: string; position: string; order: number }
    ) => {
      return await adminApi.post(`/api/admin/courses/${courseId}/details/career-paths`, data);
    },

    addIndustry: async (
      courseId: string,
      data: { title: string; text: string; order: number }
    ) => {
      return await adminApi.post(`/api/admin/courses/${courseId}/details/industries`, data);
    },

    addSalary: async (
      courseId: string,
      data: { entry_level?: string; mid_level?: string; senior_level?: string }
    ) => {
      return await adminApi.post(`/api/admin/courses/${courseId}/details/salary`, data);
    },

    deleteTool: async (courseId: string, toolId: number) => {
      return await adminApi.delete(`/api/admin/courses/${courseId}/details/tools/${toolId}`);
    },

    deleteLearning: async (courseId: string, learningId: number) => {
      return await adminApi.delete(
        `/api/admin/courses/${courseId}/details/learnings/${learningId}`
      );
    },

    deleteBenefit: async (courseId: string, benefitId: number) => {
      return await adminApi.delete(
        `/api/admin/courses/${courseId}/details/benefits/${benefitId}`
      );
    },

    deleteCareerPath: async (courseId: string, careerPathId: number) => {
      return await adminApi.delete(
        `/api/admin/courses/${courseId}/details/career-paths/${careerPathId}`
      );
    },

    deleteIndustry: async (courseId: string, industryId: number) => {
      return await adminApi.delete(
        `/api/admin/courses/${courseId}/details/industries/${industryId}`
      );
    },
  },

  // ── GENERIC HTTP HELPERS ────────────────────────────────────────────────────
  get: async <T = any>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const response = await apiClient.get<T>(url, config);
    return response.data;
  },

  post: async <T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    const response = await apiClient.post<T>(url, data, config);
    return response.data;
  },

  put: async <T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    const response = await apiClient.put<T>(url, data, config);
    return response.data;
  },

  patch: async <T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    const response = await apiClient.patch<T>(url, data, config);
    return response.data;
  },

  delete: async <T = any>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const response = await apiClient.delete<T>(url, config);
    return response.data;
  },

}; // ← end of api object

// ===============================
// Legacy Exports
// ===============================

export const coursesApi = {
  getAll: api.courses.getAll,
  getById: api.courses.getById,
  getFeatured: async (limit: number = 4): Promise<Course[]> => {
    const response = await apiClient.get(`/api/courses?limit=${limit}`);
    return response.data;
  },
};

export type { CourseInstructor, ComparePrices };
export type {
  ReferralResponse,
  CreateReferralResponse,
  PayoutBalance,
  PayoutRequestItem,
  ReferralCode,
  ReferralHistory,
  ReferralStats,
  Course,
  CourseEnrollment,
  DashboardData,
  StudentDetail,
};

// ===============================
// Error Handler
// ===============================

export const handleApiError = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      if (error.code === 'ECONNABORTED') {
        return 'Request timeout. Please check your connection and try again.';
      }
      return 'Unable to connect to server. Please check your internet connection.';
    }

    const apiError = error.response?.data as ApiError;

    if (error.response.status === 422 && apiError?.errors) {
      const firstError = Object.values(apiError.errors)[0];
      return Array.isArray(firstError) ? firstError[0] : 'Validation error';
    }

    if (error.response.status === 401) return 'Invalid credentials. Please try again.';
    if (error.response.status >= 500) return 'Server error. Please try again later.';
    if (apiError?.error) return apiError.error;
    if (apiError?.message) return apiError.message;

    return error.message || 'An error occurred';
  }

  if (error instanceof Error) return error.message;

  return 'An unexpected error occurred';
};

export default api;