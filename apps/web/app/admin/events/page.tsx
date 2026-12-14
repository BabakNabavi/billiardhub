'use client';

import { Button } from '../../../components/ui/Button';
import { AdminHeader } from '../../../components/admin/AdminHeader';
import { useState, useEffect } from 'react';
import { ask } from '../../../lib/ui/dialogs'
import { useRouter } from 'next/navigation';
import { useAuthStore } from '../../../store/auth.store';
import { Trophy, Plus, X, Save, Edit, Trash2 } from 'lucide-react';
import ProvinceCitySelect from '../../../components/ProvinceCitySelect';
import { listContent, createContent, updateContent, deleteContent } from '../../../lib/admin/content-client';

/* شکل ردیف دیتابیس (snake_case) — جدول `events` در مهاجرت ۰۲۵ */
interface DbEvent {
  id: string;
  title?: string; description?: string; category?: string; sport?: string;
  location?: string; province?: string; city?: string;
  start_date?: string; end_date?: string;
  max_participants?: number; prize?: string; organizer?: string;
  registration_open?: boolean; status?: string;
  [k: string]: unknown;
}

interface EventItem {
  id: string;
  title: string;
  description: string;
  category: string;
  sport: string;
  location: string;
  province?: string;
  city: string;
  startDate: string;
  endDate: string;
  maxParticipants: number;
  prize: string;
  organizer: string;
  registrationOpen: boolean;
  status: string;
}

const categories = [
  { value: 'club', label: 'باشگاهی' },
  { value: 'provincial', label: 'استانی' },
  { value: 'national', label: 'کشوری' },
  { value: 'open', label: 'آزاد' },
  { value: 'international', label: 'بین‌المللی' },
];

const sports = [
  { value: 'snooker', label: 'اسنوکر' },
  { value: 'pocket', label: 'پاکت بیلیارد' },
  { value: 'highball', label: 'هی‌بال' },
];

// شهر/استان از ProvinceCitySelect می‌آید — لیست هاردکد حذف شد (single source of truth)

const emptyForm = {
  title: '', description: '', category: 'national', sport: 'snooker',
  location: '', province: 'تهران', city: 'تهران', startDate: '', endDate: '',
  maxParticipants: 32, prize: '', organizer: '', registrationOpen: true, status: 'upcoming',
};


export default function AdminEventsPage() {
  const router = useRouter();
  const { user, _hydrated, authChecked } = useAuthStore();
  /* خالی شروع می‌شود. پیش‌تر با دو مسابقه‌ی ساختگی («قهرمانی اسنوکر
     ایران ۱۴۰۳» و «لیگ پاکت دسته برتر») پر می‌شد که هیچ‌وقت در
     دیتابیس نبودند و ادمین فکر می‌کرد داده‌ی واقعی است. */
  const [events, setEvents] = useState<EventItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<typeof emptyForm>(emptyForm);
  const [err, setErr] = useState('');

  /* گارد بعد از hydrate — وگرنه ادمین موقع رفرش بی‌دلیل bounce می‌شد */
  useEffect(() => {
    if (_hydrated && authChecked && (!user || user.primaryRole !== 'admin')) router.push('/');
  }, [_hydrated, authChecked, user, router]);

  /* ستون‌های دیتابیس snake_case‌اند و این صفحه camelCase */
  const fromDb = (r: DbEvent): EventItem => ({
    id: r.id,
    title: r.title ?? '', description: r.description ?? '',
    category: r.category ?? 'national', sport: r.sport ?? 'snooker',
    location: r.location ?? '', province: r.province ?? '', city: r.city ?? '',
    startDate: r.start_date ?? '', endDate: r.end_date ?? '',
    maxParticipants: Number(r.max_participants) || 0,
    prize: r.prize ?? '', organizer: r.organizer ?? '',
    registrationOpen: r.registration_open !== false,
    status: r.status ?? 'upcoming',
  });

  const refresh = async () => {
    const rows = await listContent<DbEvent>('events');
    setEvents(rows.map(fromDb));
  };

  useEffect(() => {
    if (_hydrated && user?.primaryRole === 'admin') void refresh();
  }, [_hydrated, user?.primaryRole]);

  if (!_hydrated) return null;
  if (!user || user.primaryRole !== 'admin') return null;

  const set = (name: string, value: any) => setForm(f => ({ ...f, [name]: value }));

  const handleEdit = (item: EventItem) => {
    setEditingId(item.id);
    setForm({ ...item, province: item.province ?? '' });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!(await ask('این مسابقه حذف شود؟'))) return;
    if (await deleteContent('events', id)) setEvents(evts => evts.filter(e => e.id !== id));
    else setErr('حذف انجام نشد');
  };

  const handleSave = async () => {
    if (!form.title.trim()) { setErr('عنوان مسابقه الزامی است'); return; }
    if (!form.startDate)    { setErr('تاریخ شروع الزامی است'); return; }
    setErr('');

    /* نام ستون‌های دیتابیس snake_case است؛ فرم camelCase */
    const payload = {
      title: form.title, description: form.description,
      category: form.category, sport: form.sport,
      location: form.location, province: form.province, city: form.city,
      start_date: form.startDate, end_date: form.endDate || null,
      max_participants: form.maxParticipants, prize: form.prize,
      organizer: form.organizer, registration_open: form.registrationOpen,
      status: form.status,
    };

    const res = editingId
      ? await updateContent<DbEvent>('events', editingId, payload)
      : await createContent<DbEvent>('events', payload);

    if (!res.ok) { setErr(res.message ?? 'ذخیره انجام نشد'); return; }

    await refresh();
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const statusColors: Record<string, string> = {
    upcoming: 'bg-blue-100 text-blue-700',
    ongoing: 'bg-green-100 text-green-700',
    finished: 'bg-gray-100 text-gray-600',
  };

  const statusLabels: Record<string, string> = {
    upcoming: 'آینده',
    ongoing: 'در حال برگزاری',
    finished: 'پایان یافته',
  };

  return (
    <main className="adm-page">
      <AdminHeader
        icon={<Trophy size={26} className="text-gold-text" aria-hidden />}
        title="مدیریت مسابقات"
        actions={
          <Button variant="primary" icon={<Plus size={16} aria-hidden />}
            onClick={() => { setShowForm(true); setEditingId(null); setForm(emptyForm); }}>
            مسابقه جدید
          </Button>
        } />

      {/* ── هشدار «هنوز جایی نمایش داده نمی‌شود» ──
          صفحه‌ی عمومی /events به /tournaments هدایت می‌شود (تصمیم
          قبلی، چون محتوایش ساختگی بود). پس هرچه این‌جا ساخته شود در
          جدول `events` می‌نشیند و هیچ صفحه‌ی عمومی آن را نمی‌خواند.
          بدون این هشدار، ادمین رویداد می‌سازد، «ذخیره شد» می‌بیند و
          هرگز نمی‌فهمد چرا در سایت پیدا نمی‌شود — همان الگویی که در
          رنکینگ و اخبار اتفاق افتاد. */}
      <div className="mb-5 rounded-xl border px-4 py-3 text-sm font-semibold leading-7"
        style={{ background: 'rgba(10,102,194,0.10)', borderColor: 'rgba(10,102,194,0.34)', color: '#0A66C2' }}>
        رویدادهایی که این‌جا می‌سازید فعلا در سایت نمایش داده نمی‌شوند —
        نشانی <span className="bh-latin">/events</span> به صفحه‌ی «مسابقات»
        هدایت می‌شود، برای مسابقه‌ای که باید عمومی دیده شود، از
        «مسابقات باشگاه‌ها» استفاده کنید
      </div>

      {err && (
        <div role="alert" className="rounded-card border px-4 py-3 text-sm font-semibold"
          style={{ background: 'rgba(178,59,46,0.06)', borderColor: 'rgba(178,59,46,0.28)', color: '#B23B2E' }}>
          {err}
        </div>
      )}

      {/* فرم */}
      {showForm && (
        <div className="adm-card border-gold/40">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-gray-800">{editingId ? 'ویرایش مسابقه' : 'مسابقه جدید'}</h2>
            <button aria-label="بستن فرم" onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600">
              <X size={20} />
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">عنوان مسابقه *</label>
              <input type="text" value={form.title} onChange={e => set('title', e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                placeholder="مثال: مسابقات قهرمانی اسنوکر ایران" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">توضیحات</label>
              <textarea value={form.description} onChange={e => set('description', e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                rows={3} placeholder="توضیحات مسابقه..." />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">رشته</label>
                <select value={form.sport} onChange={e => set('sport', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                  {sports.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">دسته</label>
                <select value={form.category} onChange={e => set('category', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                  {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">وضعیت</label>
                <select value={form.status} onChange={e => set('status', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep">
                  <option value="upcoming">آینده</option>
                  <option value="ongoing">در حال برگزاری</option>
                  <option value="finished">پایان یافته</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">محل برگزاری</label>
                <input type="text" value={form.location} onChange={e => set('location', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                  placeholder="مثال: سالن المپیک" />
              </div>
              <div className="sm:col-span-2">
                <ProvinceCitySelect
                  value={{ province: form.province || '', city: form.city }}
                  onChange={v => setForm(f => ({ ...f, province: v.province, city: v.city }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">تاریخ شروع</label>
                <input type="text" value={form.startDate} onChange={e => set('startDate', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                  placeholder="۱۴۰۳/۰۶/۱۵" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">تاریخ پایان</label>
                <input type="text" value={form.endDate} onChange={e => set('endDate', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                  placeholder="۱۴۰۳/۰۶/۲۲" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">حداکثر شرکت‌کننده</label>
                <input type="number" value={form.maxParticipants} onChange={e => set('maxParticipants', parseInt(e.target.value))}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">جایزه</label>
                <input type="text" value={form.prize} onChange={e => set('prize', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                  placeholder="مثال: ۵۰۰ میلیون تومان" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">برگزارکننده</label>
                <input type="text" value={form.organizer} onChange={e => set('organizer', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-deep"
                  placeholder="مثال: فدراسیون بیلیارد ایران" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.registrationOpen}
                  onChange={e => set('registrationOpen', e.target.checked)}
                  className="accent-gold-deep w-4 h-4" />
                <span className="text-sm font-medium text-gray-700">ثبت‌نام باز است</span>
              </label>
              <button onClick={handleSave}
                className="bg-ink text-white px-6 py-2.5 rounded-xl font-semibold hover:bg-ink-2 flex items-center gap-2">
                <Save size={16} />
                {editingId ? 'ذخیره تغییرات' : 'ثبت مسابقه'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* لیست مسابقات */}
      <div className="space-y-3">
        {events.map(event => (
          <div key={event.id} className="bg-white rounded-2xl border border-gray-100 p-5 hover:border-green-200 hover:shadow-sm transition-all">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[event.status]}`}>
                    {statusLabels[event.status]}
                  </span>
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    {categories.find(c => c.value === event.category)?.label}
                  </span>
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                    {sports.find(s => s.value === event.sport)?.label}
                  </span>
                  {event.registrationOpen && (
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">ثبت‌نام باز</span>
                  )}
                </div>
                <h3 className="font-semibold text-gray-800 mb-1">{event.title}</h3>
                <div className="flex flex-wrap gap-4 text-xs text-gray-500">
                  <span>📍 {event.location}، {event.city}</span>
                  <span>📅 {event.startDate} تا {event.endDate}</span>
                  <span>👥 حداکثر {event.maxParticipants.toLocaleString('fa-IR')} نفر</span>
                  <span className="text-amber-600">🏆 {event.prize}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button aria-label="ویرایش رویداد" onClick={() => handleEdit(event)}
                  className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-xl transition-colors">
                  <Edit size={16} />
                </button>
                <button aria-label="حذف رویداد" onClick={() => handleDelete(event.id)}
                  className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}