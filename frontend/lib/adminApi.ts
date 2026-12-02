import axios, { AxiosInstance, AxiosError, AxiosRequestConfig } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

// Create separate axios instance for admin
const adminApiClient: AxiosInstance = axios.create({
  baseURL: API_URL,
  // headers: {
  //   'Content-Type': 'application/json',
  // },
  timeout: 20000,
  withCredentials: false,
});

// Add logging to the request interceptor
adminApiClient.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('admin_token');
      // console.log('🔑 Admin Token Check:', {
      //   hasToken: !!token,
      //   tokenPreview: token ? `${token.substring(0, 20)}...` : 'NO TOKEN',
      //   url: config.url
      // });
      
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle expired or invalid admin token
// Response interceptor — handle expired or invalid admin token
let isRefreshing = false;
let failedQueue: Array<{ resolve: (value: any) => void; reject: (reason?: any) => void }> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  failedQueue = [];
};

adminApiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as any;

    if (error.code === 'ERR_NETWORK') {
      return Promise.reject({ ...error, friendlyMessage: 'Server is unresponsive. Please try again later.' });
    }

    if (error.code === 'ECONNABORTED') {
      return Promise.reject({ ...error, friendlyMessage: 'Request timed out. Please check your connection and try again.' });
    }

    // Handle 401 — try to refresh token once
    if (error.response?.status === 401 && !originalRequest._retry) {
      // ✅ Don't try to refresh if the refresh endpoint itself failed
      if (originalRequest.url?.includes('/api/admin/refresh')) {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        if (typeof window !== 'undefined') {
          window.location.href = '/admin/auth/login';
        }
        return Promise.reject(error);
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Attempt token refresh
        const response = await adminApiClient.post('/api/admin/refresh');
        const newToken = response.data?.data?.token;

        if (newToken) {
          localStorage.setItem('admin_token', newToken);
          adminApiClient.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          processQueue(null, newToken);
          return adminApiClient(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed — clear everything and redirect to login
        processQueue(refreshError, null);
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        if (typeof window !== 'undefined') {
          window.location.href = '/admin/auth/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ===============================
// Types
// ===============================

export interface Admin {
  id: number;
  name: string;
  email: string;
  is_super_admin?: boolean;
  permissions?: string[] | null;
  created_by_admin_id?: number | null;
  created_at: string;
  updated_at: string;
}

// Mirrors Admin::PERMISSIONS on the backend — single source of truth for
// which capability keys exist and their human-readable labels. Keep this in
// sync with server/app/Models/Admin.php.
export const ADMIN_PERMISSIONS: Record<string, string> = {
  students: 'View & search students',
  grant_course_access: "Grant/revoke a student's course access",
  send_emails: 'Send emails/messages to students',
  kids: 'Kids courses & enrollments',
  referrals: 'Referral history & stats',
  scholarships: 'Review scholarship applications',
  registration_fee: 'Registration fee settings',
  scholarship_countdown: 'Scholarship countdown banner settings',
  instructors: 'Manage instructors',
  consultations: 'Manage consultations',
  course_groups: 'Manage course groups',
  courses: 'Manage courses & course content',
  badges: 'Manage badges',
  certificates: 'Issue/revoke certificates',
  certificate_badge_generators: 'Certificate/badge generators (ad-hoc)',
  certificate_signer: 'Certificate signer settings',
  course_certificate_template: 'Course certificate design',
  course_badge_template: 'Course badge design',
  attending_flyer: '"I Will Be Attending" flyer',
  tv: 'Learnexity TV webinar: registrations & payments',
  landing: 'Marketing landing page (text, images, offer)',
  activity: 'Activity log & analytics',
  cms: 'Website content (CMS): pages, navbar, footer, media',
};

/** True if this admin can access the given permission key (super admins always can). */
export function adminHasPermission(admin: Admin | null | undefined, key: string): boolean {
  if (!admin) return false;
  if (admin.is_super_admin) return true;
  return Array.isArray(admin.permissions) && admin.permissions.includes(key);
}

export interface AdminLoginData {
  email: string;
  password: string;
}

export interface AdminAuthResponse {
  success: boolean;
  message?: string;
  data?: {
    admin: Admin;
    token: string;
    token_type: string;
  };
}

export interface AdminApiError {
  success: boolean;
  message?: string;
  errors?: Record<string, string[]>;
}

// ===============================
// Admin API Methods
// ===============================

export const adminApi = {
  auth: {
    login: async (data: AdminLoginData): Promise<AdminAuthResponse> => {
      const response = await adminApiClient.post<AdminAuthResponse>('/api/admin/login', data);
      
      if (response.data?.data?.token) {
        localStorage.setItem('admin_token', response.data.data.token);
        localStorage.setItem('admin_user', JSON.stringify(response.data.data.admin));
      }
      
      return response.data;
    },

    logout: async (): Promise<{ success: boolean; message: string }> => {
      try {
        const response = await adminApiClient.post('/api/admin/logout');
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        return response.data;
      } catch (error) {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
        throw error;
      }
    },

    me: async (): Promise<Admin> => {
      const response = await adminApiClient.get<{ success: boolean; data: Admin }>('/api/admin/me');
      return response.data.data;
    },

    refresh: async (): Promise<{ token: string }> => {
      const response = await adminApiClient.post<{ success: boolean; data: { token: string } }>('/api/admin/refresh');
      if (response.data?.data?.token) {
        localStorage.setItem('admin_token', response.data.data.token);
      }
      return response.data.data;
    },

    forgotPassword: async (email: string): Promise<{ success: boolean; message: string }> => {
      const response = await adminApiClient.post('/api/admin/forgot-password', { email });
      return response.data;
    },

    resetPassword: async (data: {
      email: string;
      token: string;
      password: string;
      password_confirmation: string;
    }): Promise<{ success: boolean; message: string }> => {
      const response = await adminApiClient.post('/api/admin/reset-password', data);
      return response.data;
    },
  },

  // ⚠️ UPDATED: Generic methods with proper config support
  get: async <T = any>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const response = await adminApiClient.get<T>(url, config);
    return response.data;
  },

  // Replace the post method in adminApi.ts:
// adminApi.ts — fix the post method
  post: async <T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    const isFormData = data instanceof FormData;
    // Raw file pieces (chunked uploads) keep their own content type.
    const isBinary = (typeof Blob !== 'undefined' && data instanceof Blob) || data instanceof ArrayBuffer;

    const finalConfig: AxiosRequestConfig = {
      ...config,
      headers: {
        // ✅ Remove Content-Type for FormData so axios sets it with the boundary
        ...(isFormData ? {} : isBinary ? { 'Content-Type': 'application/octet-stream' } : { 'Content-Type': 'application/json' }),
        ...config?.headers,
      },
    };

    const response = await adminApiClient.post<T>(url, data, finalConfig);
    return response.data;
  },
  put: async <T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    const response = await adminApiClient.put<T>(url, data, config);
     return response.data;
  },

  patch: async <T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    const response = await adminApiClient.patch<T>(url, data, config); // ✅ use adminApiClient
    return response.data;
  },

  delete: async <T = any>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    const response = await adminApiClient.delete<T>(url, config);
    return response.data;
  },
};
// ===============================
// Error Handler
// ===============================

export const handleAdminApiError = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      if (error.code === 'ECONNABORTED') {
        return 'Request timeout. Please check your connection and try again.';
      }
      return 'Unable to connect to server. Please check your internet connection.';
    }

    const apiError = error.response?.data as AdminApiError;

    if (error.response.status === 422 && apiError?.errors) {
      const firstError = Object.values(apiError.errors)[0];
      return Array.isArray(firstError) ? firstError[0] : 'Validation error';
    }

    if (error.response.status === 401) {
      return 'Invalid credentials. Please try again.';
    }

    if (error.response.status >= 500) {
      return 'Server error. Please try again later.';
    }

    if (apiError?.message) {
      return apiError.message;
    }

    return error.message || 'An error occurred';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred';
};

export default adminApi;