import { useRef, useState, type FormEvent } from 'react';
import { Button } from '../ui/Button';
import { Field, Input, Textarea } from '../ui/Input';
import { Select } from '../ui/Select';
import { FileUpload } from '../ui/FileUpload';
import { MediaUpload } from '../ui/MediaUpload';
import type { AdminSection } from '../../api/services/sections';
import type { AdminLecture, LectureType } from '../../api/services/lectures';
import { useObjectUrl } from '../../hooks/useObjectUrl';
import {
  abortLectureVideoUpload,
  completeLectureVideoUpload,
  getLectureResourceDownloadUrl,
  getLectureVideoPartUrl,
  putLectureVideoPart,
  startLectureVideoUpload,
  type LectureResource,
  type MultipartPart,
  type MultipartUploadSession,
} from '../../api/services/lectures';

function isLectureResource(value: unknown): value is LectureResource {
  if (!value || typeof value !== 'object') return false;
  const resource = value as Partial<LectureResource>;
  return (
    typeof resource.key === 'string' &&
    typeof resource.name === 'string' &&
    typeof resource.content_type === 'string' &&
    typeof resource.size === 'number'
  );
}

async function uploadLectureResource(file: File): Promise<LectureResource> {
  const session = await startLectureVideoUpload(file, 'resource');
  const parts: MultipartPart[] = [];
  try {
    const partCount = Math.ceil(file.size / session.part_size);
    for (let number = 1; number <= partCount; number += 1) {
      const start = (number - 1) * session.part_size;
      const url = await getLectureVideoPartUrl(session, number);
      const ETag = await putLectureVideoPart(
        url,
        file.slice(start, Math.min(start + session.part_size, file.size)),
      );
      parts.push({ ETag, PartNumber: number });
    }
    await completeLectureVideoUpload(session, parts);
    return {
      key: session.key,
      name: file.name,
      content_type: file.type || 'application/octet-stream',
      size: file.size,
    };
  } catch (error) {
    try {
      await abortLectureVideoUpload(session);
    } catch {
      // Keep the original upload error for the form.
    }
    throw error;
  }
}

export function SectionForm({
  record,
  pending,
  error,
  onSubmit,
}: {
  record?: AdminSection;
  pending: boolean;
  error?: string;
  onSubmit: (data: { title: string; description: string }) => void;
}) {
  const [title, setTitle] = useState(record?.title ?? '');
  const [description, setDescription] = useState(record?.description ?? '');
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (title.trim() && description.trim())
          onSubmit({ title: title.trim(), description: description.trim() });
      }}
    >
      <fieldset disabled={pending} className="grid gap-6">
        <Field label="Title" htmlFor="section-title" required>
          <Input
            id="section-title"
            autoFocus
            required
            maxLength={250}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Getting started"
          />
        </Field>
        <Field label="Description" htmlFor="section-description" required>
          <Textarea
            id="section-description"
            required
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What will learners cover in this section?"
          />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={!title.trim() || !description.trim()}
          >
            {pending ? 'Saving…' : record ? 'Save changes' : 'Create section'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

export function LectureForm({
  record,
  pending,
  error,
  onSubmit,
}: {
  record?: AdminLecture;
  pending: boolean;
  error?: string;
  onSubmit: (data: FormData) => void;
}) {
  const [type, setType] = useState<LectureType>(
    record?.lecture_type ?? 'video',
  );
  const [file, setFile] = useState<File | null>(null);
  const [resourceFiles, setResourceFiles] = useState<File[]>([]);
  const [resources, setResources] = useState<LectureResource[]>(() =>
    Array.isArray(record?.resources)
      ? record.resources.filter(isLectureResource)
      : [],
  );
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadSession, setUploadSession] =
    useState<MultipartUploadSession | null>(null);
  const [uploadedParts, setUploadedParts] = useState<MultipartPart[]>([]);
  const [failedPart, setFailedPart] = useState<number | null>(null);
  const [uploadBytes, setUploadBytes] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const uploadAbort = useRef<AbortController | null>(null);
  const cancelled = useRef(false);
  const videoPreviewUrl = useObjectUrl(file);
  const thumbnailPreviewUrl = useObjectUrl(thumbnail);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || uploading) return;
    const data = new FormData(event.currentTarget);
    const title = String(data.get('title') ?? '').trim();
    const description = String(data.get('description') ?? '').trim();
    if (!title || !description) {
      setFileError('Enter a title and description.');
      return;
    }
    if (
      type === 'video' &&
      !file &&
      (!record?.source || record.lecture_type !== 'video')
    ) {
      setFileError('Choose a video to continue.');
      return;
    }
    data.set('title', title);
    data.set('description', description);
    data.set('lecture_type', type);
    data.set('is_preview', data.has('is_preview') ? 'true' : 'false');
    data.delete('source');
    data.delete('thumbnail');
    data.delete('resources');
    if (thumbnail) data.set('thumbnail', thumbnail);
    if (resourceFiles.length) {
      setUploading(true);
      setUploadError('');
      try {
        const uploaded: LectureResource[] = [];
        for (const resourceFile of resourceFiles) {
          uploaded.push(await uploadLectureResource(resourceFile));
        }
        const nextResources = [...resources, ...uploaded];
        setResources(nextResources);
        setResourceFiles([]);
        data.set('resources', JSON.stringify(nextResources));
      } catch (error) {
        setUploadError(
          error instanceof Error ? error.message : 'Resource upload failed.',
        );
        setUploading(false);
        return;
      }
      setUploading(false);
    } else {
      data.set('resources', JSON.stringify(resources));
    }
    if (type === 'video' && file) {
      setUploading(true);
      setUploadError('');
      cancelled.current = false;
      uploadAbort.current = new AbortController();
      try {
        const session = uploadSession ?? (await startLectureVideoUpload(file));
        setUploadSession(session);
        const partCount = Math.ceil(file.size / session.part_size);
        const parts = new Map(
          uploadedParts.map((part) => [part.PartNumber, part]),
        );
        let completedBytes = [...parts.keys()].reduce((total, number) => {
          const start = (number - 1) * session.part_size;
          return total + Math.min(session.part_size, file.size - start);
        }, 0);
        setUploadBytes(completedBytes);
        for (let number = 1; number <= partCount; number += 1) {
          if (parts.has(number)) continue;
          const start = (number - 1) * session.part_size;
          const chunk = file.slice(
            start,
            Math.min(start + session.part_size, file.size),
          );
          try {
            const url = await getLectureVideoPartUrl(session, number);
            const ETag = await putLectureVideoPart(
              url,
              chunk,
              uploadAbort.current.signal,
            );
            const part = { ETag, PartNumber: number };
            parts.set(number, part);
            setUploadedParts(
              [...parts.values()].sort((a, b) => a.PartNumber - b.PartNumber),
            );
            completedBytes += chunk.size;
            setUploadBytes(completedBytes);
            setFailedPart(null);
          } catch (error) {
            setFailedPart(number);
            throw error;
          }
        }
        const key = await completeLectureVideoUpload(
          session,
          [...parts.values()].sort((a, b) => a.PartNumber - b.PartNumber),
        );
        data.set('source', key);
        setUploadSession(null);
        setUploadedParts([]);
        onSubmit(data);
      } catch (error) {
        if (!cancelled.current)
          setUploadError(
            error instanceof Error ? error.message : 'Video upload failed.',
          );
      } finally {
        uploadAbort.current = null;
        setUploading(false);
      }
      return;
    }
    onSubmit(data);
  }
  async function cancelUpload() {
    cancelled.current = true;
    uploadAbort.current?.abort();
    if (uploadSession) {
      try {
        await abortLectureVideoUpload(uploadSession);
      } catch (error) {
        setUploadError(
          error instanceof Error
            ? error.message
            : 'Could not cancel the upload.',
        );
        return;
      }
    }
    setUploadSession(null);
    setUploadedParts([]);
    setFailedPart(null);
    setUploadBytes(0);
    setUploadError('');
    setFile(null);
  }
  function chooseFile(next?: File | null) {
    if (uploadSession && next !== file) {
      setFileError('Cancel the current upload before choosing another video.');
      return;
    }
    if (next && !next.type.startsWith('video/')) {
      setFileError('Choose a video file.');
      return;
    }
    setFile(next ?? null);
    setFileError('');
  }
  function chooseThumbnail(next?: File | null) {
    if (next && !next.type.startsWith('image/')) {
      setFileError('Choose an image file for the thumbnail.');
      return;
    }
    setThumbnail(next ?? null);
    setFileError('');
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={pending || uploading} className="grid gap-6">
        <Field label="Lecture title" htmlFor="lecture-title" required>
          <Input
            id="lecture-title"
            name="title"
            autoFocus
            required
            maxLength={250}
            defaultValue={record?.title}
          />
        </Field>
        <Field label="Description" htmlFor="lecture-description" required>
          <Textarea
            id="lecture-description"
            name="description"
            required
            defaultValue={record?.description}
          />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Lecture type" htmlFor="lecture-type" required>
            <Select
              id="lecture-type"
              label="Lecture type"
              value={type}
              onChange={(event) => {
                if (event === 'video' || event === 'document') setType(event);
                setFileError('');
              }}
              options={[
                { value: 'video', label: 'Video' },
                { value: 'document', label: 'Document' },
              ]}
            />
          </Field>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            name="is_preview"
            defaultChecked={record?.is_preview}
            className="size-4 accent-violet-600"
          />
          Allow learners to preview this lecture
        </label>
        {type === 'video' ? (
          <Field
            label={record?.source ? 'Replace video (optional)' : 'Video'}
            htmlFor="lecture-video"
            required={!record?.source}
          >
            {videoPreviewUrl ||
            (!file && record?.lecture_type === 'video' && record.source) ? (
              <MediaUpload
                id="lecture-video"
                name="source"
                accept="video/*"
                file={file}
                existingUrl={
                  record?.lecture_type === 'video' ? record.source : undefined
                }
                previewUrl={videoPreviewUrl}
                previewType="video"
                previewAlt="Video preview"
                onChange={chooseFile}
                disabled={pending}
              />
            ) : (
              <FileUpload
                id="lecture-video"
                name="source"
                accept="video/*"
                actionLabel="Choose video"
                emptyLabel="No video selected"
                hint="Video files"
                currentFileLabel={
                  record?.source ? 'Current video uploaded' : undefined
                }
                file={file}
                onChange={chooseFile}
                disabled={pending}
              />
            )}
          </Field>
        ) : (
          <Field
            label={
              record?.lecture_type === 'document'
                ? 'Replace document content (optional)'
                : 'Document content'
            }
            htmlFor="lecture-content"
            required={record?.lecture_type !== 'document'}
          >
            <Textarea
              id="lecture-content"
              name="document_content"
              required={record?.lecture_type !== 'document'}
              defaultValue={record?.document_content ?? ''}
            />
          </Field>
        )}
        <Field
          label="Additional resources (optional)"
          htmlFor="lecture-resources"
        >
          <Input
            id="lecture-resources"
            type="file"
            multiple
            onChange={(event) =>
              setResourceFiles(Array.from(event.target.files ?? []))
            }
          />
          <p className="mt-1 text-sm text-slate-600">
            Add PDFs, documents, ZIPs, or other files. Maximum size is 1 GiB per
            file.
          </p>
          {resourceFiles.length > 0 && (
            <p className="mt-2 text-sm" aria-live="polite">
              Selected: {resourceFiles.map((item) => item.name).join(', ')}
            </p>
          )}
          {resources.length > 0 && (
            <ul className="mt-3 grid gap-2">
              {resources.map((resource) => (
                <li
                  key={resource.key}
                  className="flex items-center gap-3 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {resource.name}
                  </span>
                  <button
                    type="button"
                    className="text-violet-700 underline"
                    onClick={async () => {
                      try {
                        window.location.assign(
                          await getLectureResourceDownloadUrl(resource.key),
                        );
                      } catch (downloadError) {
                        setUploadError(
                          downloadError instanceof Error
                            ? downloadError.message
                            : 'Could not create a download link.',
                        );
                      }
                    }}
                  >
                    Download
                  </button>
                  <button
                    type="button"
                    className="text-red-700 underline"
                    onClick={() =>
                      setResources((current) =>
                        current.filter((item) => item.key !== resource.key),
                      )
                    }
                    aria-label={`Remove ${resource.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Field>
        <Field label="Thumbnail (optional)" htmlFor="lecture-thumbnail">
          {thumbnailPreviewUrl || (!thumbnail && record?.thumbnail) ? (
            <MediaUpload
              id="lecture-thumbnail"
              name="thumbnail"
              accept="image/*"
              file={thumbnail}
              existingUrl={record?.thumbnail}
              previewUrl={thumbnailPreviewUrl}
              previewType="image"
              previewAlt="Thumbnail preview"
              onChange={chooseThumbnail}
              disabled={pending}
            />
          ) : (
            <FileUpload
              id="lecture-thumbnail"
              name="thumbnail"
              accept="image/*"
              actionLabel="Choose thumbnail"
              emptyLabel="No thumbnail selected"
              hint="Image files"
              currentFileLabel={
                record?.thumbnail ? 'Current thumbnail uploaded' : undefined
              }
              file={thumbnail}
              onChange={chooseThumbnail}
              disabled={pending}
            />
          )}
        </Field>
        {uploadSession && file && (
          <div className="grid gap-2 text-sm" aria-live="polite">
            <p role="status">
              {uploading
                ? 'Uploading video parts…'
                : failedPart
                  ? `Part ${failedPart} failed.`
                  : 'Upload paused.'}{' '}
              {Math.round((uploadBytes / file.size) * 100)}% ({uploadBytes} /{' '}
              {file.size} bytes)
            </p>
            <progress className="w-full" max={file.size} value={uploadBytes} />
            {failedPart !== null && !uploading && (
              <Button type="submit" variant="secondary">
                Retry failed part
              </Button>
            )}
            <p className="text-slate-600">
              After upload, video processing may take time before the HLS
              playlist is playable.
            </p>
          </div>
        )}
        {(error || fileError || uploadError) && (
          <p role="alert" className="text-sm text-red-700">
            {error || fileError || uploadError}
          </p>
        )}
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={pending || uploading}
          >
            {uploading
              ? 'Uploading…'
              : pending
                ? 'Saving…'
                : record
                  ? 'Save changes'
                  : 'Create lecture'}
          </Button>
        </div>
      </fieldset>
      {uploadSession && (
        <div className="mt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={() => void cancelUpload()}
          >
            Cancel upload
          </Button>
        </div>
      )}
    </form>
  );
}
