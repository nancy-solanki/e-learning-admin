export const ENDPOINTS = {
  USER: {
    ME: '/api/v1/users/me/',
    NOTIFICATIONS: '/api/v1/users/me/notifications/',
    NOTIFICATION_READ: (id: string) =>
      `/api/v1/users/me/notifications/${encodeURIComponent(id)}/read/`,
    LIST: '/api/v1/users/',
    INVITE: '/api/v1/users/invite/',
    RESEND_INVITE: (id: string) =>
      `/api/v1/users/${encodeURIComponent(id)}/resend-invite/`,
    DETAIL: (id: string | number) => `/api/v1/users/${id}/`,
    MODIFY_ADMIN_PRIVILEGES: (id: string | number) =>
      `/api/v1/users/${id}/modify_admin_privileges/`,
    MODIFY_USER_STATUS: (id: string | number) =>
      `/api/v1/users/${id}/modify_user_status/`,
  },
  AUTH: {
    CSRF: '/api/v1/auth/csrf/',
    SIGN_IN: '/api/v1/auth/staff/sign-in/',
    SIGN_UP: '/api/v1/auth/sign-up/',
    SIGN_OUT: '/api/v1/auth/sign-out/',
    REFRESH: '/api/v1/auth/refresh/',
    SEND_RESET_PASSWORD_EMAIL: '/api/v1/auth/send-reset-password-email/',
    FORGOT_PASSWORD_EMAIL: '/api/v1/auth/send-reset-password-email/',
    RESET_PASSWORD: (token: string, uid: string) =>
      `/api/v1/auth/reset-password/${token}/${uid}/`,
    ACTIVATE_ACCOUNT: (uid: string, token: string) =>
      `/api/v1/auth/activate-account/${uid}/${token}/`,
    RESEND_ACTIVATION_EMAIL: '/api/v1/auth/resend-activation-email/',
    CHANGE_PASSWORD: '/api/v1/auth/change-password/',
  },
  COURSE: {
    ADMIN_LIST: '/api/v1/course/instructor/all/',
    LOCALIZATIONS: '/api/v1/course/localizations/',
    LIST: '/api/v1/course/',
    DETAIL: (slug: string) => `/api/v1/course/${encodeURIComponent(slug)}/`,
    ADMIN_DETAIL: (id: string) =>
      `/api/v1/course/instructor/all/${encodeURIComponent(id)}/`,
    SUBMIT: (id: string) =>
      `/api/v1/course/instructor/all/${encodeURIComponent(id)}/submit/`,
    CATEGORY_COURSES: (slug: string) =>
      `/api/v1/course/category/${encodeURIComponent(slug)}/`,
  },
  SECTION: {
    ADMIN_LIST: '/api/v1/section/instructor/all/',
    ADMIN_DETAIL: (id: string) =>
      `/api/v1/section/instructor/all/${encodeURIComponent(id)}/`,
    SUBMIT: (id: string) =>
      `/api/v1/section/instructor/all/${encodeURIComponent(id)}/submit/`,
  },
  LECTURE: {
    MULTIPART_UPLOAD: '/api/v1/lecture/uploads/multipart/',
    RESOURCE_DOWNLOAD_URL: '/api/v1/lecture/resources/download-url/',
    ADMIN_LIST: '/api/v1/lecture/instructor/all/',
    ADMIN_DETAIL: (id: string) =>
      `/api/v1/lecture/instructor/all/${encodeURIComponent(id)}/`,
    SUBMIT: (id: string) =>
      `/api/v1/lecture/instructor/all/${encodeURIComponent(id)}/submit/`,
  },
  CATEGORY: {
    LIST: '/api/v1/category/',
    DETAIL: (slug: string) => `/api/v1/category/${encodeURIComponent(slug)}/`,
  },
  TAG: {
    LIST: '/api/v1/tag/',
  },
  LOCALIZATION: {
    LIST: '/api/v1/localization/',
    DETAIL: (id: string) => `/api/v1/localization/${encodeURIComponent(id)}/`,
  },
  ENROLL: {
    MANAGEMENT: '/api/v1/enroll/management/',
  },
  ORDER: {
    LIST: '/api/v1/order/user/',
    DETAIL: (id: string) => `/api/v1/order/user/${encodeURIComponent(id)}/`,
  },
  RATING: {
    INSTRUCTOR_LIST: '/api/v1/rating/instructor/',
    MANAGEMENT: '/api/v1/rating/management/',
    DETAIL: (id: string | number) =>
      `/api/v1/rating/management/${encodeURIComponent(String(id))}/`,
  },
  COUPON: {
    MANAGEMENT: '/api/v1/coupon/management/',
    DETAIL: (id: string | number) => `/api/v1/coupon/management/${id}/`,
    VALIDATE: (code: string) =>
      `/api/v1/coupon/validate/${encodeURIComponent(code)}/`,
  },
  WALLET: {
    OVERVIEW: '/api/v1/wallet/overview/',
    OPTIONS: '/api/v1/wallet/options/',
    TRANSACTIONS: '/api/v1/wallet/transactions/',
    TRANSACTION_DETAIL: (id: string) =>
      `/api/v1/wallet/transactions/${encodeURIComponent(id)}/`,
    TRANSACTION_EXPORT: '/api/v1/wallet/transactions/export/',
  },
  TRANSACTION: {
    LIST: '/api/v1/transaction/',
  },
  DASHBOARD: {
    ADMIN: '/api/v1/dashboard/admin/',
    INSTRUCTOR: '/api/v1/dashboard/instructor/',
  },
  BANK: {
    LIST: '/api/v1/bank/',
    DETAIL: (id: string | number) => `/api/v1/bank/${id}/`,
  },
  AUDIT: {
    LIST: '/api/v1/audit/',
    DETAIL: (id: string) => `/api/v1/audit/${encodeURIComponent(id)}/`,
  },
} as const;

export const authEndpoints = {
  signIn: ENDPOINTS.AUTH.SIGN_IN,
  signOut: ENDPOINTS.AUTH.SIGN_OUT,
  refresh: ENDPOINTS.AUTH.REFRESH,
  sendResetPasswordEmail: ENDPOINTS.AUTH.SEND_RESET_PASSWORD_EMAIL,
  activateAccount: '/api/v1/auth/activate-account/',
  resetPassword: '/api/v1/auth/reset-password/',
  changePassword: ENDPOINTS.AUTH.CHANGE_PASSWORD,
};
export const userEndpoints = {
  me: ENDPOINTS.USER.ME,
  list: ENDPOINTS.USER.LIST,
  detail: ENDPOINTS.USER.DETAIL,
  modifyAdminPrivileges: ENDPOINTS.USER.MODIFY_ADMIN_PRIVILEGES,
  modifyStatus: ENDPOINTS.USER.MODIFY_USER_STATUS,
};
