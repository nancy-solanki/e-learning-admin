import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeading } from '../../components/ui/PageHeading';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { Modal } from '../../components/ui/Modal';
import { FormNotice } from '../../components/ui/FormNotice';
import { AuditFiltersDrawer } from '../../components/audit/AuditFiltersDrawer';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import {
  auditCategories,
  defaultAuditFilters,
  formatAuditValue,
  getAuditEntry,
  listAuditEntries,
  type AuditEntry,
  type AuditFilters,
} from '../../api/services/audit';

const dateLabel = (value: string) => new Date(value).toLocaleString();
const categoryLabel = (value: AuditEntry['category']) =>
  auditCategories.find((category) => category.value === value)?.label ?? value;
const targetLabel = (entry: AuditEntry) =>
  entry.target_label || entry.target_id || '—';
const fieldLabel = (field: string) => field.replaceAll('_', ' ');
const capitalized = (value: string) =>
  value ? value[0].toUpperCase() + fieldLabel(value.slice(1)) : '—';

function OutcomeBadge({ outcome }: { outcome: AuditEntry['outcome'] }) {
  return outcome === 'failure' ? (
    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
      Failed
    </span>
  ) : null;
}

function AuditDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useQuery({
    queryKey: ['audit', 'detail', id],
    queryFn: ({ signal }) => getAuditEntry(id, signal),
  });
  const entry = query.data;
  const changes = Object.entries(entry?.changes ?? {});
  const metadata = Object.entries(entry?.metadata ?? {});
  return (
    <Modal title="Audit entry" onClose={onClose}>
      {query.isPending ? (
        <p role="status" className="p-6 text-sm text-slate-500">
          Loading audit entry…
        </p>
      ) : null}
      {query.isError ? (
        <div className="p-6">
          <FormNotice
            notice={{
              type: 'error',
              text: 'Unable to load this audit entry. Please try again.',
            }}
          />
          <Button className="mt-3" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      ) : null}
      {entry ? (
        <div className="grid gap-6 p-6">
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ['When', dateLabel(entry.created_at)],
              ['Category', categoryLabel(entry.category)],
              ['Action', entry.action_label],
              ['Outcome', entry.outcome === 'failure' ? 'Failed' : 'Success'],
              ['Actor', entry.actor_label || '—'],
              ['Actor role', capitalized(entry.actor_role)],
              ['Target', targetLabel(entry)],
              ['Target type', capitalized(entry.target_type)],
              ['Target ID', entry.target_id || '—'],
              ['IP address', entry.ip_address ?? '—'],
              ['User agent', entry.user_agent || '—'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {label}
                </dt>
                <dd className="mt-1 break-words text-sm text-slate-800">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {changes.length > 0 && (
            <section aria-labelledby="audit-changes-heading">
              <h3
                id="audit-changes-heading"
                className="mb-2 text-sm font-semibold text-slate-900"
              >
                Changes
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Field</th>
                      <th className="px-4 py-2 font-semibold">Before</th>
                      <th className="px-4 py-2 font-semibold">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map(([field, change]) => (
                      <tr key={field} className="border-t border-slate-100">
                        <th
                          scope="row"
                          className="px-4 py-2 font-medium capitalize"
                        >
                          {fieldLabel(field)}
                        </th>
                        <td className="break-all px-4 py-2 text-slate-500">
                          {formatAuditValue(change.from)}
                        </td>
                        <td className="break-all px-4 py-2">
                          {formatAuditValue(change.to)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {metadata.length > 0 && (
            <section aria-labelledby="audit-details-heading">
              <h3
                id="audit-details-heading"
                className="mb-2 text-sm font-semibold text-slate-900"
              >
                Details
              </h3>
              <dl className="grid gap-3 sm:grid-cols-2">
                {metadata.map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {fieldLabel(key)}
                    </dt>
                    <dd className="mt-1 break-words text-sm text-slate-800">
                      {formatAuditValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

export default function AuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<AuditFilters>(defaultAuditFilters);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const selected = searchParams.get('entry');
  const query = useMemo(
    () => ({ ...filters, search: debouncedSearch || undefined }),
    [filters, debouncedSearch],
  );
  const entries = useQuery({
    queryKey: ['audit', JSON.stringify(query), page],
    queryFn: ({ signal }) => listAuditEntries(query, page, signal),
  });
  const filterCount = Object.entries(filters).filter(
    ([key, value]) =>
      value !== undefined && !(key === 'ordering' && value === '-created_at'),
  ).length;

  function clearFilters() {
    setFilters(defaultAuditFilters);
    setPage(1);
  }
  function selectEntry(id: string | null) {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('entry', id);
    else next.delete('entry');
    setSearchParams(next, { replace: !id });
  }

  return (
    <section>
      <PageHeading
        title="Audit log"
        description="Who changed what, and when. Entries are read-only."
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Input
          aria-label="Search audit log"
          className="min-w-56 flex-1"
          placeholder="Search actor, target, action, IP…"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <div className="flex gap-2">
          <Button
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
          >
            Filters
            {filterCount > 0 && (
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-700">
                {filterCount}
              </span>
            )}
          </Button>
          <Button onClick={clearFilters} disabled={!filterCount}>
            Clear filters
          </Button>
        </div>
      </div>
      {filtersOpen && (
        <AuditFiltersDrawer
          filters={filters}
          onClose={() => setFiltersOpen(false)}
          onApply={(next) => {
            setFilters(next);
            setPage(1);
            setFiltersOpen(false);
          }}
        />
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {entries.isError ? (
          <div className="p-6">
            <FormNotice
              notice={{
                type: 'error',
                text: 'Unable to load the audit log. Please try again.',
              }}
            />
            <Button className="mt-3" onClick={() => void entries.refetch()}>
              Retry
            </Button>
          </div>
        ) : null}
        {entries.isPending ? (
          <p role="status" className="p-8 text-center text-sm text-slate-500">
            Loading audit log…
          </p>
        ) : null}
        {entries.data && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {[
                      'When',
                      'Actor',
                      'Action',
                      'Target',
                      'IP address',
                      '',
                    ].map((label) => (
                      <th key={label} className="px-5 py-3 font-semibold">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {entries.data.results.map((entry) => (
                    <tr
                      key={entry.id}
                      className="border-t border-slate-100 hover:bg-slate-50/70"
                    >
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {dateLabel(entry.created_at)}
                      </td>
                      <td className="max-w-56 px-5 py-4">
                        <div className="truncate font-medium">
                          {entry.actor_label || '—'}
                        </div>
                        {entry.actor_role && (
                          <div className="text-xs capitalize text-slate-500">
                            {entry.actor_role}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {entry.action_label}
                          <OutcomeBadge outcome={entry.outcome} />
                        </div>
                        <div className="text-xs text-slate-500">
                          {categoryLabel(entry.category)}
                        </div>
                      </td>
                      <td className="max-w-56 px-5 py-4">
                        <div className="truncate" title={targetLabel(entry)}>
                          {targetLabel(entry)}
                        </div>
                        {entry.target_type && (
                          <div className="text-xs capitalize text-slate-500">
                            {entry.target_type}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        {entry.ip_address ?? '—'}
                      </td>
                      <td className="px-5 py-4">
                        <Button
                          aria-label={`View audit entry ${entry.id}`}
                          onClick={() => selectEntry(entry.id)}
                        >
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!entries.data.results.length && (
              <div className="p-10 text-center">
                <h2 className="font-semibold">No audit entries found</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Try changing or clearing your search and filters.
                </p>
              </div>
            )}
            <Pagination
              page={page}
              count={entries.data.count}
              visibleCount={entries.data.results.length}
              hasNext={!!entries.data.next}
              pending={entries.isFetching}
              label="Audit log pagination"
              onPageChange={setPage}
            />
          </>
        )}
      </div>
      {selected && (
        <AuditDetails id={selected} onClose={() => selectEntry(null)} />
      )}
    </section>
  );
}
