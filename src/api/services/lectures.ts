import axios from 'axios';
import { api } from '../axios';
import { ENDPOINTS } from '../endpoints';
import { withIdempotencyRetry } from '../idempotency';

export type LectureStatus = 'published' | 'in-review' | 'draft' | 'rejected';
export type LectureType = 'video' | 'document';

export interface AdminLecture {
  id: string;
  instructor: string;
  course: string;
  section: string;
  created_at: string | null;
  updated_at: string | null;
  deleted_at: string | null;
  title: string;
  slug: string | null;
  description: string;
  status: LectureStatus;
  reject_reason: string | null;
  order: number;
  lecture_type: LectureType;
  is_preview: boolean;
  source: string | null;
  playback_url?: string | null;
  thumbnail: string | null;
  resources: unknown | null;
  document_content?: string | null;
}

export interface InstructorLecturePayload {
  title: string;
  description: string;
  lecture_type: LectureType;
  is_preview: boolean;
  order: number;
  course: string;
  section: string;
  document_content?: string;
  resources?: LectureResource[];
  source?: string | null;
  thumbnail?: File | null;
}

export interface MultipartUploadSession {
  key: string;
  upload_id: string;
  part_size: number;
}

export interface LectureResource {
  key: string;
  name: string;
  content_type: string;
  size: number;
}

export interface MultipartPart {
  ETag: string;
  PartNumber: number;
}

const multipartEndpoint = ENDPOINTS.LECTURE.MULTIPART_UPLOAD;
const s3Transport = axios.create({ timeout: 0 });

export async function startLectureVideoUpload(
  file: File,
  kind: 'video' | 'resource' = 'video',
) {
  const payload = {
    filename: file.name,
    content_type: file.type || 'application/octet-stream',
    size: file.size,
    kind,
  };
  return withIdempotencyRetry(
    async (key) =>
      (
        await api.post<MultipartUploadSession>(multipartEndpoint, payload, {
          headers: { 'Idempotency-Key': key },
        })
      ).data,
  );
}

export async function getLectureVideoPartUrl(
  session: MultipartUploadSession,
  part_number: number,
): Promise<string> {
  const { data } = await api.put<{
    url?: string;
    presigned_url?: string;
    upload_url?: string;
  }>(multipartEndpoint, {
    key: session.key,
    upload_id: session.upload_id,
    part_number,
  });
  const url = data.url ?? data.presigned_url ?? data.upload_url;
  if (!url) throw new Error('The server did not return a presigned part URL.');
  return url;
}

export async function putLectureVideoPart(
  url: string,
  chunk: Blob,
  signal?: AbortSignal,
) {
  const response = await s3Transport.put(url, chunk, {
    // S3 must see the raw bytes and return ETag to browser JS (via bucket CORS).
    transformRequest: [(body) => body],
    signal,
  });
  const etag = response.headers.etag;
  if (!etag) throw new Error('S3 did not return an ETag for this part.');
  return etag;
}

export async function completeLectureVideoUpload(
  session: MultipartUploadSession,
  parts: MultipartPart[],
) {
  await api.patch(multipartEndpoint, {
    key: session.key,
    upload_id: session.upload_id,
    parts,
  });
  return session.key;
}

export async function abortLectureVideoUpload(session: MultipartUploadSession) {
  await api.delete(multipartEndpoint, {
    data: { key: session.key, upload_id: session.upload_id },
  });
}

export async function getLectureResourceDownloadUrl(
  key: string,
): Promise<string> {
  const { data } = await api.get<{ url: string }>(
    ENDPOINTS.LECTURE.RESOURCE_DOWNLOAD_URL,
    { params: { key } },
  );
  return data.url;
}

export type InstructorLectureChanges = Partial<InstructorLecturePayload>;

export interface AdminLectureFilters {
  page?: number | 'last';
  search?: string;
  course?: string;
  course_slug?: string;
  section?: string;
  section_slug?: string;
  instructor?: string;
  status?: LectureStatus;
  lecture_type?: LectureType;
  is_preview?: boolean;
  ordering?: string;
}

export interface AdminLecturePage {
  count: number;
  next: string | null;
  previous: string | null;
  results: AdminLecture[];
}

export async function listAdminLectures(
  filters: AdminLectureFilters = {},
  signal?: AbortSignal,
): Promise<AdminLecturePage> {
  return (
    await api.get<AdminLecturePage>(ENDPOINTS.LECTURE.ADMIN_LIST, {
      params: filters,
      signal,
    })
  ).data;
}

export async function getAdminLecture(id: string): Promise<AdminLecture> {
  return (await api.get<AdminLecture>(ENDPOINTS.LECTURE.ADMIN_DETAIL(id))).data;
}

export async function submitInstructorLecture(
  id: string,
): Promise<{ message: string; status: 'in-review' }> {
  return (await api.post(ENDPOINTS.LECTURE.SUBMIT(id))).data;
}

export async function createInstructorLecture(
  payload: InstructorLecturePayload,
): Promise<AdminLecture> {
  const body = lectureRequestBody(payload);
  return withIdempotencyRetry(
    async (key) =>
      (
        await api.post<AdminLecture>(ENDPOINTS.LECTURE.ADMIN_LIST, body, {
          headers: { 'Idempotency-Key': key },
        })
      ).data,
  );
}

export async function updateInstructorLecture(
  id: string,
  payload: InstructorLecturePayload,
): Promise<AdminLecture> {
  const body = lectureRequestBody(payload);
  return withIdempotencyRetry(
    async (key) =>
      (
        await api.put<AdminLecture>(ENDPOINTS.LECTURE.ADMIN_DETAIL(id), body, {
          headers: { 'Idempotency-Key': key },
        })
      ).data,
  );
}

export async function patchInstructorLecture(
  id: string,
  payload: InstructorLectureChanges,
): Promise<AdminLecture> {
  const body = lectureRequestBody(payload);
  return withIdempotencyRetry(
    async (key) =>
      (
        await api.patch<AdminLecture>(
          ENDPOINTS.LECTURE.ADMIN_DETAIL(id),
          body,
          {
            headers: { 'Idempotency-Key': key },
          },
        )
      ).data,
  );
}

export async function deleteInstructorLecture(
  id: string,
): Promise<{ message: string }> {
  return (
    await api.delete<{ message: string }>(ENDPOINTS.LECTURE.ADMIN_DETAIL(id))
  ).data;
}

export async function patchAdminLecture(
  id: string,
  status: LectureStatus,
  rejectReason?: string,
): Promise<AdminLecture> {
  const body: { status: LectureStatus; reject_reason?: string } = { status };
  if (status === 'rejected' && rejectReason?.trim()) {
    body.reject_reason = rejectReason.trim();
  }
  return withIdempotencyRetry(
    async (key) =>
      (
        await api.patch<AdminLecture>(
          ENDPOINTS.LECTURE.ADMIN_DETAIL(id),
          body,
          {
            headers: { 'Idempotency-Key': key },
          },
        )
      ).data,
  );
}

function lectureRequestBody(
  payload: InstructorLectureChanges,
): InstructorLectureChanges | FormData {
  const files = [payload.thumbnail].filter(
    (value): value is File => value instanceof File,
  );
  if (!files.length) return payload;

  const body = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    if (value === null) body.append(key, '');
    else if (value instanceof File) body.append(key, value);
    else if (typeof value === 'boolean' || typeof value === 'number')
      body.append(key, String(value));
    else if (Array.isArray(value)) body.append(key, JSON.stringify(value));
    else body.append(key, value);
  }
  return body;
}
