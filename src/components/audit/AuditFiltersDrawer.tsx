import { useState, type FormEvent } from 'react';
import { Button } from '../ui/Button';
import { Drawer } from '../ui/Drawer';
import { Field, Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { AsyncSelect } from '../ui/AsyncSelect';
import {
  auditActions,
  auditCategories,
  defaultAuditFilters,
  type AuditCategory,
  type AuditFilters,
} from '../../api/services/audit';
import { listRatingUserOptions } from '../../api/services/options';

const targetTypes = [
  { value: 'user', label: 'User' },
  { value: 'course', label: 'Course' },
  { value: 'section', label: 'Section' },
  { value: 'lecture', label: 'Lecture' },
  { value: 'upload', label: 'Media upload' },
  { value: 'category', label: 'Category' },
  { value: 'localization', label: 'Localization' },
  { value: 'coupon', label: 'Coupon' },
  { value: 'bank', label: 'Bank account' },
  { value: 'order', label: 'Order' },
];

export function AuditFiltersDrawer({
  filters,
  onApply,
  onClose,
}: {
  filters: AuditFilters;
  onApply: (filters: AuditFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<AuditFilters>(filters);
  const update = (key: keyof AuditFilters, value: string) =>
    setDraft((current) => ({ ...current, [key]: value || undefined }));
  const actions = draft.category
    ? auditActions[draft.category]
    : Object.values(auditActions).flat();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply({ ...draft, target_id: draft.target_id?.trim() || undefined });
  }
  return (
    <Drawer
      title="Filter audit log"
      description="Narrow entries by category, action, outcome, people, target, or date."
      onClose={onClose}
      footer={
        <>
          <Button onClick={() => setDraft(defaultAuditFilters)}>
            Reset filters
          </Button>
          <Button variant="primary" type="submit" form="audit-filters">
            Apply filters
          </Button>
        </>
      }
    >
      <form id="audit-filters" onSubmit={submit} className="grid gap-5">
        <Field label="Category" htmlFor="audit-filter-category">
          <Select
            id="audit-filter-category"
            label="Category"
            value={draft.category ?? ''}
            onChange={(value) =>
              setDraft((current) => {
                const category = (value || undefined) as
                  AuditCategory | undefined;
                const keepAction =
                  !category ||
                  auditActions[category].some(
                    (action) => action.value === current.action,
                  );
                return {
                  ...current,
                  category,
                  action: keepAction ? current.action : undefined,
                };
              })
            }
            options={[
              { value: '', label: 'All categories' },
              ...auditCategories,
            ]}
          />
        </Field>
        <Field label="Action" htmlFor="audit-filter-action">
          <Select
            id="audit-filter-action"
            label="Action"
            value={draft.action ?? ''}
            onChange={(value) => update('action', value)}
            options={[{ value: '', label: 'All actions' }, ...actions]}
          />
        </Field>
        <Field label="Outcome" htmlFor="audit-filter-outcome">
          <Select
            id="audit-filter-outcome"
            label="Outcome"
            value={draft.outcome ?? ''}
            onChange={(value) => update('outcome', value)}
            options={[
              { value: '', label: 'All outcomes' },
              { value: 'success', label: 'Success' },
              { value: 'failure', label: 'Failure' },
            ]}
          />
        </Field>
        <Field label="Actor" htmlFor="audit-filter-actor">
          <AsyncSelect
            id="audit-filter-actor"
            label="Actor"
            value={draft.actor ?? ''}
            onChange={(value) => update('actor', value)}
            queryKey={['audit-filter-options', 'users']}
            loadOptions={listRatingUserOptions}
            allLabel="All actors"
          />
        </Field>
        <Field label="Target type" htmlFor="audit-filter-target-type">
          <Select
            id="audit-filter-target-type"
            label="Target type"
            value={draft.target_type ?? ''}
            onChange={(value) => update('target_type', value)}
            options={[{ value: '', label: 'All targets' }, ...targetTypes]}
          />
        </Field>
        <Field label="Target ID" htmlFor="audit-filter-target-id">
          <Input
            id="audit-filter-target-id"
            value={draft.target_id ?? ''}
            onChange={(event) => update('target_id', event.target.value)}
            placeholder="Exact record ID"
          />
        </Field>
        <Field label="From date" htmlFor="audit-filter-after">
          <Input
            id="audit-filter-after"
            type="date"
            value={draft.created_at_after ?? ''}
            onChange={(event) => update('created_at_after', event.target.value)}
          />
        </Field>
        <Field label="To date" htmlFor="audit-filter-before">
          <Input
            id="audit-filter-before"
            type="date"
            value={draft.created_at_before ?? ''}
            onChange={(event) =>
              update('created_at_before', event.target.value)
            }
          />
        </Field>
        <Field label="Sort by" htmlFor="audit-filter-ordering">
          <Select
            id="audit-filter-ordering"
            label="Audit sorting"
            value={draft.ordering ?? '-created_at'}
            onChange={(value) => update('ordering', value)}
            options={[
              { value: '-created_at', label: 'Newest first' },
              { value: 'created_at', label: 'Oldest first' },
            ]}
          />
        </Field>
      </form>
    </Drawer>
  );
}
