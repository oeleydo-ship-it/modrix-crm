import { useEffect, useState } from 'react';
import axios from 'axios';
import { Search } from 'lucide-react';
import { RecordFormModal, recordInputClass } from '@/Components/RecordForm';
import { useRecordSave } from '@/lib/useRecordSave';

interface Person {
    id: number;
    name: string;
    email: string | null;
    phone: string | null;
    is_lead: boolean;
    company: { id: number; name: string } | null;
}

const KINDS = [
    ['all', 'All'],
    ['contacts', 'Contacts'],
    ['leads', 'Leads'],
] as const;

/** Links contacts and leads that are already in the workspace to a company. Render it only while it is open. */
export default function AddExistingContactsModal({
    companyId,
    companyName,
    onClose,
}: {
    companyId: number;
    companyName: string;
    onClose: () => void;
}) {
    const [search, setSearch] = useState('');
    const [kind, setKind] = useState<(typeof KINDS)[number][0]>('all');
    const [people, setPeople] = useState<Person[]>([]);
    const [more, setMore] = useState(false);
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
    // Kept as records, so people chosen in an earlier search stay chosen.
    const [chosen, setChosen] = useState<Person[]>([]);
    const { saving, otherErrors, save } = useRecordSave([]);

    useEffect(() => {
        const request = new AbortController();
        setState('loading');
        const timer = window.setTimeout(
            () => {
                axios
                    .get<{ people: Person[]; more: boolean }>(`/companies/${companyId}/available-contacts`, {
                        params: { search, kind },
                        signal: request.signal,
                    })
                    .then(({ data }) => {
                        setPeople(data.people);
                        setMore(data.more);
                        setState('ready');
                    })
                    .catch((error) => {
                        if (!axios.isCancel(error)) setState('failed');
                    });
            },
            search ? 250 : 0,
        );
        return () => {
            window.clearTimeout(timer);
            request.abort();
        };
    }, [companyId, search, kind]);

    const isChosen = (id: number) => chosen.some((person) => person.id === id);
    const moving = chosen.filter((person) => person.company);

    return (
        <RecordFormModal
            open
            title="Add Existing Contacts or Leads"
            onClose={onClose}
            onSubmit={() =>
                save('post', `/companies/${companyId}/contacts`, { ids: chosen.map((person) => person.id) }, onClose)
            }
            saving={saving}
            errors={otherErrors}
            allowSaveAndNew={false}
            submitLabel={chosen.length ? `Add ${chosen.length}` : 'Add'}
            canSubmit={chosen.length > 0}
            showRequiredNote={false}
        >
            <div className="space-y-3 px-3 pb-2 pt-1 sm:px-8">
                <div className="relative">
                    <Search
                        className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--list-muted)]"
                        aria-hidden="true"
                    />
                    <input
                        type="search"
                        autoFocus
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        // Enter searches; it must not add the people chosen so far.
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') e.preventDefault();
                        }}
                        maxLength={100}
                        aria-label="Search contacts and leads"
                        placeholder="Search by name, email, phone or company..."
                        className={`${recordInputClass} !pl-8`}
                    />
                </div>
                <div role="group" aria-label="Show" className="flex gap-2">
                    {KINDS.map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={kind === value}
                            onClick={() => setKind(value)}
                            className={`rounded-full border px-3 py-1 text-[13px] ${
                                kind === value
                                    ? 'border-[var(--list-link)] bg-[var(--list-hover)] font-semibold text-[var(--list-link)]'
                                    : 'border-[var(--list-control)] text-[var(--crm-text)] hover:bg-[var(--list-hover)]'
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className="min-h-[240px]" aria-busy={state === 'loading'}>
                    {state === 'failed' ? (
                        <p role="alert" className="py-10 text-center text-[13px] text-[var(--crm-text)]">
                            The list could not be loaded. Change the search to try again.
                        </p>
                    ) : people.length === 0 ? (
                        <p className="py-10 text-center text-[13px] text-[var(--list-muted)]">
                            {state === 'loading'
                                ? 'Loading...'
                                : search
                                  ? 'No contacts or leads match your search.'
                                  : 'There are no other contacts or leads to add.'}
                        </p>
                    ) : (
                        <ul className="divide-y divide-[var(--crm-border)] rounded-lg border border-[var(--crm-border)]">
                            {people.map((person) => (
                                <li key={person.id}>
                                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-[var(--list-hover)]">
                                        <input
                                            type="checkbox"
                                            checked={isChosen(person.id)}
                                            onChange={() =>
                                                setChosen((prev) =>
                                                    isChosen(person.id)
                                                        ? prev.filter((item) => item.id !== person.id)
                                                        : [...prev, person],
                                                )
                                            }
                                            className="h-4 w-4 shrink-0 accent-[var(--crm-primary)]"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-[13px] font-medium text-[var(--crm-text)]">
                                                {person.name}
                                            </span>
                                            <span className="block truncate text-[12px] text-[var(--list-muted)]">
                                                {[person.email ?? person.phone, person.company?.name]
                                                    .filter(Boolean)
                                                    .join(', ') || 'No email or phone'}
                                            </span>
                                        </span>
                                        <span className="shrink-0 rounded-full border border-[var(--crm-border)] px-2 py-0.5 text-[12px] text-[var(--crm-text)]">
                                            {person.is_lead ? 'Lead' : 'Contact'}
                                        </span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    )}
                    {more && state !== 'failed' && (
                        <p className="mt-2 text-[12px] text-[var(--list-muted)]">
                            Only the first {people.length} are shown. Search to find others.
                        </p>
                    )}
                </div>

                <p role="status" className="text-[13px] text-[var(--crm-text)]">
                    {moving.length > 0 &&
                        `${moving.map((person) => `${person.name} (${person.company?.name})`).join(', ')} will move to ${companyName}.`}
                </p>
            </div>
        </RecordFormModal>
    );
}
