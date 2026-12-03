'use client';

// Component catalog for development: every component in src/components/ui,
// in its states. Not reachable in production builds.
import { useState } from 'react';
import { notFound } from 'next/navigation';
import { todayISO } from '@/lib/date';
import { useTheme } from '@/lib/hooks/useTheme';
import { PageHeader } from '@/components/ui/PageHeader';
import { SubNav } from '@/components/ui/SubNav';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Card, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { NumberInput } from '@/components/ui/NumberInput';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { DatePicker, TimeInput } from '@/components/ui/DatePicker';
import { Checkbox, Switch } from '@/components/ui/Checkbox';
import { Sheet } from '@/components/ui/Sheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton, SkeletonList } from '@/components/ui/Skeleton';
import { Badge } from '@/components/ui/Badge';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import type { PeriodType } from '@/lib/period';

export default function UiCatalogPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Catalog />;
}

function Catalog() {
  const toast = useToast();
  const { theme, toggle } = useTheme();
  const [view, setView] = useState<'list' | 'board'>('list');
  const [done, setDone] = useState(false);
  const [on, setOn] = useState(true);
  const [money, setMoney] = useState<number | null>(1250000);
  const [num, setNum] = useState<number | null>(72.5);
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('09:00');
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [rows, setRows] = useState(['Kirim laporan', 'Bayar listrik', 'Telepon Ibu']);
  const [period, setPeriod] = useState<{ type: PeriodType; anchor: string }>({ type: 'month', anchor: todayISO() });

  const remove = (name: string) => {
    const before = rows;
    setRows(rows.filter((r) => r !== name));
    toast.undoable(`"${name}" dihapus`, { onUndo: () => setRows(before), onCommit: () => undefined });
  };

  return (
    <div className="mx-auto max-w-content space-y-8 pb-24">
      <PageHeader
        title="Katalog komponen"
        description="Semua komponen di src/components/ui. Hanya di mode pengembangan."
        actions={
          <>
            <IconButton icon={theme === 'dark' ? 'sun' : 'moon'} label="Ganti tema" variant="secondary" onClick={toggle} />
            <Button variant="primary" icon="plus" onClick={() => setSheet(true)}>
              Tambah tugas
            </Button>
          </>
        }
      />
      <SubNav
        label="Contoh sub-navigasi"
        items={[
          { href: '/dev/ui', label: 'Komponen' },
          { href: '/dev/ui/x', label: 'Lainnya', count: 4 },
        ]}
      />

      <section className="space-y-3">
        <h2 className="text-title">Tombol</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary">Simpan</Button>
          <Button variant="accent" icon="plus">Tambah cepat</Button>
          <Button>Batal</Button>
          <Button variant="ghost">Lewati</Button>
          <Button variant="danger" icon="trash">
            Hapus
          </Button>
          <Button variant="primary" loading>
            Menyimpan
          </Button>
          <Button disabled>Nonaktif</Button>
          <Button size="sm">Kecil</Button>
          <Button size="lg" variant="primary">
            Besar
          </Button>
          <IconButton icon="edit" label="Edit" />
          <IconButton icon="trash" label="Hapus" variant="danger" />
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard label="Pengeluaran bulan ini" value="Rp 4.250.000" hint="62% dari anggaran" />
        <StatCard label="Habit hari ini" value="3" unit="/ 5" tone="success" href="/dev/ui" />
        <StatCard label="Tugas terlambat" value="2" tone="danger" />
      </section>

      <Card>
        <CardHeader title="Tugas hari ini" meta="3 tersisa" linked />
        <ProgressBar value={2} max={5} label="Selesai" detail="2/5" />
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge>Netral</Badge>
          <Badge tone="primary">Proyek A</Badge>
          <Badge tone="accent">Sesuai rencana</Badge>
          <Badge tone="success">Selesai</Badge>
          <Badge tone="warning">Tenggat besok</Badge>
          <Badge tone="danger">Tinggi</Badge>
        </div>
      </Card>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label="Tampilan"
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: 'Daftar' },
              { value: 'board', label: 'Papan', count: 3 },
            ]}
          />
          <DateNavigator value={date} onChange={setDate} />
        </div>
        <PeriodNavigator type={period.type} anchor={period.anchor} onChange={(type, anchor) => setPeriod({ type, anchor })} types={['week', 'month', 'quarter', 'year']} />
        <ListSection title="Hari ini" meta={`${rows.length} tugas`}>
          <List label="Tugas">
            {rows.map((r) => (
              <ListItem
                key={r}
                title={r}
                meta={
                  <>
                    <span>Proyek A</span>
                    <span>09.00</span>
                  </>
                }
                leading={<Checkbox checked={false} onCheckedChange={() => remove(r)} aria-label={`Selesaikan ${r}`} />}
                trailing={<Badge tone="danger">Tinggi</Badge>}
                onClick={() => setSheet(true)}
                actions={[
                  { label: 'Edit', icon: 'edit', onSelect: () => setSheet(true) },
                  { label: 'Hapus', icon: 'trash', tone: 'danger', onSelect: () => remove(r) },
                ]}
              />
            ))}
          </List>
        </ListSection>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Field label="Judul" required hint="Singkat dan jelas">
          <Input placeholder="Contoh: Kirim laporan" />
        </Field>
        <Field label="Kategori" error="Pilih kategori">
          <Select placeholder="Pilih…" options={[{ value: 'a', label: 'Makanan & Minuman' }, { value: 'b', label: 'Transportasi' }]} />
        </Field>
        <Field label="Nominal">
          <MoneyInput value={money} onValueChange={setMoney} />
        </Field>
        <Field label="Berat badan">
          <NumberInput value={num} onValueChange={setNum} decimal unit="kg" />
        </Field>
        <Field label="Tanggal">
          <DatePicker value={date} onValueChange={setDate} />
        </Field>
        <Field label="Jam mulai">
          <TimeInput value={time} onValueChange={setTime} />
        </Field>
        <Field label="Catatan" className="md:col-span-2">
          <Textarea placeholder="Tulis di sini…" />
        </Field>
        <Checkbox checked={done} onCheckedChange={setDone} label="Kirim laporan" description="Proyek A · hari ini" />
        <Switch checked={on} onCheckedChange={setOn} label="Tampilkan di Google Calendar" description="Acara ikut dibuat di kalender Google" />
      </section>

      <section className="flex flex-wrap gap-2">
        <Button onClick={() => toast.success('Tugas tersimpan')}>Toast sukses</Button>
        <Button onClick={() => toast.error('Tidak bisa menyimpan', () => toast.info('Mencoba lagi…'))}>Toast error</Button>
        <Button variant="danger" onClick={() => setConfirm(true)}>
          Konfirmasi hapus
        </Button>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <EmptyState
          title="Belum ada tugas hari ini"
          description="Tambahkan tugas pertama, atau pindahkan dari Inbox."
          action={{ label: 'Tambah tugas', onClick: () => setSheet(true) }}
        />
        <ErrorState onRetry={() => toast.info('Memuat ulang…')} />
        <Card>
          <SkeletonList rows={3} label="Memuat" />
        </Card>
        <Card>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="mt-3 h-20 w-full" />
        </Card>
      </section>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Tambah tugas"
        onSubmit={(e) => {
          e.preventDefault();
          setSheet(false);
          toast.success('Tugas tersimpan');
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setSheet(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary">
              Simpan
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Judul" required>
            <Input />
          </Field>
          <Field label="Tanggal">
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => toast.success('Habit dihapus')}
        title="Hapus habit “Olahraga”?"
        description="Habit ini dan 214 riwayat centangnya akan dihapus."
      />
    </div>
  );
}
