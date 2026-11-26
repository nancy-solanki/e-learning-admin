import {
  createInstructorLecture,
  deleteInstructorLecture as deleteLecture,
  patchInstructorLecture,
  type InstructorLecturePayload,
} from './lectures';
import { patchInstructorSection } from './sections';

/** Each PATCH is retryable if an earlier save stopped partway through. */
export async function saveCurriculumOrder(
  kind: 'sections' | 'lectures',
  ids: string[],
) {
  for (const [index, id] of ids.entries()) {
    if (kind === 'lectures')
      await patchInstructorLecture(id, { order: index + 1 });
    else await patchInstructorSection(id, { order: index + 1 });
  }
}

export async function saveInstructorLecture(data: FormData, id?: string) {
  const rawType = data.get('lecture_type');
  if (rawType !== 'video' && rawType !== 'document')
    throw new Error('Invalid lecture type.');
  const order = Number(data.get('order'));
  if (!Number.isInteger(order) || order < 1)
    throw new Error('Lecture order must be a positive number.');
  const payload: InstructorLecturePayload = {
    title: String(data.get('title') ?? ''),
    description: String(data.get('description') ?? ''),
    lecture_type: rawType,
    is_preview: data.get('is_preview') === 'true',
    order,
    course: String(data.get('course') ?? ''),
    section: String(data.get('section') ?? ''),
    resources: parseResources(String(data.get('resources') ?? '[]')),
  };
  const content = String(data.get('document_content') ?? '');
  if (content) payload.document_content = content;
  const source = data.get('source');
  if (typeof source === 'string' && source) payload.source = source;
  const thumbnail = data.get('thumbnail');
  if (thumbnail instanceof File && thumbnail.size > 0)
    payload.thumbnail = thumbnail;
  if (!id) return createInstructorLecture(payload);
  return patchInstructorLecture(id, payload);
}

function parseResources(
  value: string,
): NonNullable<InstructorLecturePayload['resources']> {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (
        item,
      ): item is NonNullable<InstructorLecturePayload['resources']>[number] =>
        !!item &&
        typeof item === 'object' &&
        typeof item.key === 'string' &&
        typeof item.name === 'string' &&
        typeof item.content_type === 'string' &&
        typeof item.size === 'number',
    );
  } catch {
    return [];
  }
}

export async function deleteInstructorLecture(id: string) {
  return deleteLecture(id);
}
