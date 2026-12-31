'use client';

// Opens the item a search result stands for, in the same form its own page uses.
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { NoteSheet } from '@/components/tasks/NoteSheet';
import { TransactionSheet } from '@/components/finance/TransactionSheet';
import { ReadingSheet } from '@/components/learning/ReadingSheet';
import { WordSheet } from '@/components/learning/WordSheet';
import { ApplicationSheet } from '@/components/career/ApplicationSheet';
import { WorkNoteSheet } from '@/components/career/WorkNoteSheet';
import { DecisionSheet } from '@/components/self/DecisionSheet';
import { ProfileItemSheet } from '@/components/self/ProfileItemSheet';
import { tasksStore } from '@/lib/data/tables/tasks';
import { notesStore } from '@/lib/data/tables/inbox';
import { transactionsStore } from '@/lib/data/tables/money';
import { dictionaryStore, readingStore } from '@/lib/data/tables/learning';
import { applicationsStore, casesStore, meetingsStore, visitsStore } from '@/lib/data/tables/career';
import { decisionsStore, profileItemsStore } from '@/lib/data/tables/self';
import type { SearchEntry } from '@/lib/search';

export default function OpenResult({ entry: { kind, id }, onClose }: { entry: SearchEntry; onClose: () => void }) {
  const sheet = { open: true, onClose };
  switch (kind) {
    case 'task': return <TaskSheet {...sheet} task={tasksStore.get(id)} />;
    case 'note': return <NoteSheet {...sheet} note={notesStore.get(id)} />;
    case 'transaction': return <TransactionSheet {...sheet} transaction={transactionsStore.get(id)} />;
    case 'reading': return <ReadingSheet {...sheet} record={readingStore.get(id)} />;
    case 'word': return <WordSheet {...sheet} word={dictionaryStore.get(id)} />;
    case 'application': return <ApplicationSheet {...sheet} application={applicationsStore.get(id)} />;
    case 'worknote': return <WorkNoteSheet {...sheet} record={meetingsStore.get(id) ?? visitsStore.get(id) ?? casesStore.get(id)} />;
    case 'decision': return <DecisionSheet {...sheet} record={decisionsStore.get(id)} />;
    case 'profile': return <ProfileItemSheet {...sheet} item={profileItemsStore.get(id)} />;
    default: return null;
  }
}
