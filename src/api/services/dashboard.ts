import { api } from '../axios';
import { ENDPOINTS } from '../endpoints';

export type DashboardCourse = {
  id: string;
  title: string;
  slug: string;
  thumbnail_url: string | null;
  status: 'published' | 'in-review' | 'approved' | 'draft' | 'rejected';
  student_count: number;
  average_rating: number | null;
  updated_at: string | null;
};

export type DashboardRating = {
  id: string;
  course_title: string;
  student_name: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

export type DashboardPeriod = 'daily' | 'monthly' | 'yearly';

export type AdminDashboard = {
  metrics: {
    total_users: number;
    active_learners: number;
    instructors: number;
    total_courses: number;
    published_courses: number;
    total_enrollments: number;
    enrollments_30d: number;
    gross_revenue: string;
    orders_30d: number;
  };
  currency: string;
  enrollment_trend: { date: string; count: number }[];
  revenue_trend: { date: string; amount: string }[];
  course_status_counts: { status: string; count: number }[];
  recent_orders: {
    id: string;
    user_name: string;
    course_title: string | null;
    status: string;
    is_free: boolean;
    total_paid: string;
    created_at: string;
  }[];
};

export type InstructorDashboard = {
  instructor: { first_name: string };
  metrics: {
    published_courses: number;
    total_students: number;
    average_rating: number | null;
    new_students_30d: number;
  };
  enrollment_trend: { date: string; count: number }[];
  course_earnings: { date: string; amount: string }[];
  currency?: string | null;
  top_courses: DashboardCourse[];
  recent_ratings: DashboardRating[];
};

export async function getInstructorDashboard(
  period: DashboardPeriod,
  signal?: AbortSignal,
) {
  return (
    await api.get<InstructorDashboard>(ENDPOINTS.DASHBOARD.INSTRUCTOR, {
      params: { period },
      signal,
    })
  ).data;
}

export async function getAdminDashboard(
  period: DashboardPeriod,
  signal?: AbortSignal,
) {
  return (
    await api.get<AdminDashboard>(ENDPOINTS.DASHBOARD.ADMIN, {
      params: { period },
      signal,
    })
  ).data;
}
