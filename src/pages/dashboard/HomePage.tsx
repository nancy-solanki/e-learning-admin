import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getWalletOverview } from '../../api/services/wallet';
import { useAccessState } from '../../state/access';
import { useInstructorDashboard } from '../../state/dashboard';
import type { DashboardCourse } from '../../api/services/dashboard';
import type { DashboardPeriod } from '../../api/services/dashboard';
import { useAdminDashboard } from '../../state/dashboard';
import { formatMoney } from '../../lib/money';

const number = new Intl.NumberFormat();

function last30Days() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 29);
  const utcDate = (date: Date) => date.toISOString().slice(0, 10);
  return { start: utcDate(start), end: utcDate(end) };
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <article className="group relative overflow-hidden rounded-2xl border border-white bg-white p-5 shadow-[0_8px_28px_rgba(35,31,73,0.045)] ring-1 ring-[#ebe9f4]/80 transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(35,31,73,0.09)]">
      <span className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#8b7cf6] via-[#7054d8] to-[#b3a8ff] opacity-70 transition group-hover:opacity-100" />
      <p className="text-[13px] font-semibold text-[#778198]">{label}</p>
      <p className="mt-3 font-display text-3xl font-bold tracking-tight text-[#25243a]">
        {value}
      </p>
      <p className="mt-2 text-xs text-[#9299aa]">{hint}</p>
    </article>
  );
}

function CourseRow({ course }: { course: DashboardCourse }) {
  const status = course.status.replace('-', ' ');
  return (
    <Link
      to={`/courses/${encodeURIComponent(course.id)}/edit`}
      className="flex items-center gap-4 rounded-xl p-3 transition hover:bg-[#f5f3fc] focus-visible:outline-2 focus-visible:outline-brand"
    >
      {course.thumbnail_url ? (
        <img
          src={course.thumbnail_url}
          alt=""
          className="h-14 w-20 rounded-lg object-cover"
        />
      ) : (
        <div className="grid h-14 w-20 place-items-center rounded-lg bg-[#f0edff] text-xs font-bold text-[#7054d8]">
          Course
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#29283d]">
          {course.title}
        </p>
        <p className="mt-1 text-xs capitalize text-[#8b92a5]">{status}</p>
      </div>
      <div className="text-right">
        <p className="text-sm font-semibold text-[#39374d]">
          {number.format(course.student_count)}
        </p>
        <p className="mt-1 text-xs text-[#8b92a5]">students</p>
      </div>
      <div className="hidden min-w-14 text-right sm:block">
        <p className="text-sm font-semibold text-[#39374d]">
          {course.average_rating?.toFixed(1) ?? '—'}
        </p>
        <p className="mt-1 text-xs text-[#8b92a5]">rating</p>
      </div>
    </Link>
  );
}

const periodLabels: Record<DashboardPeriod, string> = {
  daily: 'Last 30 days',
  monthly: 'Last 12 months',
  yearly: 'Last 5 years',
};

function chartDate(date: string, period: DashboardPeriod) {
  if (period === 'yearly') return date;
  if (period === 'monthly') {
    const [year, month] = date.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
      month: 'short',
      year: '2-digit',
    });
  }
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function safeMoney(value: number, currency: string) {
  if (!Number.isFinite(value)) return '';
  return formatMoney(value.toFixed(2), currency);
}

function TrendChart({
  values,
  color,
  formatValue,
  label,
  integer = false,
  period,
}: {
  values: { date: string; value: number }[];
  color: string;
  formatValue: (value: number) => string;
  label: string;
  integer?: boolean;
  period: DashboardPeriod;
}) {
  const gradientId = `chart-fill-${color.slice(1)}`;
  const chartValues = values.map((item) => ({
    ...item,
    dateLabel: chartDate(item.date, period),
  }));
  return (
    <div role="img" aria-label={label} className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartValues}
          margin={{ top: 12, right: 22, bottom: 4, left: 12 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.16} />
              <stop offset="100%" stopColor={color} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="#e9e8f2"
            strokeDasharray="4 5"
            vertical={false}
          />
          <XAxis
            dataKey="dateLabel"
            tick={{ fill: '#969caf', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            minTickGap={22}
            tickMargin={10}
          />
          <YAxis
            width={78}
            tick={{ fill: '#969caf', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            tickCount={3}
            allowDecimals={!integer}
            domain={[0, (max: number) => max || 1]}
            tickFormatter={(value: number) => formatValue(value)}
          />
          <Tooltip
            formatter={(value) => formatValue(Number(value))}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.date ?? ''}
            contentStyle={{
              borderRadius: 10,
              borderColor: '#e7e7f0',
              fontSize: 12,
            }}
          />
          <Area
            type="linear"
            dataKey="value"
            stroke={color}
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4, fill: '#fff', stroke: color, strokeWidth: 2 }}
            dot={{ r: 3, fill: '#fff', stroke: color, strokeWidth: 1.5 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function InstructorHome() {
  const [period, setPeriod] = useState<DashboardPeriod>('daily');
  const dashboard = useInstructorDashboard(period);
  const { data: user } = useAccessState();
  const range = last30Days();
  const walletOverview = useQuery({
    queryKey: ['wallet-overview', user?.id, range.start, range.end],
    queryFn: ({ signal }) => getWalletOverview(range, signal),
  });
  const data = dashboard.data;
  const currency = data?.currency || walletOverview.data?.currency;
  const firstName = data?.instructor.first_name?.trim();

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-[#777f96]">
            Instructor workspace
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {firstName ? `Welcome back, ${firstName}` : 'Instructor dashboard'}
          </h1>
          <p className="mt-2 text-sm text-[#8792a8]">
            Track your courses, students, and learner feedback.
          </p>
        </div>
        <Link
          to="/courses/create"
          className="rounded-lg bg-[#7054d8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5940b9]"
        >
          Create a course
        </Link>
      </div>

      {dashboard.isPending ? (
        <div
          role="status"
          className="rounded-2xl border border-[#ececf4] bg-white p-8 text-sm text-[#7b8498]"
        >
          Loading your instructor overview…
        </div>
      ) : dashboard.isError ? (
        <div className="rounded-2xl border border-rose-100 bg-white p-6">
          <p role="alert" className="text-sm text-rose-700">
            Unable to load your dashboard. Please try again.
          </p>
          <button
            type="button"
            onClick={() => void dashboard.refetch()}
            className="mt-3 text-sm font-semibold text-[#7054d8]"
          >
            Retry
          </button>
        </div>
      ) : data ? (
        <>
          <section
            aria-label="Instructor metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Metric
              label="Published courses"
              value={number.format(data.metrics.published_courses)}
              hint="Courses available to learners"
            />
            <Metric
              label="Total students"
              value={number.format(data.metrics.total_students)}
              hint="Across all your courses"
            />
            <Metric
              label="Average rating"
              value={data.metrics.average_rating?.toFixed(1) ?? '—'}
              hint="Average learner rating"
            />
            <Metric
              label="New students"
              value={number.format(data.metrics.new_students_30d)}
              hint="Enrolled in the last 30 days"
            />
          </section>

          <section aria-label="Performance charts" className="mt-6 grid gap-6">
            <div className="flex justify-end">
              <div
                role="group"
                aria-label="Chart time range"
                className="inline-flex rounded-lg border border-[#e7e7f0] bg-white p-1"
              >
                {(['daily', 'monthly', 'yearly'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={period === option}
                    onClick={() => setPeriod(option)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${period === option ? 'bg-[#7054d8] text-white' : 'text-[#777f96] hover:bg-[#f5f3fc]'}`}
                  >
                    {option}
                  </button>
                ))}
                <span role="status" className="sr-only" aria-live="polite">
                  {dashboard.isFetching ? `Loading ${period} chart data` : ''}
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-[#e7e7f0] bg-white p-6">
              <div className="mb-3">
                <h2 className="font-bold text-[#29283d]">Student enrollment</h2>
                <p className="mt-1 text-xs text-[#9299aa]">
                  New students · {periodLabels[period]}
                </p>
              </div>
              {dashboard.isFetching && dashboard.isPlaceholderData ? (
                <p
                  role="status"
                  className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]"
                >
                  Updating chart…
                </p>
              ) : data.enrollment_trend.length ? (
                <TrendChart
                  values={data.enrollment_trend.map((item) => ({
                    date: item.date,
                    value: item.count,
                  }))}
                  color="#7054d8"
                  formatValue={(value) => number.format(value)}
                  label="Daily student enrollments over the last 30 days"
                  integer
                  period={period}
                />
              ) : (
                <p className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]">
                  No enrollment activity in this period.
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-[#e7e7f0] bg-white p-6">
              <div className="mb-3">
                <h2 className="font-bold text-[#29283d]">Course earnings</h2>
                <p className="mt-1 text-xs text-[#9299aa]">
                  {periodLabels[period]} · wallet currency
                </p>
              </div>
              {dashboard.isFetching && dashboard.isPlaceholderData ? (
                <p
                  role="status"
                  className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]"
                >
                  Updating chart…
                </p>
              ) : data.course_earnings.length && currency ? (
                <>
                  <div className="mb-1 flex justify-end">
                    <p className="text-sm font-bold text-[#29283d]">
                      {formatMoney(
                        data.course_earnings
                          .reduce(
                            (total, item) => total + Number(item.amount),
                            0,
                          )
                          .toFixed(2),
                        currency,
                      )}
                    </p>
                  </div>
                  <TrendChart
                    values={data.course_earnings.map((item) => ({
                      date: item.date,
                      value: Number(item.amount),
                    }))}
                    color="#21a67a"
                    formatValue={(value) => safeMoney(value, currency!)}
                    label="Daily course earnings over the last 30 days"
                    period={period}
                  />
                </>
              ) : data.course_earnings.length && walletOverview.isPending ? (
                <p
                  role="status"
                  className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]"
                >
                  Loading wallet currency…
                </p>
              ) : data.course_earnings.length && walletOverview.isError ? (
                <div className="flex h-[220px] flex-col items-center justify-center text-center">
                  <p className="text-sm text-[#7f879b]">
                    Wallet currency is unavailable.
                  </p>
                  <button
                    type="button"
                    onClick={() => void walletOverview.refetch()}
                    className="mt-2 text-sm font-semibold text-[#7054d8]"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <p className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]">
                  No earnings in this period.
                </p>
              )}
            </div>
          </section>

          <section className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-[#ececf4] bg-white p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-[#29283d]">Your courses</h2>
                  <p className="mt-1 text-xs text-[#9299aa]">
                    Most recently updated courses
                  </p>
                </div>
                <Link
                  to="/courses"
                  className="text-xs font-semibold text-[#7054d8]"
                >
                  View all
                </Link>
              </div>
              {data.top_courses.length ? (
                <div className="divide-y divide-[#f0f0f5]">
                  {data.top_courses.map((course) => (
                    <CourseRow key={course.id} course={course} />
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-[#faf9fd] p-5 text-sm text-[#7f879b]">
                  You haven’t created a course yet. Start with your first
                  course.
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-[#ececf4] bg-white p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-[#29283d]">Recent ratings</h2>
                  <p className="mt-1 text-xs text-[#9299aa]">
                    Latest feedback from your students
                  </p>
                </div>
                <Link
                  to="/ratings"
                  className="text-xs font-semibold text-[#7054d8]"
                >
                  View all
                </Link>
              </div>
              {data.recent_ratings.length ? (
                <div className="space-y-3">
                  {data.recent_ratings.map((rating) => (
                    <article
                      key={rating.id}
                      className="rounded-xl bg-[#faf9fd] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[#37364b]">
                          {rating.student_name}
                        </p>
                        <span className="shrink-0 text-xs font-semibold text-amber-600">
                          ★ {rating.rating.toFixed(1)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-[#8b92a5]">
                        {rating.course_title}
                      </p>
                      {rating.comment && (
                        <p className="mt-3 line-clamp-2 text-sm leading-6 text-[#656d80]">
                          {rating.comment}
                        </p>
                      )}
                      <time
                        dateTime={rating.created_at}
                        className="mt-2 block text-[11px] text-[#a0a6b4]"
                      >
                        {new Date(rating.created_at).toLocaleDateString()}
                      </time>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl bg-[#faf9fd] p-5 text-sm text-[#7f879b]">
                  No ratings yet. Student feedback will appear here.
                </p>
              )}
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

function AdminHome() {
  const [period, setPeriod] = useState<DashboardPeriod>('daily');
  const dashboard = useAdminDashboard(period);
  const { data } = dashboard;
  const metrics = data?.metrics;
  const currency = data?.currency || 'INR';
  const cards = metrics
    ? [
        [
          'Total users',
          number.format(metrics.total_users),
          'All registered accounts',
        ],
        [
          'Active learners',
          number.format(metrics.active_learners),
          'Learner accounts in good standing',
        ],
        [
          'Instructors',
          number.format(metrics.instructors),
          'Instructor accounts',
        ],
        [
          'Published courses',
          number.format(metrics.published_courses),
          `${number.format(metrics.total_courses)} courses total`,
        ],
        [
          'Enrollments',
          number.format(metrics.total_enrollments),
          `${number.format(metrics.enrollments_30d)} in the last 30 days`,
        ],
        ['Orders', number.format(metrics.orders_30d), 'In the last 30 days'],
        [
          'Gross revenue',
          formatMoney(metrics.gross_revenue, currency),
          'Successful paid orders',
        ],
      ]
    : [];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#25243a] sm:text-3xl">
            Admin dashboard
          </h1>
          <p className="mt-1.5 text-sm text-[#8792a8]">
            Platform activity and performance at a glance.
          </p>
        </div>
        <p className="inline-flex items-center gap-2 rounded-full border border-[#e7e4f1] bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#696482] shadow-sm">
          <span className="size-1.5 rounded-full bg-emerald-500" /> Live
          platform data
        </p>
      </div>
      {dashboard.isPending ? (
        <div
          role="status"
          className="rounded-2xl border border-[#ececf4] bg-white p-8 text-sm text-[#7b8498]"
        >
          Loading platform overview…
        </div>
      ) : dashboard.isError ? (
        <div className="rounded-2xl border border-rose-100 bg-white p-6">
          <p role="alert" className="text-sm text-rose-700">
            Unable to load the admin dashboard. Please try again.
          </p>
          <button
            type="button"
            onClick={() => void dashboard.refetch()}
            className="mt-3 text-sm font-semibold text-[#7054d8]"
          >
            Retry
          </button>
        </div>
      ) : data ? (
        <>
          <section
            aria-label="Platform metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            {cards.map(([label, value, hint]) => (
              <Metric key={label} label={label} value={value} hint={hint} />
            ))}
          </section>
          <section
            aria-label="Platform trends"
            className="mt-6 grid gap-6 xl:grid-cols-2"
          >
            <div className="rounded-2xl border border-white bg-white p-6 shadow-[0_10px_30px_rgba(35,31,73,0.05)] ring-1 ring-[#ebe9f4]/80">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-[#29283d]">Enrollments</h2>
                  <p className="mt-1 text-xs text-[#9299aa]">
                    New enrollments · {periodLabels[period]}
                  </p>
                </div>
                <PeriodPicker period={period} setPeriod={setPeriod} />
              </div>
              {dashboard.isFetching && dashboard.isPlaceholderData ? (
                <p
                  role="status"
                  className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]"
                >
                  Updating dashboard…
                </p>
              ) : data.enrollment_trend.length ? (
                <TrendChart
                  values={data.enrollment_trend.map(({ date, count }) => ({
                    date,
                    value: count,
                  }))}
                  color="#7054d8"
                  formatValue={(value) => number.format(value)}
                  label="Platform enrollments"
                  integer
                  period={period}
                />
              ) : (
                <p className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]">
                  No enrollment activity in this period.
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-white bg-white p-6 shadow-[0_10px_30px_rgba(35,31,73,0.05)] ring-1 ring-[#ebe9f4]/80">
              <div className="mb-3">
                <h2 className="font-bold text-[#29283d]">Revenue</h2>
                <p className="mt-1 text-xs text-[#9299aa]">
                  Successful paid orders · {periodLabels[period]}
                </p>
              </div>
              {dashboard.isFetching && dashboard.isPlaceholderData ? (
                <p
                  role="status"
                  className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]"
                >
                  Updating dashboard…
                </p>
              ) : data.revenue_trend.length ? (
                <TrendChart
                  values={data.revenue_trend.map(({ date, amount }) => ({
                    date,
                    value: Number(amount),
                  }))}
                  color="#21a67a"
                  formatValue={(value) => safeMoney(value, currency)}
                  label="Platform revenue"
                  period={period}
                />
              ) : (
                <p className="flex h-[220px] items-center justify-center text-sm text-[#7f879b]">
                  No revenue in this period.
                </p>
              )}
            </div>
          </section>
          <section className="mt-6 grid items-stretch gap-5 xl:grid-cols-2">
            <div className="rounded-2xl border border-white bg-white p-5 shadow-[0_10px_30px_rgba(35,31,73,0.05)] ring-1 ring-[#ebe9f4]/80 sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8b84a7]">
                    Catalog
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#29283d]">
                    Course status
                  </h2>
                  <p className="mt-1 text-xs text-[#9299aa]">
                    Distribution across publishing stages
                  </p>
                </div>
                <Link
                  to="/courses"
                  className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-[#7054d8] transition hover:bg-[#f4f1ff] focus-visible:outline-2 focus-visible:outline-brand"
                >
                  All courses <span aria-hidden="true">↗</span>
                </Link>
              </div>
              {data.course_status_counts.length ? (
                <ul className="space-y-4">
                  {data.course_status_counts.map(({ status, count }) => {
                    const total = data.course_status_counts.reduce(
                      (sum, item) => sum + item.count,
                      0,
                    );
                    const share = total ? (count / total) * 100 : 0;
                    const tone =
                      status === 'published'
                        ? 'bg-emerald-500'
                        : status === 'rejected'
                          ? 'bg-rose-400'
                          : status.includes('review')
                            ? 'bg-amber-400'
                            : 'bg-violet-400';
                    return (
                      <li key={status} className="group">
                        <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2.5 capitalize text-[#555d72]">
                            <span className={`size-2 rounded-full ${tone}`} />
                            <span className="truncate">
                              {status.replaceAll('-', ' ')}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-baseline gap-2">
                            <strong className="font-display text-sm text-[#29283d]">
                              {number.format(count)}
                            </strong>
                            <span className="w-9 text-right text-[11px] tabular-nums text-[#9ba1b0]">
                              {Math.round(share)}%
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#f0eff5]">
                          <div
                            className={`h-full rounded-full ${tone} transition-[width] duration-500`}
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed border-[#e7e4f1] bg-[#faf9fd] px-4 py-8 text-center text-sm text-[#7f879b]">
                  No courses have been created yet.
                </p>
              )}
              {data.course_status_counts.length > 0 && (
                <p className="mt-5 border-t border-[#f0eff5] pt-3 text-xs text-[#9299aa]">
                  {number.format(
                    data.course_status_counts.reduce(
                      (sum, item) => sum + item.count,
                      0,
                    ),
                  )}{' '}
                  courses across all stages
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-white bg-white p-5 shadow-[0_10px_30px_rgba(35,31,73,0.05)] ring-1 ring-[#ebe9f4]/80 sm:p-6">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8b84a7]">
                    Sales activity
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-[#29283d]">
                    Recent orders
                  </h2>
                  <p className="mt-1 text-xs text-[#9299aa]">
                    Latest purchases across the platform
                  </p>
                </div>
                <Link
                  to="/orders"
                  className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-[#7054d8] transition hover:bg-[#f4f1ff] focus-visible:outline-2 focus-visible:outline-brand"
                >
                  All orders <span aria-hidden="true">↗</span>
                </Link>
              </div>
              {data.recent_orders.length ? (
                <div className="divide-y divide-[#f1f0f6]">
                  {data.recent_orders.map((order) => {
                    const statusTone =
                      order.status === 'success'
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/10'
                        : order.status === 'pending'
                          ? 'bg-amber-50 text-amber-700 ring-amber-600/10'
                          : 'bg-slate-100 text-slate-600 ring-slate-500/10';
                    return (
                      <Link
                        key={order.id}
                        to={`/orders?order=${encodeURIComponent(order.id)}`}
                        className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3.5 transition hover:bg-[#faf9fd] focus-visible:outline-2 focus-visible:outline-brand"
                      >
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f2efff] text-[11px] font-bold text-[#7054d8]">
                          #
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-bold text-[#37364b]">
                            {order.course_title || 'Course unavailable'}
                          </span>
                          <span className="mt-1 block truncate text-xs text-[#8b92a5]">
                            {order.user_name}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1.5">
                          <span className="text-[13px] font-bold tabular-nums text-[#39374d]">
                            {order.is_free
                              ? 'Free'
                              : formatMoney(order.total_paid, currency)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ring-1 ring-inset ${statusTone}`}
                          >
                            {order.status}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-[#e7e4f1] bg-[#faf9fd] px-4 py-8 text-center text-sm text-[#7f879b]">
                  No orders yet.
                </p>
              )}
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

function PeriodPicker({
  period,
  setPeriod,
}: {
  period: DashboardPeriod;
  setPeriod: (period: DashboardPeriod) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Chart time range"
      className="inline-flex rounded-lg border border-[#e7e7f0] bg-white p-1"
    >
      {(['daily', 'monthly', 'yearly'] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={period === option}
          onClick={() => setPeriod(option)}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${period === option ? 'bg-[#7054d8] text-white' : 'text-[#777f96] hover:bg-[#f5f3fc]'}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export default function HomePage() {
  const { isInstructor, isAdmin, data: user } = useAccessState();
  if (isInstructor) return <InstructorHome />;
  if (isAdmin) return <AdminHome />;
  return (
    <>
      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-[#777f96]">
          Your workspace
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Welcome{user?.first_name ? `, ${user.first_name}` : ''} to your
          dashboard
        </h1>
        <p className="mt-3 text-sm text-[#8792a8]">
          Everything you need to manage your learning community, in one place.
        </p>
      </div>
      <section className="relative overflow-hidden rounded-[24px] border border-[#e9e8f6] bg-white p-8 sm:p-12">
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-[#f4f1ff]" />
        <div className="relative max-w-xl">
          <div className="mb-7 grid h-16 w-16 place-items-center rounded-2xl bg-[#efebff]">
            <img src="/icons/favicon.svg" alt="" className="h-10 w-10" />
          </div>
          <span className="rounded-full bg-[#efecff] px-3 py-1 text-xs font-semibold text-[#6c55ff]">
            Learninfy administration
          </span>
          <h2 className="mt-5 text-2xl font-bold tracking-tight sm:text-3xl">
            A little organization.
            <br />A lot of possibility.
          </h2>
          <p className="mt-4 text-sm leading-7 text-[#8792a8]">
            Manage your learning community from one place. Use the navigation to
            review courses, learners, and platform activity.
          </p>
        </div>
      </section>
    </>
  );
}
