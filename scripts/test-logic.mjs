// Tests the numbers shown on more than one page: budget, habits, finished
// tasks, "Perlu perhatian" and late applications. Synthetic data only.
//   node scripts/test-logic.mjs
// UTC+7, so a wrong UTC date shows up as yesterday.
process.env.TZ = 'Asia/Jakarta';
import { useAppSource } from './ts-hooks.mjs';

useAppSource();
const [money, habits, tasks, career, { attentionItems }, { id }, inbox, goals, automation, { areaKey, areaLabel, areaOptions }, backup, principles, search, { readCapture, readCaptureAs }, about] = await Promise.all([
  import('../src/lib/data/tables/money.ts'),
  import('../src/lib/data/tables/habits.ts'),
  import('../src/lib/data/tables/tasks.ts'),
  import('../src/lib/data/tables/career.ts'),
  import('../src/lib/attention.ts'),
  import('../src/lib/i18n/id.ts'),
  import('../src/lib/data/tables/inbox.ts'),
  import('../src/lib/data/tables/lifeGoals.ts'),
  import('../src/lib/data/tables/automation.ts'),
  import('../src/lib/areas.ts'),
  import('../src/lib/backup.ts'),
  import('../src/lib/data/tables/principles.ts'),
  import('../src/lib/search.ts'),
  import('../src/lib/capture.ts'),
  import('../src/lib/about.ts'),
]);

let failures = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
  if (!ok) failures += 1;
};
const t = (key, vars = {}) => id[key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));

// ── Budget: the owner's example
const FOOD = 'Makanan & Minuman';
const month = { start: '2026-12-01', end: '2026-12-31' };
const spend = (category, amount, date = '2026-12-10') => ({ type: 'expense', category, amount, date });
const txs = [spend(FOOD, 300_000), spend(FOOD, 80_000), spend('Transportasi', 1_330_000), spend(FOOD, 999_000, '2026-11-30'), { ...spend(FOOD, 5_000_000), type: 'income' }];
const budget = (category, limit_amount, period = 'monthly') => ({ category, limit_amount, period });
const one = money.budgetSummary([budget(FOOD, 1_000_000), budget('Transportasi', 200_000, 'weekly')], txs, 'monthly', month);
check('budget: food 380.000 of 1.000.000 is 38%', [one.spent, one.limit, one.pct], [380_000, 1_000_000, 38]);
check('budget: all spending stays 1.710.000', money.cashflow(txs, month.start, month.end).expense, 1_710_000);
check('budget: one category is named', money.budgetTitle(one, t), t('fin_budget_of', { category: money.categoryLabel(FOOD, t) }));
const two = money.budgetSummary([budget(FOOD, 1_000_000), budget('Transportasi', 1_000_000)], txs, 'monthly', month);
check('budget: two categories add up', [two.spent, two.pct, money.budgetTitle(two, t)], [1_710_000, 86, 'Anggaran 2 kategori']);
check('budget: none without a budget', money.budgetSummary([], txs, 'monthly', month), null);
check('budget: a quarter has no budget', money.budgetSummary([budget(FOOD, 1)], txs, null, month), null);

// ── Habits: 31 Dec 2026 is a Thursday, its week starts on the 28th
const habit = (h) => ({ frequency: 'daily', target_per_week: 7, created_at: '2026-01-01T00:00:00Z', archived_at: null, ...h });
const weekly = habit({ id: 'w', frequency: 'weekly', target_per_week: 2 });
const daily = habit({ id: 'd' });
const log = (habit_id, date) => ({ habit_id, date });
const index = habits.indexLogs([log('w', '2026-12-28'), log('w', '2026-12-29'), log('w', '2026-12-22')]);
const TODAY = '2026-12-31';
check('habits: weekly target met is not waiting', habits.dayProgress([weekly, daily], index, TODAY), { done: 1, total: 2 });
check('habits: it is marked as met, not as checked', [habits.weekTargetMet(weekly, index, TODAY), habits.isDoneOn(index, 'w', TODAY)], [true, false]);
check('habits: the target was not met on Monday', habits.dayProgress([weekly], habits.indexLogs([log('w', '2026-12-27')]), '2026-12-28'), { done: 0, total: 1 });
check('habits: a habit made later does not count', habits.dayProgress([habit({ id: 'n', created_at: '2026-12-31T02:00:00Z' })], index, '2026-12-30'), { done: 0, total: 0 });
check('habits: score agrees with the count', habits.dayScore([weekly, daily], index, TODAY), 50);

// ── Finished tasks
const done = (due, completed_at) => tasks.finishedOn({ status: 'done', due, completed_at });
check('tasks: 00.30 local counts on that day', done(null, '2026-12-30T17:30:00.000Z'), TODAY);
check('tasks: 23.30 local counts on that day', done('2026-12-01', '2026-12-31T16:30:00.000Z'), TODAY);
check('tasks: without completed_at, the due date', done('2026-12-20', null), '2026-12-20');
check('tasks: an open task was not finished', tasks.finishedOn({ status: 'todo', due: TODAY, completed_at: null }), null);

// ── Applications
const app = (status, deadline, rest = {}) => ({ id: `${status}${deadline}`, role: 'Arsitek', company: 'PT A', status, deadline, ...rest });
check('applications: only an unsent one is late', ['wishlist', 'applied', 'interview', 'rejected'].map((s) => career.isLate(app(s, '2026-12-30'), TODAY)), [true, false, false, false]);
check('applications: not late on the day itself', career.isLate(app('wishlist', TODAY), TODAY), false);

// ── Perlu perhatian
const items = attentionItems({
  today: TODAY, locale: 'id', budget: { ...one, spent: 950_000, pct: 95 },
  recurring: 0,
  debts: [
    { id: 'late', name: 'Motor', next_due_date: '2026-12-05', remaining_amount: 300_000, monthly_installment: 500_000 },
    { id: 'paid', name: 'Lunas', next_due_date: '2026-12-05', remaining_amount: 0 },
    { id: 'far', name: 'Nanti', next_due_date: '2027-01-20', remaining_amount: 1 },
  ],
  goals: [
    { id: 'g', title: 'Portofolio', status: 'active', target_date: '2026-11-30' },
    { id: 'x', title: 'Selesai', status: 'done', target_date: '2026-11-30' },
  ],
  applications: [app('wishlist', '2026-12-20'), app('applied', '2026-12-20'), app('wishlist', '2027-01-02')],
  decisions: [],
}, t);
check('attention: overdue items stay, oldest first', items.map((x) => x.id), ['budget', 'goal-g', 'debt-late', 'app-wishlist2026-12-20', 'app-wishlist2027-01-02']);
check('attention: never asks more than what is left of a debt', /300\.000/.test(items[2].text), true);
check('attention: a full budget is not "over"', attentionItems({ today: TODAY, locale: 'id', budget: { ...one, spent: 1_000_000, pct: 100 }, debts: [], recurring: 0, goals: [], applications: [], decisions: [] }, t)[0].tone, 'warning');

check('attention: recurring drafts are one line', attentionItems({ today: TODAY, locale: 'id', budget: null, debts: [], recurring: 3, goals: [], applications: [], decisions: [] }, t).map((x) => [x.href, x.text]), [['/finance/recurring', '3 transaksi rutin perlu dicatat']]);

// ── Inbox
const amounts = { 'Utang ke teman 50rb': 50_000, 'bayar 1,5jt': 1_500_000, 'Rp50.000 untuk parkir': 50_000, 'beli buku 120.000.': 120_000, 'rp 7500': 7_500, 'jam 9 di lantai 2': null, 'tahun 2027': null, '5 karya': null };
check('inbox: only clear amounts are read', Object.keys(amounts).map(inbox.amountIn), Object.values(amounts));
const note = (status, converted_to = null) => ({ id: 'n', title: 'x', status, converted_to });
check('inbox: waiting, kept and archived', [note('active'), note('archived', { table: 'ideas', id: 'n' }), note('archived'), note('archived', { table: 'tasks', id: 't' }), note('active', { table: 'tasks', id: 't' })].map(inbox.noteView), ['active', 'kept', 'archived', 'archived', 'active']);
check('inbox: an unknown target is not a link', inbox.convertedTo(note('archived', { table: 'users', id: 'u' })), null);

// ── Focus goals
const goal = (id, category, priority_year) => ({ id, category, priority_year, status: 'active' });
const three = [goal('1', 'career', 2027), goal('2', 'health', 2027), goal('3', 'finance', 2027), goal('4', 'learning', null), goal('5', 'career', null)];
check('goals: a fourth area does not fit, replacing one does', [three[3], three[4]].map((g) => goals.hasFocusRoom(three, g, 2027)), [false, true]);
check('goals: another year is empty', goals.hasFocusRoom(three, three[3], 2028), true);

// ── Automatic transactions
const event = (state, amount) => ({ state, amount });
check('automation: without an amount is not counted', [event('review', 1), event('review', null), event('failed', 1), event('recorded', 1)].map(automation.readyToCheck), [true, false, true, false]);

// ── Areas
check('areas: the same area has one name', [areaLabel('Agama', t), areaLabel('Karir', t), areaLabel('Sosial & Keluarga', t)], [t(goals.GOAL_CATEGORY_LABEL.spiritual), t(goals.GOAL_CATEGORY_LABEL.career), t(goals.GOAL_CATEGORY_LABEL.relationship)]);
check('areas: an old typed area stays as it is', [areaLabel('Area lama', t), areaLabel(null, t), areaLabel('toString', t)], ['Area lama', '', 'toString']);

check('areas: old words join their area', ['Health & Fitness', 'Relationship', 'Personal Development', 'Lifestyle'].map((a) => areaLabel(a, t)), ['health', 'relationship', 'learning', 'lifestyle'].map((k) => t(goals.GOAL_CATEGORY_LABEL[k])));
check('areas: Bisnis, Pribadi, Hobi and Gaya hidup stay apart', new Set([areaKey('Personal'), areaKey('Hobbies & Kreativitas'), 'business', areaKey('Lifestyle')]).size, 4);
check('areas: a form keeps the stored word and lists no area twice', areaOptions('Health & Fitness', ['Agama', 'Kesehatan'], t).map((o) => o.value), ['Agama', 'Health & Fitness']);

// ── Principles
const rule = (id, cadence, i = 0) => ({ id, cadence, order_index: i, is_active: true, rule_text: id });
const sevenDaily = Array.from({ length: 7 }, (_, i) => rule(`d${i}`, i ? 'daily' : null, i));
const rules = [...sevenDaily, rule('w', 'weekly', 7), rule('m', 'monthly', 8), rule('y', 'yearly', 9), rule('r', 'reminder', 10)];
const ids = (list) => list.map((p) => p.id);
const week = Array.from({ length: 7 }, (_, i) => ids(principles.principlesOn(rules, [], `2027-01-0${i + 1}`)));
check('principles: three daily ones a day, no other kind', [week.every((d) => d.length === 3), week.flat().every((x) => x.startsWith('d'))], [true, true]);
check('principles: every daily one has its turn within three days', new Set(week.slice(0, 3).flat()).size, 7);
const old = [{ rule_id: 'w', date: '2026-12-30', status: 'followed' }, { rule_id: 'w', date: '2027-01-03', status: 'followed' }];
check('principles: an old daily answer stays on its day', ids(principles.principlesOn(rules, old, '2026-12-30')).includes('w'), true);
check('principles: an answer for the week is not in Sunday\'s journal', ids(principles.principlesOn(rules, old, '2027-01-03')).includes('w'), false);
check('principles: reviews ask those of their period', ['week', 'month', 'quarter', 'year'].map((p) => ids(principles.principlesForReview(rules, p))), [['w'], ['m'], [], ['y']]);
check('principles: a reminder is shown', principles.reminderOn(rules, TODAY).id, 'r');

// ── Search
const entry = (id, title, text = '', date = null) => ({ kind: 'note', id, title, text, date });
const found = [entry('text', 'Rapat', 'bahas denah rumah', '2026-12-30'), entry('old', 'Cek Denah', '', '2026-01-01'), entry('new', 'Kirim denah', '', '2026-12-01'), entry('start', 'Denah lantai 2'), entry('cafe', 'Café sudut')];
const hits = (q) => search.searchIn(found, q).map((e) => e.id);
check('search: title start, title, then text; newest first', hits('denah'), ['start', 'new', 'old', 'text']);
check('search: every word counts, in any order', hits('rumah denah'), ['text']);
check('search: accents and case do not matter', hits('CAFE'), ['cafe']);
check('search: nothing for an empty query', hits('  '), []);
check('search: the excerpt shows the word', search.excerpt(`${'a '.repeat(60)}kata kunci ${'b '.repeat(60)}`, 'kunci').includes('kata kunci'), true);
check('search: stored records give words, not photos or ids', search.wordsIn({ a: '<p>Isi</p>', photo: 'data:image/png;base64,xx', project: '00000000-0000-4000-8000-000000000001', list: ['satu', 2] }), 'Isi · satu · 2');
check('search: all twelve kinds have a source', new Set(search.SEARCH_SOURCES.map((s) => s.kind)).size, search.SEARCH_KINDS.length);

// ── Quick capture: 31 Dec 2026 is a Thursday
const read = (line) => {
  const c = readCapture(line, TODAY);
  return [c.kind, c.title, c.kind === 'transaction' ? c.amount : c.kind === 'task' ? `${c.date} ${c.start ?? ''}`.trim() : null];
};
for (const [line, want] of [
  ['makan siang 15rb', ['transaction', 'Makan siang', 15_000]],
  ['makan siang 15000', ['transaction', 'Makan siang', 15_000]],
  ['Bensin Rp50.000 kemarin', ['transaction', 'Bensin', 50_000]],
  ['revisi denah besok jam 9', ['task', 'Revisi denah', '2027-01-01 09:00']],
  ['rapat jumat depan jam 9-11', ['task', 'Rapat', '2027-01-08 09:00']],
  ['kirim berkas 3/1 pukul 14.30', ['task', 'Kirim berkas', '2027-01-03 14:30']],
  ['bayar listrik besok 200rb', ['task', 'Bayar listrik 200rb', '2027-01-01']],
  ['utang ke teman 50rb', ['note', 'utang ke teman 50rb', null]],
  ['belajar 2 jam', ['note', 'belajar 2 jam', null]],
  ['olahraga 3 kali seminggu', ['note', 'olahraga 3 kali seminggu', null]],
  ['kemarin bertemu teman lama', ['note', 'kemarin bertemu teman lama', null]],
  ['rencana 2027', ['note', 'rencana 2027', null]],
]) check(`capture: ${line}`, read(line), want);
check('capture: salary is income', [readCapture('gaji 5 juta', TODAY).income, readCapture('gaji 5 juta', TODAY).category], [true, 'Gaji']);
check('capture: the kind can be changed', readCaptureAs('note', 'makan siang 15rb', TODAY).title, 'makan siang 15rb');

// ── Tentang Saya
check('about: finance, health and journal are the private ones', about.PRIVATE_SECTIONS, ['finance', 'health', 'journal']);
const aboutData = {
  profile: [{ id: 'p', kind: 'strength', title: 'Teliti', description: 'Baris satu\nBaris dua', created_at: '' }], principles: [], compass: { vision: 'Visi contoh' },
  goals: [{ id: 'g', title: 'Aktif', status: 'active', category: 'career' }, { id: 'h', title: 'Ide', status: 'idea', category: 'career' }],
  projects: [], tasks: [], transactions: [], accounts: [], health: undefined, weights: [], workouts: [], journals: [],
};
const parts = ['profile', 'principles', 'goals'].map((s) => about.aboutSection(s, aboutData, t, 'id', TODAY));
check('about: only active goals', parts[2].groups[0].lines.map((l) => l.text), ['Aktif']);
check('about: markdown leaves out empty sections and keeps line breaks in the item', about.aboutMarkdown('Judul', 'Catatan', parts.slice(0, 2)),
  `# Judul\n\nCatatan\n\n## ${t('sf_tab_profile')}\n\n### ${t('sf_kind_strength')}\n\n- Teliti\n  - Baris satu\n    Baris dua\n`);

// ── Backup reminder
check('backup: due when never made or older than 30 days', [null, '2026-11-30T05:00:00Z', '2026-12-01T05:00:00Z', 'rusak'].map((d) => backup.backupDue(d, TODAY)), [true, true, false, true]);

console.log(failures ? `\n${failures} failed` : '\nAll passed');
process.exit(failures ? 1 : 0);
