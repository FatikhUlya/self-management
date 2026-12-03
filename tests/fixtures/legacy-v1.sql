-- Fixture: data in the v1 (pre-030) format, covering every case 030 handles.
-- Loaded after migrations 001–027 by scripts/test-migration.mjs. Fake data only.

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000000001', 'a@example.test'),
  ('00000000-0000-4000-a000-000000000002', 'b@example.test');
INSERT INTO public.users (id, email) VALUES
  ('00000000-0000-4000-a000-000000000001', 'a@example.test'),
  ('00000000-0000-4000-a000-000000000002', 'b@example.test')
ON CONFLICT (id) DO NOTHING;

-- OKR goals and objectives
INSERT INTO public.goals (id, user_id, title, category, current_value, target_value, unit, target_date, progress, key_results) VALUES
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'Naik jabatan', 'Career & Work', 2, 5, 'proyek', '2026-12-31', 40,
   '[{"id":"k1","title":"Selesaikan sertifikasi","targetValue":1,"currentValue":1,"unit":"sertifikat"},{"id":"k2","title":"Pimpin proyek","targetValue":"3","currentValue":"","unit":"proyek"}]'),
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'Rutin ibadah', 'Mindfulness & Spiritual', NULL, NULL, NULL, NULL, 100, NULL);
INSERT INTO public.objectives (id, user_id, goal_id, title, description, status) VALUES
  ('11000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 'Kuasai SQL', 'Lewat kursus', 'active'),
  ('11000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', NULL, 'Tanpa induk', NULL, 'cancelled');

INSERT INTO public.projects (id, user_id, name, status, goal_id) VALUES
  ('12000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'Proyek A', 'active', '10000000-0000-4000-a000-000000000001');

-- Tasks in every old status and priority
INSERT INTO public.tasks (id, user_id, project_id, title, due, priority, status, goal_id, objective_id) VALUES
  ('13000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '12000000-0000-4000-a000-000000000001', 'T inbox', NULL, 'P1', 'inbox', '10000000-0000-4000-a000-000000000001', NULL),
  ('13000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', NULL, 'T planned', '2026-11-30', 'P2', 'planned', NULL, '11000000-0000-4000-a000-000000000001'),
  ('13000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', NULL, 'T today', '2026-12-01', 'P3', 'today', NULL, NULL),
  ('13000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001', NULL, 'T progress', NULL, 'High', 'in_progress', NULL, NULL),
  ('13000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', NULL, 'T blocked', NULL, 'Low', 'blocked', NULL, NULL),
  ('13000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001', NULL, 'T completed', NULL, 'Medium', 'completed', NULL, NULL),
  ('13000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001', NULL, 'T cancelled', NULL, 'Medium', 'cancelled', NULL, NULL),
  ('13000000-0000-4000-a000-000000000008', '00000000-0000-4000-a000-000000000002', NULL, 'B todo', NULL, 'Medium', 'todo', NULL, NULL);

-- Agenda: two tasks, a Google event, a Life OS event pushed to Google
INSERT INTO public.next_day_plans (id, user_id, date, title, kind, start_time, end_time, priority, area, notes, status, google_event_id) VALUES
  ('14000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '2026-12-02', 'Agenda tugas', 'task', '09:00', '10:00', 'High', 'Kerja', 'catatan', 'scheduled', NULL),
  ('14000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '2026-12-01', 'Agenda selesai', 'task', '07:00', '07:30', 'Low', NULL, NULL, 'done', NULL),
  ('14000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', '2026-12-02', 'Rapat Google', 'event', '13:00', '14:00', 'Medium', 'Google Calendar', 'Diimpor dari Google Calendar', 'scheduled', 'g-123'),
  ('14000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001', '2026-12-03', 'Acara Life OS', 'event', '08:00', '09:00', 'Medium', 'Pribadi', NULL, 'scheduled', 'g-456');

-- Growth goal with milestones
INSERT INTO public.growth_goals (id, user_id, domain_key, source, current_state, target_state, smart_specific, smart_relevant, status, target_date) VALUES
  ('15000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'discipline', 'self', 'Sering menunda', 'Mulai tepat waktu', 'Mulai kerja jam 8', 'Biar karier naik', 'in_progress', '2027-03-31');
INSERT INTO public.growth_goal_milestones (id, goal_id, title, is_completed, sort_order) VALUES
  ('15100000-0000-4000-a000-000000000001', '15000000-0000-4000-a000-000000000001', 'Seminggu tepat waktu', true, 1),
  ('15100000-0000-4000-a000-000000000002', '15000000-0000-4000-a000-000000000001', 'Sebulan tepat waktu', false, 2);

-- Journal, evening review, daily review, notebook records
INSERT INTO public.journals (id, user_id, date, mood, win, reflection) VALUES
  ('16000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '2026-11-30', 4, 'Selesai laporan', 'Hari baik');
INSERT INTO public.daily_plans (id, user_id, date, mit_task_id, morning_checkin, daily_review, distraction_notes) VALUES
  ('17000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '2026-11-30', '13000000-0000-4000-a000-000000000001',
   '{"intention":"Fokus"}', '{"wins":"Olahraga pagi","lessons":"Rating: 4/5"}', 'HP'),
  ('17000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '2026-11-29', NULL, '{"intention":"Santai"}', NULL, NULL);
INSERT INTO public.reviews (id, user_id, date, period, score, wins, lessons, challenges, focus) VALUES
  ('18000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '2026-11-28', 'daily', 7, 'Menang kecil', 'Tidur cukup', NULL, 'Besok olahraga'),
  ('18000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '2026-11-26', 'weekly', 8, 'Minggu lancar', NULL, 'Macet', NULL),
  ('18000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', '2026-11-15', 'monthly', 6, 'Bulan oke', 'Hemat', NULL, NULL);
INSERT INTO public.life_records (id, user_id, kind, date, title, data) VALUES
  ('19000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'daily', '2026-11-30', NULL, '{"water":6,"prayers":{"subuh":true},"stress":3}'),
  ('19000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'daily', '2026-11-27', NULL, '{"water":8}'),
  ('19000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', 'period_review', '2026-11-01', 'Evaluasi November', '{"periodType":"month","score":7,"wins":"Lain","stop":"Begadang"}'),
  ('19000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001', 'period_review', '2026-10-01', 'Kuartal 4', '{"periodType":"quarter","score":8,"focus":"Kesehatan"}'),
  ('19000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', 'decision', '2026-11-01', 'Keputusan', '{}');

-- Rule check-ins: three clicks on the same day, one on another day
INSERT INTO public.self_rules (id, user_id, rule_text) VALUES
  ('1a000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'Tidur sebelum jam 11');
INSERT INTO public.rule_compliance_logs (id, user_id, rule_id, date, status, created_at) VALUES
  ('1a100000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '1a000000-0000-4000-a000-000000000001', '2026-11-30', 'missed', '2026-11-30 21:00+07'),
  ('1a100000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '1a000000-0000-4000-a000-000000000001', '2026-11-30', 'followed', '2026-11-30 22:00+07'),
  ('1a100000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', '1a000000-0000-4000-a000-000000000001', '2026-11-30', 'followed', '2026-11-30 22:05+07'),
  ('1a100000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001', '1a000000-0000-4000-a000-000000000001', '2026-11-29', 'followed', '2026-11-29 22:00+07');

-- Money
INSERT INTO public.financial_accounts (id, user_id, name, opening_balance) VALUES
  ('1b000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'BCA', 1000000),
  ('1b000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'Dompet', 100000),
  ('1b000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000002', 'BCA', 50000);
INSERT INTO public.transactions (id, user_id, date, title, amount, type, category, account) VALUES
  ('1c000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', '2026-11-25', 'Gaji November', 5000000, 'income', 'Gaji Pokok', 'BCA'),
  ('1c000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', '2026-11-26', 'Makan siang', 50000, 'expense', 'Makanan & Minuman', 'Dompet'),
  ('1c000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', '2026-11-26', 'Sepatu', 300000, 'expense', 'Belanja & Hiburan', 'bca'),
  -- two identical transfers on the same day, each with its fee
  ('1c000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000001', '2026-11-27', 'Transfer ke Dompet: Tarik tunai', 200000, 'expense', 'Transfer', 'BCA'),
  ('1c000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000001', '2026-11-27', 'Transfer dari BCA: Tarik tunai', 200000, 'income', 'Transfer', 'Dompet'),
  ('1c000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000001', '2026-11-27', 'Biaya Admin Transfer: Tarik tunai', 2500, 'expense', 'Biaya Admin', 'BCA'),
  ('1c000000-0000-4000-a000-000000000007', '00000000-0000-4000-a000-000000000001', '2026-11-27', 'Transfer ke Dompet: Tarik tunai', 200000, 'expense', 'Transfer', 'BCA'),
  ('1c000000-0000-4000-a000-000000000008', '00000000-0000-4000-a000-000000000001', '2026-11-27', 'Transfer dari BCA: Tarik tunai', 200000, 'income', 'Transfer', 'Dompet'),
  -- transfer to an account that is not in the account list (two spellings)
  ('1c000000-0000-4000-a000-000000000009', '00000000-0000-4000-a000-000000000001', '2026-11-28', 'Transfer ke Jago: Tabung', 100000, 'expense', 'Transfer', 'BCA'),
  ('1c000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000001', '2026-11-28', 'Transfer dari BCA: Tabung', 100000, 'income', 'Transfer', 'jago'),
  ('1c000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000001', '2026-11-29', 'Bunga', 1000, 'income', 'Investasi & Dividen', 'Jago'),
  -- half of a transfer whose other half was deleted: stays as it is
  ('1c000000-0000-4000-a000-000000000012', '00000000-0000-4000-a000-000000000001', '2026-11-29', 'Transfer dari Dompet: Sisa', 20000, 'income', 'Transfer', 'BCA'),
  -- no account
  ('1c000000-0000-4000-a000-000000000013', '00000000-0000-4000-a000-000000000001', '2026-11-29', 'Parkir', 2000, 'expense', 'Transportasi', ''),
  ('1c000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000002', '2026-11-29', 'Kursus', 150000, 'expense', 'Pendidikan & Skill', 'BCA');
INSERT INTO public.budgets (id, user_id, category, limit_amount, period) VALUES
  ('1d000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'Belanja & Hiburan', 500000, 'monthly'),
  ('1d000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'Belanja & Kebutuhan', 700000, 'monthly'),
  ('1d000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000001', 'Pendidikan & Skill', 200000, 'monthly');
INSERT INTO public.financial_goals (id, user_id, title, target_amount, current_amount, linked_account_name) VALUES
  ('1e000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'Dana darurat', 10000000, 0, 'bca');
