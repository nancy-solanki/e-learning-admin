import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getAdminCourse,
  patchAdminCourse,
  type CourseStatus,
} from '../../api/services/courses';
import { listAdminSections } from '../../api/services/sections';
import {
  listAdminLectures,
  patchAdminLecture,
  type AdminLecture,
  type LectureStatus,
} from '../../api/services/lectures';
import { apiErrorMessage } from '../../api/errors';
import { Button } from '../../components/ui/Button';
import { StatusModerationDialog } from '../../components/ui/StatusModerationDialog';
import { useAccessState } from '../../state/access';

const courseStatuses: CourseStatus[] = [
  'draft',
  'in-review',
  'approved',
  'published',
  'rejected',
];
const lectureStatuses: LectureStatus[] = [
  'draft',
  'in-review',
  'published',
  'rejected',
];
const label = (value: string) =>
  value === 'in-review' ? 'In review' : value[0].toUpperCase() + value.slice(1);
const statusTone = (status: string) => {
  switch (status) {
    case 'published':
      return 'bg-emerald-50 text-emerald-700 ring-emerald-600/15';
    case 'rejected':
      return 'bg-rose-50 text-rose-700 ring-rose-600/15';
    case 'in-review':
      return 'bg-amber-50 text-amber-700 ring-amber-600/15';
    default:
      return 'bg-slate-100 text-slate-600 ring-slate-500/10';
  }
};

export default function CourseReviewPage() {
  const { isAdmin } = useAccessState();
  const { courseId = '' } = useParams();
  const client = useQueryClient();
  const [activeLecture, setActiveLecture] = useState<string | null>(null);
  const [moderating, setModerating] = useState<'course' | AdminLecture | null>(
    null,
  );
  const course = useQuery({
    queryKey: ['admin-course', courseId],
    queryFn: () => getAdminCourse(courseId),
    enabled: !!courseId,
  });
  const sections = useQuery({
    queryKey: ['course-review-sections', courseId],
    queryFn: () => listAdminSections({ course: courseId, page: 1 }),
    enabled: !!courseId,
  });
  const lectures = useQuery({
    queryKey: ['course-review-lectures', courseId],
    queryFn: () => listAdminLectures({ course: courseId, page: 1 }),
    enabled: !!courseId,
  });
  const lectureRows = useMemo(
    () => lectures.data?.results ?? [],
    [lectures.data?.results],
  );
  const selectedLecture =
    lectureRows.find((item) => item.id === activeLecture) ?? lectureRows[0];
  const grouped = useMemo(
    () =>
      (sections.data?.results ?? [])
        .map((section) => ({
          section,
          lectures: lectureRows
            .filter((lecture) => lecture.section === section.id)
            .sort((a, b) => a.order - b.order),
        }))
        .sort((a, b) => a.section.order - b.section.order),
    [sections.data, lectureRows],
  );
  const update = useMutation({
    mutationFn: async ({
      target,
      status,
      reason,
    }: {
      target: 'course' | AdminLecture;
      status: string;
      reason: string;
    }) =>
      target === 'course'
        ? patchAdminCourse(courseId, status as CourseStatus, reason)
        : patchAdminLecture(target.id, status as LectureStatus, reason),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin-course', courseId] }),
        client.invalidateQueries({
          queryKey: ['course-review-lectures', courseId],
        }),
        client.invalidateQueries({ queryKey: ['admin-courses'] }),
        client.invalidateQueries({ queryKey: ['admin-content-list'] }),
      ]);
      setModerating(null);
    },
  });

  if (course.isPending)
    return (
      <p role="status" className="p-6">
        Loading course review…
      </p>
    );
  if (course.isError || !course.data)
    return (
      <div className="p-6">
        <p role="alert">
          {apiErrorMessage(course.error, 'Could not load this course.')}
        </p>
        <Button className="mt-3" onClick={() => void course.refetch()}>
          Retry
        </Button>
      </div>
    );
  const current =
    moderating === 'course' ? course.data.status : moderating?.status;
  const options = moderating === 'course' ? courseStatuses : lectureStatuses;
  return (
    <main className="mx-auto max-w-[1500px] p-5 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/courses"
            className="text-sm text-violet-700 hover:underline"
          >
            ← Courses
          </Link>
          <h1 className="mt-2 text-2xl font-bold">{course.data.title}</h1>
          <p className="mt-1 text-sm text-slate-500">Course content review</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm">
            {label(course.data.status)}
          </span>
          {isAdmin && (
            <Button
              onClick={() => {
                update.reset();
                setModerating('course');
              }}
            >
              Course status
            </Button>
          )}
        </div>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 md:p-6">
          <h2 className="mb-4 text-lg font-semibold">
            {selectedLecture?.title ?? 'Lecture preview'}
          </h2>
          {!selectedLecture ? (
            <p className="rounded-xl bg-slate-50 p-8 text-center text-slate-500">
              No lectures are available in this course.
            </p>
          ) : selectedLecture.lecture_type === 'video' ? (
            <video
              key={selectedLecture.id}
              className="aspect-video w-full rounded-xl bg-black"
              controls
              playsInline
              preload="metadata"
              poster={selectedLecture.thumbnail ?? undefined}
              src={
                selectedLecture.playback_url ??
                selectedLecture.source ??
                undefined
              }
            >
              <track kind="captions" />
            </video>
          ) : selectedLecture.document_content ? (
            <iframe
              key={selectedLecture.id}
              title={`${selectedLecture.title} document`}
              sandbox="allow-same-origin"
              srcDoc={selectedLecture.document_content}
              className="h-[70vh] min-h-[480px] w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : (
            <p className="rounded-xl bg-slate-50 p-8 text-center text-slate-500">
              Document content is not available.
            </p>
          )}
          {selectedLecture && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-sm text-slate-500">
                {label(selectedLecture.status)}
                {selectedLecture.reject_reason
                  ? ` · ${selectedLecture.reject_reason}`
                  : ''}
              </p>
              {isAdmin && (
                <Button
                  onClick={() => {
                    update.reset();
                    setModerating(selectedLecture);
                  }}
                >
                  Change lecture status
                </Button>
              )}
            </div>
          )}
          {selectedLecture?.description && (
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {selectedLecture.description}
            </p>
          )}
        </section>
        <aside className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-semibold tracking-tight text-slate-900">
                Curriculum
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Browse course lectures
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              {grouped.length} {grouped.length === 1 ? 'section' : 'sections'}
            </span>
          </div>
          {sections.isPending || lectures.isPending ? (
            <p role="status" className="p-5 text-sm text-slate-500">
              Loading curriculum…
            </p>
          ) : sections.isError || lectures.isError ? (
            <p
              role="alert"
              className="m-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700"
            >
              Could not load the curriculum.
            </p>
          ) : grouped.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">
              No sections in this course.
            </p>
          ) : (
            <div className="grid gap-3 p-3">
              {grouped.map(({ section, lectures: items }, index) => (
                <details
                  key={section.id}
                  open={index === 0}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors open:border-slate-300"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-violet-50 text-xs font-bold text-violet-700 ring-1 ring-violet-100">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate">{section.title}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2.5 text-xs font-medium text-slate-500">
                      <span className="rounded-full bg-slate-100 px-2 py-1">
                        {items.length}{' '}
                        {items.length === 1 ? 'lecture' : 'lectures'}
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-slate-400 transition-transform duration-200 group-open:rotate-180"
                      >
                        <svg
                          viewBox="0 0 20 20"
                          fill="none"
                          className="size-4"
                          aria-hidden="true"
                        >
                          <path
                            d="m5 7.5 5 5 5-5"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    </span>
                  </summary>
                  <div className="grid gap-1 border-t border-slate-100 bg-slate-50/50 p-2">
                    {items.length ? (
                      items.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setActiveLecture(item.id)}
                          aria-current={
                            selectedLecture?.id === item.id ? 'true' : undefined
                          }
                          className={`group/lecture flex w-full items-center gap-3 rounded-lg border px-3 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${selectedLecture?.id === item.id ? 'border-violet-200 bg-violet-50/80 text-violet-900 shadow-sm' : 'border-transparent bg-white text-slate-800 hover:border-slate-200 hover:bg-white hover:shadow-sm'}`}
                        >
                          <span
                            className={`grid size-8 shrink-0 place-items-center rounded-lg ${selectedLecture?.id === item.id ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-500 group-hover/lecture:bg-violet-50 group-hover/lecture:text-violet-700'}`}
                          >
                            {item.lecture_type === 'video' ? (
                              <svg
                                viewBox="0 0 20 20"
                                fill="none"
                                className="size-4"
                                aria-label="Video"
                              >
                                <path
                                  d="M6 4.75c0-.58.63-.94 1.13-.64l8.18 4.9a1.16 1.16 0 0 1 0 1.98l-8.18 4.9A.75.75 0 0 1 6 15.25V4.75Z"
                                  fill="currentColor"
                                />
                              </svg>
                            ) : (
                              <svg
                                viewBox="0 0 20 20"
                                fill="none"
                                className="size-4"
                                aria-label="Document"
                              >
                                <path
                                  d="M5.75 2.75h5.5l3 3v11.5H5.75V2.75Z"
                                  stroke="currentColor"
                                  strokeWidth="1.4"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M11 3v3h3M8 10h4M8 13h4"
                                  stroke="currentColor"
                                  strokeWidth="1.4"
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium leading-5">
                              {item.title}
                            </span>
                            <span className="mt-1.5 inline-flex items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold leading-4 ring-1 ring-inset ${statusTone(item.status)}`}
                              >
                                {label(item.status)}
                              </span>
                            </span>
                          </span>
                          {selectedLecture?.id === item.id && (
                            <span
                              className="size-1.5 shrink-0 rounded-full bg-violet-600"
                              aria-label="Currently playing"
                            />
                          )}
                        </button>
                      ))
                    ) : (
                      <p className="rounded-lg px-3 py-4 text-center text-xs text-slate-400">
                        No lectures in this section yet.
                      </p>
                    )}
                  </div>
                </details>
              ))}
            </div>
          )}
        </aside>
      </div>
      {isAdmin && moderating && current && (
        <StatusModerationDialog
          currentStatus={current}
          statuses={options.map((value) => ({ value, label: label(value) }))}
          rejectionReason
          requireRejectionReason
          pending={update.isPending}
          error={
            update.isError
              ? apiErrorMessage(update.error, 'Could not update status.')
              : null
          }
          onCancel={() => setModerating(null)}
          onConfirm={(status, reason) =>
            update.mutate({ target: moderating, status, reason })
          }
        />
      )}
    </main>
  );
}
