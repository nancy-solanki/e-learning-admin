import { api } from '../axios';
import { ENDPOINTS } from '../endpoints';

export type AuditCategory =
  'user' | 'moderation' | 'content' | 'money' | 'auth';
export type AuditOutcome = 'success' | 'failure';
export type AuditChange = { from: unknown; to: unknown };

export type AuditEntry = {
  id: string;
  created_at: string;
  category: AuditCategory;
  action: string;
  action_label: string;
  outcome: AuditOutcome;
  actor_id: string | null;
  actor_label: string;
  actor_role: '' | 'admin' | 'instructor' | 'student';
  target_type: string;
  target_id: string;
  target_label: string;
  changes: Record<string, AuditChange>;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string;
};

export type AuditFilters = {
  category?: AuditCategory;
  action?: string;
  outcome?: AuditOutcome;
  actor?: string;
  target_type?: string;
  target_id?: string;
  created_at_after?: string;
  created_at_before?: string;
  search?: string;
  ordering?: 'created_at' | '-created_at';
};

export const defaultAuditFilters: AuditFilters = { ordering: '-created_at' };

export type AuditPage = {
  count: number;
  next: string | null;
  previous: string | null;
  results: AuditEntry[];
};

export const auditCategories: { value: AuditCategory; label: string }[] = [
  { value: 'user', label: 'User administration' },
  { value: 'moderation', label: 'Content moderation' },
  { value: 'content', label: 'Content' },
  { value: 'money', label: 'Money' },
  { value: 'auth', label: 'Authentication' },
];

/** Mirrors the backend's AuditAction choices, grouped for the filter. */
export const auditActions: Record<
  AuditCategory,
  { value: string; label: string }[]
> = {
  auth: [
    { value: 'auth.login_succeeded', label: 'Signed in' },
    { value: 'auth.login_failed', label: 'Sign-in failed' },
    { value: 'auth.logout', label: 'Signed out' },
    { value: 'auth.password_changed', label: 'Password changed' },
    {
      value: 'auth.password_reset_requested',
      label: 'Password reset requested',
    },
    {
      value: 'auth.password_reset_completed',
      label: 'Password reset completed',
    },
    { value: 'auth.account_activated', label: 'Account activated' },
  ],
  user: [
    { value: 'user.invited', label: 'User invited' },
    { value: 'user.invitation_resent', label: 'Invitation resent' },
    { value: 'user.updated', label: 'User updated' },
    { value: 'user.role_changed', label: 'User role changed' },
    { value: 'user.status_changed', label: 'User status changed' },
    { value: 'user.deleted', label: 'User deleted' },
  ],
  moderation: [
    { value: 'course.approved', label: 'Course approved' },
    { value: 'course.rejected', label: 'Course rejected' },
    { value: 'course.moderated', label: 'Course status changed' },
    { value: 'section.approved', label: 'Section approved' },
    { value: 'section.rejected', label: 'Section rejected' },
    { value: 'section.moderated', label: 'Section status changed' },
    { value: 'lecture.approved', label: 'Lecture approved' },
    { value: 'lecture.rejected', label: 'Lecture rejected' },
    { value: 'lecture.moderated', label: 'Lecture status changed' },
  ],
  content: [
    { value: 'course.created', label: 'Course created' },
    { value: 'course.updated', label: 'Course updated' },
    { value: 'course.deleted', label: 'Course deleted' },
    { value: 'course.submitted', label: 'Course submitted for review' },
    { value: 'section.created', label: 'Section created' },
    { value: 'section.updated', label: 'Section updated' },
    { value: 'section.deleted', label: 'Section deleted' },
    { value: 'section.submitted', label: 'Section submitted for review' },
    { value: 'lecture.created', label: 'Lecture created' },
    { value: 'lecture.updated', label: 'Lecture updated' },
    { value: 'lecture.deleted', label: 'Lecture deleted' },
    { value: 'lecture.submitted', label: 'Lecture submitted for review' },
    { value: 'lecture.media_uploaded', label: 'Lecture media uploaded' },
    { value: 'category.created', label: 'Category created' },
    { value: 'category.updated', label: 'Category updated' },
    { value: 'category.deleted', label: 'Category deleted' },
    { value: 'localization.created', label: 'Localization created' },
    { value: 'localization.updated', label: 'Localization updated' },
    { value: 'localization.deleted', label: 'Localization deleted' },
    { value: 'localization.restored', label: 'Localization restored' },
  ],
  money: [
    { value: 'coupon.created', label: 'Coupon created' },
    { value: 'coupon.updated', label: 'Coupon updated' },
    { value: 'coupon.deleted', label: 'Coupon deleted' },
    { value: 'coupon.restored', label: 'Coupon restored' },
    { value: 'bank_account.created', label: 'Bank account added' },
    { value: 'bank_account.updated', label: 'Bank account updated' },
    { value: 'bank_account.deleted', label: 'Bank account removed' },
    { value: 'payment.succeeded', label: 'Payment confirmed' },
    { value: 'payment.failed', label: 'Payment failed' },
    { value: 'order.status_changed', label: 'Order status changed' },
  ],
};

export async function listAuditEntries(
  filters: AuditFilters,
  page: number,
  signal?: AbortSignal,
) {
  return (
    await api.get<AuditPage>(ENDPOINTS.AUDIT.LIST, {
      params: { ...filters, page },
      signal,
    })
  ).data;
}

export async function getAuditEntry(id: string, signal?: AbortSignal) {
  return (await api.get<AuditEntry>(ENDPOINTS.AUDIT.DETAIL(id), { signal }))
    .data;
}

/** Render a recorded value for display; objects and arrays become JSON. */
export function formatAuditValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
