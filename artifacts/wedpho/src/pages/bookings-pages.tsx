import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'wouter';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Form, FormSubmissionError } from '@/components/ui/form';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  LockKeyhole,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useGetDashboard,
  useGetMyAccount,
  useListMyBookings,
  useGetBooking,
  useActOnBooking,
  useListBookingPhotos,
  useRequestPhotoDownload,
  useCreatePrintOrder,
  useCreateReview,
  useGetPhotographer,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  getGetDashboardQueryKey,
  getListMyBookingsQueryKey,
  getGetBookingQueryKey,
  getListBookingPhotosQueryKey,
  getListMyPrintOrdersQueryKey,
  getListPhotographerReviewsQueryKey,
  getGetPhotographerQueryKey,
} from '@workspace/api-client-react';
import type { Booking, BookingDetailsUpdateInput } from '@workspace/api-client-react';
import { PREDEFINED_CANCEL_REASONS, useI18n } from '@/lib/i18n';
import {
  Button,
  Card,
  ConfirmDialog,
  Empty,
  ErrorState,
  Loading,
  PageTitle,
  StatusPill,
} from '@/components/shared';

interface UploadQueueItem {
  localId: string;
  file: File;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  progress: number;
  sessionId?: string;
  error?: string;
}

interface PrintDraftRow {
  photoId: number;
  printSizeId: number;
  quantity: number;
}

export function DashboardPage() {
  const { bi, statusLabel } = useI18n();
  const dash = useGetDashboard();
  const account = useGetMyAccount({ query: { retry: false } });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const qc = useQueryClient();

  const isPhotographer = account.data?.role === 'Photographer';
  const navPhoto = [
    { href: '/photographer/profile', label: bi('Studio profile', 'ملف الاستوديو') },
    { href: '/photographer/packages', label: bi('Packages', 'الباقات') },
    { href: '/photographer/availability', label: bi('Availability', 'التوفر') },
  ];

  if (dash.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-12">
        <Loading />
      </div>
    );
  }
  if (dash.isError) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-12">
        <PageTitle eyebrow={bi('Your workspace', 'مساحة العمل')} title={bi('Welcome to Wedpho', 'مرحباً بكم في ويدفو')} />
        <ErrorState
          retry={() => dash.refetch()}
          message={bi('Sign in to see your workspace and booking activity.', 'سجّل الدخول لعرض مساحة العمل والحجوزات.')}
        />
        <Link
          href="/sign-in"
          className="mt-4 inline-flex rounded-full bg-primary px-5 py-3 text-xs text-primary-foreground"
          data-testid="link-dashboard-sign-in"
        >
          {bi('Sign in', 'تسجيل الدخول')}
        </Link>
      </div>
    );
  }

  const d = dash.data!;
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={
          d.role === 'Photographer'
            ? bi('Studio workspace', 'مساحة الاستوديو')
            : d.role === 'Admin'
              ? bi('Operations', 'العمليات')
              : bi('Your wedding, in one place', 'زفافكما في مكان واحد')
        }
        title={bi(
          `Good to see you${account.data?.fullName ? `, ${account.data.fullName.split(' ')[0]}` : ''}.`,
          `أهلاً بك${account.data?.fullName ? `، ${account.data.fullName.split(' ')[0]}` : ''}.`,
        )}
        sub={
          d.role === 'Photographer'
            ? bi('A clear view of requests, customer records, and upcoming dates.', 'نظرة شاملة على الطلبات وسجلات العملاء والمواعيد القادمة.')
            : bi('Your requests, confirmed dates, and delivered photographs — all together.', 'طلباتكم والمواعيد المؤكدة والصور المسلمة في مكان واحد.')
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {d.role === 'Admin' && (
              <Link
                href="/admin"
                className="rounded-full border border-border bg-card px-5 py-3 text-xs font-semibold"
                data-testid="link-dashboard-admin"
              >
                {bi('Admin desk', 'لوحة الإدارة')}
              </Link>
            )}
            <Link
              href="/bookings"
              className="rounded-full bg-primary px-5 py-3 text-xs font-semibold text-primary-foreground"
              data-testid="link-dashboard-bookings"
            >
              {bi('View bookings', 'عرض الحجوزات')} <ArrowRight className="inline ltr:ml-2 rtl:mr-2 rtl:rotate-180" size={14} />
            </Link>
          </div>
        }
      />

      {isPhotographer && (
        <div className="mb-8 flex flex-wrap gap-2">
          {navPhoto.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full border border-border bg-card px-4 py-2.5 text-xs"
              data-testid={`link-workspace-${l.href}`}
            >
              {l.label} <ArrowRight className="inline ltr:ml-2 rtl:mr-2 rtl:rotate-180" size={12} />
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          [bi('Pending requests', 'طلبات قيد الانتظار'), d.pendingBookings, bi('Needs a reply', 'بانتظار الرد'), 'pending-requests'],
          [bi('Confirmed dates', 'مواعيد مؤكدة'), d.confirmedBookings, bi('On the calendar', 'على التقويم'), 'confirmed-dates'],
          [bi('Completed stories', 'حجوزات مكتملة'), d.completedBookings, bi('Ready to review', 'جاهزة للتقييم'), 'completed-stories'],
        ].map(([label, value, note, testKey], i) => (
          <Card key={String(testKey)} className={i === 0 ? 'bg-primary text-primary-foreground' : ''}>
            <p className={`text-xs ${i === 0 ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>{label}</p>
            <div className="mt-2 flex items-end justify-between">
              <strong className="font-mono text-4xl" data-testid={`metric-${testKey}`}>
                {value}
              </strong>
              <span className={`text-[10px] ${i === 0 ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
                {note}
              </span>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_.65fr]">
        <Card>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('In motion', 'قيد المتابعة')}</p>
              <h2 className="mt-2 font-editorial text-3xl">{bi('Recent bookings', 'أحدث الحجوزات')}</h2>
            </div>
            <Link href="/bookings" className="text-xs text-accent" data-testid="link-all-bookings">
              {bi('All bookings', 'كل الحجوزات')} <ArrowRight className="inline ltr:ml-1 rtl:mr-1 rtl:rotate-180" size={13} />
            </Link>
          </div>
          {d.bookings.length ? (
            <div className="grid gap-2">
              {d.bookings.slice(0, 6).map((b) => (
                <Link
                  key={b.id}
                  href={`/bookings/${b.id}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border px-4 py-4 transition hover:bg-secondary/45 sm:flex-row sm:items-center"
                  data-testid={`row-dashboard-booking-${b.id}`}
                >
                  <div>
                    <p className="text-sm font-semibold">{d.role === 'Photographer' ? b.coupleNames : b.photographerName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {b.eventDate}{b.eventTime ? ` · ${b.eventTime}` : ''} · {b.locations.join(' / ')}
                    </p>
                  </div>
                  <span className="w-fit rounded-full bg-secondary px-3 py-1.5 text-[10px] font-semibold">
                    {statusLabel(b.status)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              title={bi('A little room to breathe', 'لا توجد حجوزات بعد')}
              hint={bi('New requests and confirmed dates will show up here.', 'ستظهر الطلبات والمواعيد المؤكدة هنا.')}
              action={
                <Link href="/" className="text-xs text-accent" data-testid="link-dashboard-discover">
                  {bi('Discover photographers', 'استكشف المصورين')}
                </Link>
              }
            />
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('From Wedpho', 'الإشعارات')}</p>
              <h2 className="mt-2 font-editorial text-3xl">{bi('Your updates', 'التحديثات')}</h2>
            </div>
            {d.notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={() =>
                  markAllRead.mutate(undefined, {
                    onSuccess: () => void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }),
                  })
                }
                className="text-[11px] text-accent underline"
                data-testid="button-mark-all-read"
              >
                {bi('Mark all read', 'تحديد الكل كمقروء')}
              </button>
            )}
          </div>
          <div className="mt-5 grid gap-4">
            {d.notifications.length ? (
              d.notifications.slice(0, 8).map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.read) {
                      markRead.mutate(
                        { notificationId: n.id },
                        { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }) },
                      );
                    }
                  }}
                  className="cursor-pointer border-t border-border pt-3"
                  data-testid={`notification-${n.id}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold">{n.title}</p>
                    {!n.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{n.message}</p>
                  {n.link && (
                    <Link href={n.link} className="mt-1 inline-block text-[10px] text-accent underline">
                      {bi('Open', 'فتح')}
                    </Link>
                  )}
                </div>
              ))
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">
                {bi('Nothing new. Important updates will appear here.', 'لا توجد إشعارات جديدة.')}
              </p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function BookingsPage() {
  const { bi, statusLabel, serviceLabel } = useI18n();
  const account = useGetMyAccount({ query: { retry: false } });
  const isPhotographer = account.data?.role === 'Photographer';
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [eventDate, setEventDate] = useState('');

  const params = useMemo(
    () => ({
      ...(status ? { status } : {}),
      ...(search ? { search } : {}),
      ...(eventDate ? { eventDate } : {}),
    }),
    [status, search, eventDate],
  );
  const list = useListMyBookings(params);
  const rows = list.data || [];

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={isPhotographer ? bi('Customer records & requests', 'سجلات العملاء والطلبات') : bi('Every important date', 'مواعيدكما')}
        title={isPhotographer ? bi('Customer Records & Bookings', 'سجلات العملاء والحجوزات') : bi('Bookings', 'الحجوزات')}
        sub={
          isPhotographer
            ? bi('Search customer records by couple name or wedding date, view contact details, and manage requests.', 'ابحث في سجلات العملاء بالاسم أو تاريخ الزفاف، واعرض بيانات التواصل وأدر الطلبات.')
            : bi('Structured requests and confirmed plans, all in one place.', 'الطلبات المنظمة والمواعيد المؤكدة في مكان واحد.')
        }
      />

      <div className="mb-6 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
        <label className="flex items-center gap-2 rounded-full border border-input bg-background px-4 py-2.5">
          <Search size={15} className="text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={bi('Search by couple, studio, or location…', 'ابحث باسم العروسين أو المكان…')}
            className="w-full bg-transparent text-xs outline-none"
            data-testid="input-booking-search"
          />
        </label>
        <input
          type="date"
          value={eventDate}
          onChange={(e) => setEventDate(e.target.value)}
          aria-label={bi('Filter by event date', 'تصفية حسب التاريخ')}
          className="h-10 rounded-full border border-input bg-background px-4 text-xs"
          data-testid="input-booking-filter-date"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-10 rounded-full border border-input bg-background px-4 text-xs"
          data-testid="select-booking-status"
        >
          <option value="">{bi('All statuses', 'كل الحالات')}</option>
          {['Pending', 'Quoted', 'Confirmed', 'Declined', 'Cancelled', 'Completed'].map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </div>

      {list.isLoading ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState retry={() => list.refetch()} />
      ) : !rows.length ? (
        <Empty
          title={bi('No bookings match', 'لا توجد حجوزات مطابقة')}
          hint={bi('Matching booking requests and customer records will appear here.', 'ستظهر الحجوزات وسجلات العملاء هنا.')}
          action={
            <Link href="/" className="text-xs text-accent" data-testid="link-bookings-discover">
              {bi('Explore photographers', 'استكشف المصورين')}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3">
          {rows.map((b) => (
            <Link
              key={b.id}
              href={`/bookings/${b.id}`}
              className="grid gap-4 rounded-2xl border border-border bg-card p-5 transition hover:bg-secondary/35 sm:grid-cols-[1fr_auto_auto] sm:items-center"
              data-testid={`row-booking-${b.id}`}
            >
              <div className="flex items-center gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                  <CalendarDays size={18} />
                </span>
                <div>
                  <h2 className="font-editorial text-2xl">
                    {isPhotographer ? b.coupleNames : b.photographerName}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {isPhotographer ? b.photographerName : b.coupleNames} · {b.locations.join(' / ')}
                  </p>
                  {isPhotographer && (b.coupleEmail || b.couplePhone) && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {[b.coupleEmail, b.couplePhone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold">{b.eventDate}{b.eventTime ? ` · ${b.eventTime}` : ''}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {b.requestType === 'Package'
                    ? b.packageName || bi('Preset package', 'باقة جاهزة')
                    : `${bi('Custom quote', 'عرض سعر مخصص')} · ${b.estimatedHours} ${bi('hrs', 'ساعات')}${b.services.length ? ` · ${b.services.map(serviceLabel).join(', ')}` : ''}`}
                </p>
              </div>
              <StatusPill status={b.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function BookingDetailPage() {
  const { bookingId = '' } = useParams();
  const id = Number(bookingId);
  const { bi, cancelReasonLabel, serviceLabel } = useI18n();
  const booking = useGetBooking(id);
  const photos = useListBookingPhotos(id, { query: { retry: false } });
  const action = useActOnBooking();
  const requestDownload = useRequestPhotoDownload();
  const printOrder = useCreatePrintOrder();
  const createReview = useCreateReview();
  const account = useGetMyAccount({ query: { retry: false } });
  const qc = useQueryClient();

  const b = booking.data;
  const bookingDetailsForm = useForm({
    defaultValues: { eventDate: '', eventTime: '', locations: '', notes: '' },
  });
  const [editingDetails, setEditingDetails] = useState(false);
  const updateBookingDetails = useMutation({
    mutationFn: async (data: BookingDetailsUpdateInput) => {
      const response = await fetch(`/api/bookings/${id}/details`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw Object.assign(new Error('Booking details could not be updated.'), { data: result });
      }
      return result as Booking;
    },
    onSuccess: (updated) => {
      qc.setQueryData(getGetBookingQueryKey(id), updated);
      void qc.invalidateQueries({ queryKey: getListMyBookingsQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      setEditingDetails(false);
    },
  });
  useEffect(() => {
    if (!b) return;
    bookingDetailsForm.reset({
      eventDate: b.eventDate,
      eventTime: b.eventTime ?? '',
      locations: b.locations.join(', '),
      notes: b.notes ?? '',
    });
  }, [b, bookingDetailsForm.reset]);

  const now = new Date();
  const minEventDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const photographerId = b?.photographerId ?? 0;
  const studio = useGetPhotographer(photographerId, {
    query: { enabled: !!photographerId, queryKey: getGetPhotographerQueryKey(photographerId) },
  });

  const [quote, setQuote] = useState('');
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [conditions, setConditions] = useState('');
  const [cancelReason, setCancelReason] = useState<string>(PREDEFINED_CANCEL_REASONS[0]);
  const [withdrawReason, setWithdrawReason] = useState<string>('Withdrawn');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [secondBookingDialogOpen, setSecondBookingDialogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Batch resumable upload queue
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [isUploadingBatch, setIsUploadingBatch] = useState(false);

  // Multi-item single-form print order state
  const [draftPhotoId, setDraftPhotoId] = useState('');
  const [draftSizeId, setDraftSizeId] = useState('');
  const [draftQty, setDraftQty] = useState('1');
  const [printDraftError, setPrintDraftError] = useState<string | null>(null);
  const [printRows, setPrintRows] = useState<PrintDraftRow[]>([]);
  const [printSuccessId, setPrintSuccessId] = useState<number | null>(null);

  const reviewForm = useForm({ defaultValues: { rating: '5', comment: '' } });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: getGetBookingQueryKey(id) });
    void qc.invalidateQueries({ queryKey: getListMyBookingsQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
    void qc.invalidateQueries({ queryKey: getListBookingPhotosQueryKey(id) });
  };

  const submitBookingDetails = bookingDetailsForm.handleSubmit((values) => {
    const locations = values.locations.split(',').map((value) => value.trim()).filter(Boolean);
    updateBookingDetails.mutate({
      eventDate: values.eventDate,
      eventTime: values.eventTime,
      locations,
      notes: values.notes.trim() || null,
    });
  });

  const runAction = (payload: Record<string, unknown>) => {
    setActionError(null);
    action.mutate(
      {
        bookingId: id,
        data: payload as {
          action:
            | 'quote'
            | 'accept-package'
            | 'accept-quote'
            | 'confirm-second-booking'
            | 'reject-second-booking'
            | 'decline'
            | 'withdraw'
            | 'cancel'
            | 'deliver-photos'
            | 'complete';
          quotePriceJod?: number;
          quoteConditions?: string;
          cancelReason?: string;
          confirmSecondBooking?: boolean;
          confirmCancellation?: boolean;
        },
      },
      {
        onSuccess: () => {
          setConfirmCancelOpen(false);
          setSecondBookingDialogOpen(false);
          refresh();
        },
        onError: (err: unknown) => {
          const apiErr = (err as { data?: { code?: string; error?: string } })?.data;
          if (apiErr?.code === 'requires_second_booking_confirmation') {
            setSecondBookingDialogOpen(true);
            return;
          }
          setActionError(apiErr?.error ?? bi('Action could not be completed.', 'تعذر تنفيذ الإجراء.'));
        },
      },
    );
  };

  const uploadSingleFileResumable = async (item: UploadQueueItem) => {
    const updateItem = (patch: Partial<UploadQueueItem>) =>
      setUploadQueue((prev) => prev.map((q) => (q.localId === item.localId ? { ...q, ...patch } : q)));

    updateItem({ status: 'uploading', error: undefined });
    try {
      let sessionId = item.sessionId;
      let chunkSize = 2 * 1024 * 1024;
      let offset = 0;

      if (sessionId) {
        const statusRes = await fetch(`/api/bookings/${id}/photos/resumable/${sessionId}`, {
          credentials: 'include',
        });
        if (statusRes.ok) {
          const st = (await statusRes.json()) as { uploadedBytes: number };
          offset = st.uploadedBytes;
        } else {
          sessionId = undefined;
        }
      }

      if (!sessionId) {
        const initRes = await fetch(`/api/bookings/${id}/photos/resumable/init`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: item.file.name,
            contentType: item.file.type || 'image/jpeg',
            sizeBytes: item.file.size,
          }),
        });
        if (!initRes.ok) {
          const errBody = await initRes.json().catch(() => ({}));
          throw new Error(errBody.error || 'Could not initialize upload');
        }
        const session = (await initRes.json()) as {
          sessionId: string;
          objectKey: string;
          chunkSizeBytes: number;
        };
        sessionId = session.sessionId;
        chunkSize = session.chunkSizeBytes || chunkSize;
        updateItem({ sessionId });
      }

      while (offset < item.file.size) {
        const slice = item.file.slice(offset, Math.min(offset + chunkSize, item.file.size));
        const chunkRes = await fetch(
          `/api/bookings/${id}/photos/resumable/${sessionId}/chunk?offset=${offset}`,
          {
            method: 'PUT',
            credentials: 'include',
            body: slice,
          },
        );
        if (!chunkRes.ok) {
          throw new Error('Chunk upload interrupted');
        }
        const status = (await chunkRes.json()) as { uploadedBytes: number };
        offset = status.uploadedBytes;
        updateItem({ progress: Math.round((offset / item.file.size) * 95) });
      }

      const completeRes = await fetch(`/api/bookings/${id}/photos/resumable/${sessionId}/complete`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: item.file.name,
          contentType: item.file.type || 'image/jpeg',
          sizeBytes: item.file.size,
          objectKey: `booking/${id}/${item.file.name}`,
        }),
      });
      if (!completeRes.ok) {
        throw new Error('Could not finalize upload');
      }
      updateItem({ status: 'completed', progress: 100 });
      void qc.invalidateQueries({ queryKey: getListBookingPhotosQueryKey(id) });
    } catch (err) {
      updateItem({
        status: 'failed',
        error: err instanceof Error ? err.message : 'Upload failed',
      });
    }
  };

  const handleBatchSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newItems: UploadQueueItem[] = Array.from(files).map((file) => ({
      localId: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      status: 'pending',
      progress: 0,
    }));
    setUploadQueue((prev) => [...prev, ...newItems]);
    setIsUploadingBatch(true);
    for (const item of newItems) {
      await uploadSingleFileResumable(item);
    }
    setIsUploadingBatch(false);
    refresh();
  };

  const retryUploadItem = async (item: UploadQueueItem) => {
    setIsUploadingBatch(true);
    await uploadSingleFileResumable(item);
    setIsUploadingBatch(false);
    refresh();
  };

  const addPrintRow = () => {
    if (!draftPhotoId) {
      setPrintDraftError(bi('Choose a photo before adding it.', 'اختر صورة قبل إضافتها.'));
      return;
    }
    if (!draftSizeId) {
      setPrintDraftError(bi('Choose a print size.', 'اختر حجم الطباعة.'));
      return;
    }
    const photoId = Number(draftPhotoId);
    const printSizeId = Number(draftSizeId);
    const quantity = Number(draftQty);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
      setPrintDraftError(bi('Quantity must be a whole number from 1 to 500.', 'يجب أن تكون الكمية عدداً صحيحاً من 1 إلى 500.'));
      return;
    }
    setPrintDraftError(null);
    setPrintRows((prev) => {
      const existing = prev.find((r) => r.photoId === photoId && r.printSizeId === printSizeId);
      if (existing) {
        return prev.map((r) =>
          r.photoId === photoId && r.printSizeId === printSizeId ? { ...r, quantity } : r,
        );
      }
      return [...prev, { photoId, printSizeId, quantity }];
    });
    setDraftPhotoId('');
    setDraftSizeId('');
    setDraftQty('1');
  };

  const isPhotographer = account.data?.role === 'Photographer';
  const isCouple = account.data?.role === 'Couple';

  if (booking.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12">
        <Loading />
      </div>
    );
  }
  if (booking.isError || !b) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12">
        <ErrorState retry={() => booking.refetch()} message={bi('We couldn’t open this booking.', 'تعذر فتح تفاصيل الحجز.')} />
      </div>
    );
  }

  const photoMap = new Map((photos.data ?? []).map((p) => [p.id, p.fileName]));
  const sizeMap = new Map((studio.data?.printSizes ?? []).map((s) => [s.id, s.label]));

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:px-10">
      <Link href="/bookings" className="mb-6 inline-flex items-center gap-2 text-xs text-muted-foreground" data-testid="link-bookings-back">
        <ArrowLeft size={14} className="rtl:rotate-180" /> {bi('All bookings', 'كل الحجوزات')}
      </Link>

      <PageTitle
        eyebrow={bi(`Booking #${b.id}`, `حجز رقم #${b.id}`)}
        title={isPhotographer ? b.coupleNames : b.photographerName}
        sub={`${isPhotographer ? b.photographerName : b.coupleNames} · ${b.eventDate}${b.eventTime ? ` · ${b.eventTime}` : ''}`}
        actions={<StatusPill status={b.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {/* Customer Record & Event Details */}
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                  {bi('Customer record & event', 'سجل العميل وتفاصيل المناسبة')}
                </p>
                <h2 className="mt-2 font-editorial text-3xl">
                  {b.requestType === 'Package'
                    ? `${bi('Package', 'باقة')}: ${b.packageName ?? ''}`
                    : bi('Custom coverage', 'تغطية مخصصة')}
                </h2>
              </div>
              <CalendarDays className="text-muted-foreground" />
            </div>

            <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Event date and time', 'تاريخ ووقت المناسبة')}</p>
                <p className="mt-1 text-sm font-semibold">
                  {b.eventDate} · {b.eventTime ?? bi('time not set', 'لم يتم تحديد الوقت')}
                </p>
              </div>
              {b.requestType === 'Custom' ? (
                <>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Coverage & scope', 'المدة ونطاق الحفل')}</p>
                    <p className="mt-1 text-sm font-semibold">
                      {b.estimatedHours} {bi('hours', 'ساعات')} ·{' '}
                      {b.receptionIncluded
                        ? bi('Reception included', 'يشمل حفل الاستقبال')
                        : bi('Katb Al-Kitab only', 'عقد قران فقط')}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Locations & services', 'المواقع والخدمات')}</p>
                    <p className="mt-1 text-sm">
                      {b.locations.join(' · ')}
                      {b.services.length > 0 && (
                        <>
                          <span className="text-muted-foreground"> — </span>
                          {b.services.map(serviceLabel).join(', ')}
                        </>
                      )}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Preset package', 'الباقة المختارة')}</p>
                    <p className="mt-1 text-sm font-semibold">{b.packageName || bi('Package', 'باقة')}</p>
                  </div>
                  {b.estimatedHours > 0 && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Coverage hours', 'ساعات التغطية')}</p>
                      <p className="mt-1 text-sm font-semibold">{b.estimatedHours} {bi('hours', 'ساعات')}</p>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Locations', 'المواقع')}</p>
                    <p className="mt-1 text-sm">{b.locations.join(' · ')}</p>
                  </div>
                </>
              )}

              {(b.coupleEmail || b.couplePhone) && (
                <div className="flex flex-wrap gap-4 rounded-xl bg-secondary/45 p-3 text-xs sm:col-span-2">
                  {b.coupleEmail && (
                    <span className="flex items-center gap-1.5">
                      <Mail size={13} className="text-primary" /> {b.coupleEmail}
                    </span>
                  )}
                  {b.couplePhone && (
                    <span className="flex items-center gap-1.5">
                      <Phone size={13} className="text-primary" /> {b.couplePhone}
                    </span>
                  )}
                </div>
              )}

              {b.notes && (
                <div className="sm:col-span-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{bi('Notes', 'الملاحظات')}</p>
                  <p className="mt-1 text-sm leading-6">{b.notes}</p>
                </div>
              )}

              {b.cancelReason && (
                <div className="rounded-xl bg-destructive/10 p-3 text-xs text-destructive sm:col-span-2">
                  <strong>{bi('Cancellation reason:', 'سبب الإلغاء:')}</strong> {cancelReasonLabel(b.cancelReason)}
                </div>
              )}
            </div>
            {isCouple && (b.status === 'Pending' || b.status === 'Quoted') && (
              <div className="mt-5 border-t border-border pt-5">
                {!editingDetails ? (
                  <Button type="button" variant="outline" testId="button-edit-booking-details" onClick={() => setEditingDetails(true)}>
                    {bi('Edit booking details', 'تعديل تفاصيل الحجز')}
                  </Button>
                ) : (
                  <Form {...bookingDetailsForm}>
                    <FormSubmissionError error={updateBookingDetails.error} />
                    {b.status === 'Quoted' && (
                      <p className="mb-4 rounded-lg bg-secondary/60 p-3 text-xs leading-5 text-muted-foreground">
                        {bi(
                          'Changing these details will withdraw the current quote and return the request to the photographer for a new response.',
                          'سيؤدي تغيير هذه التفاصيل إلى سحب العرض الحالي وإعادة الطلب إلى المصور للرد من جديد.',
                        )}
                      </p>
                    )}
                    <form noValidate onSubmit={submitBookingDetails} className="grid gap-4 sm:grid-cols-2">
                      <label className="grid gap-1.5 text-xs">
                        {bi('Event date', 'تاريخ المناسبة')}
                        <input
                          type="date"
                          min={minEventDate}
                          {...bookingDetailsForm.register('eventDate', {
                            required: bi('Choose the event date.', 'اختر تاريخ المناسبة.'),
                            validate: (value) => value >= minEventDate || bi('Event date cannot be in the past.', 'لا يمكن أن يكون تاريخ المناسبة في الماضي.'),
                          })}
                          className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                          data-testid="input-edit-booking-date"
                        />
                      </label>
                      <label className="grid gap-1.5 text-xs">
                        {bi('Event time (Jordan local time)', 'وقت المناسبة (بالتوقيت المحلي في الأردن)')}
                        <input
                          type="time"
                          {...bookingDetailsForm.register('eventTime', {
                            required: bi('Choose the event time.', 'اختر وقت المناسبة.'),
                            validate: (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) || bi('Enter a valid event time.', 'أدخل وقتاً صحيحاً للمناسبة.'),
                          })}
                          className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                          data-testid="input-edit-booking-time"
                        />
                      </label>
                      <label className="grid gap-1.5 text-xs sm:col-span-2">
                        {bi('Locations (comma-separated)', 'المواقع (مفصولة بفواصل)')}
                        <input
                          {...bookingDetailsForm.register('locations', {
                            required: bi('Enter at least one location.', 'أدخل موقعاً واحداً على الأقل.'),
                            validate: (value) => {
                              const locations = value.split(',').map((location) => location.trim());
                              return (locations.length <= 12 && locations.every(Boolean)) || bi('Enter 1–12 locations and separate each with a comma.', 'أدخل من موقع واحد إلى 12 موقعاً وافصل بينها بفاصلة.');
                            },
                          })}
                          className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                          data-testid="input-edit-booking-locations"
                        />
                      </label>
                      <label className="grid gap-1.5 text-xs sm:col-span-2">
                        {bi('Notes (optional)', 'ملاحظات (اختياري)')}
                        <textarea
                          rows={3}
                          maxLength={2000}
                          {...bookingDetailsForm.register('notes', {
                            maxLength: { value: 2000, message: bi('Notes must be 2,000 characters or fewer.', 'يجب ألا تتجاوز الملاحظات 2000 حرف.') },
                          })}
                          className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                          data-testid="input-edit-booking-notes"
                        />
                      </label>
                      <div className="flex flex-wrap gap-2 sm:col-span-2">
                        <Button type="submit" testId="button-save-booking-details" disabled={updateBookingDetails.isPending}>
                          {updateBookingDetails.isPending ? bi('Saving…', 'جارٍ الحفظ…') : bi('Save changes', 'حفظ التغييرات')}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          testId="button-cancel-booking-edit"
                          onClick={() => {
                            bookingDetailsForm.reset({
                              eventDate: b.eventDate,
                              eventTime: b.eventTime ?? '',
                              locations: b.locations.join(', '),
                              notes: b.notes ?? '',
                            });
                            updateBookingDetails.reset();
                            setEditingDetails(false);
                          }}
                        >
                          {bi('Keep current details', 'الاحتفاظ بالتفاصيل الحالية')}
                        </Button>
                      </div>
                    </form>
                  </Form>
                )}
              </div>
            )}
            {isCouple && b.status === 'Confirmed' && (
              <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
                {bi('This booking is confirmed. Contact the photographer to request a change.', 'تم تأكيد الحجز. تواصل مع المصور لطلب أي تغيير.')}
              </p>
            )}
          </Card>

          {/* Quote & EFSM Lifecycle Actions */}
          <Card>
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                  {bi('Quote & decision', 'العرض والقرار')}
                </p>
                <h2 className="mt-2 font-editorial text-3xl">
                  {b.quotePriceJod ? `${b.quotePriceJod} JOD` : b.requestType === 'Package' ? b.packageName || bi('Package request', 'طلب باقة') : bi('Awaiting a quote', 'بانتظار عرض السعر')}
                </h2>
              </div>
              <Clock3 className="text-muted-foreground" />
            </div>
            {b.quoteConditions && <p className="mt-3 text-sm leading-6 text-muted-foreground">{b.quoteConditions}</p>}

            {/* Photographer Pending Package -> Accept Package or Decline */}
            {isPhotographer && b.status === 'Pending' && b.requestType === 'Package' && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-5">
                <Button
                  testId="button-accept-package"
                  disabled={action.isPending}
                  onClick={() => runAction({ action: 'accept-package' })}
                >
                  <Check size={14} /> {bi('Accept package booking', 'قبول حجز الباقة')}
                </Button>
                <Button
                  variant="outline"
                  testId="button-decline-booking"
                  disabled={action.isPending}
                  onClick={() => runAction({ action: 'decline' })}
                >
                  {bi('Decline request', 'رفض الطلب')}
                </Button>
              </div>
            )}

            {/* Photographer Pending Custom -> Send Quote or Decline */}
            {isPhotographer && b.status === 'Pending' && b.requestType === 'Custom' && (
              <div className="mt-5 grid gap-3 border-t border-border pt-5">
                <label className="grid gap-1 text-xs">
                  {bi('Quote amount (JOD)', 'قيمة العرض (د.أ)')}
                  <input
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={quote}
                    onChange={(e) => {
                      setQuote(e.target.value);
                      setQuoteError(null);
                      setActionError(null);
                    }}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-quote-price"
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  {bi('Conditions & coverage details', 'الشروط وتفاصيل التغطية')}
                  <textarea
                    value={conditions}
                    maxLength={2000}
                    onChange={(e) => {
                      setConditions(e.target.value);
                      setQuoteError(null);
                      setActionError(null);
                    }}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-quote-conditions"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button
                    testId="button-send-quote"
                    disabled={action.isPending}
                    onClick={() => {
                      const price = Number(quote);
                      if (!quote.trim() || !Number.isFinite(price) || price <= 0 || price > 1_000_000) {
                        setQuoteError(bi('Enter a quote greater than 0 and no more than 1,000,000 JOD.', 'أدخل سعراً أكبر من 0 ولا يتجاوز 1,000,000 دينار أردني.'));
                        return;
                      }
                      if (conditions.length > 2000) {
                        setQuoteError(bi('Conditions must be no more than 2,000 characters.', 'يجب ألا يتجاوز نص الشروط 2000 حرف.'));
                        return;
                      }
                      setQuoteError(null);
                      runAction({
                        action: 'quote',
                        quotePriceJod: price,
                        quoteConditions: conditions,
                      });
                    }}
                  >
                    {bi('Send quote', 'إرسال عرض السعر')}
                  </Button>
                  <Button
                    variant="outline"
                    testId="button-decline-booking"
                    onClick={() => runAction({ action: 'decline' })}
                  >
                    {bi('Decline request', 'رفض الطلب')}
                  </Button>
                </div>
                {quoteError && <p className="text-xs text-destructive" role="alert" data-testid="status-quote-validation">{quoteError}</p>}
              </div>
            )}

            {/* Couple Pending -> Withdraw with optional predefined cancellation reason */}
            {isCouple && b.status === 'Pending' && (
              <div className="mt-5 grid gap-2 border-t border-border pt-5">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {bi('Reason for cancellation / withdrawal', 'سبب الإلغاء / سحب الطلب')}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={withdrawReason}
                    onChange={(e) => setWithdrawReason(e.target.value)}
                    aria-label={bi('Reason for withdrawal', 'سبب سحب الطلب')}
                    className="h-10 min-w-[200px] flex-1 rounded-full border border-input bg-background px-4 text-xs"
                    data-testid="select-withdraw-reason"
                  >
                    <option value="Withdrawn">{cancelReasonLabel('Withdrawn')}</option>
                    {PREDEFINED_CANCEL_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {cancelReasonLabel(r)}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    testId="button-withdraw-booking"
                    disabled={action.isPending}
                    onClick={() =>
                      runAction({
                        action: 'withdraw',
                        ...(withdrawReason !== 'Withdrawn' ? { cancelReason: withdrawReason } : {}),
                      })
                    }
                  >
                    {bi('Withdraw / cancel request', 'سحب / إلغاء الطلب')}
                  </Button>
                </div>
              </div>
            )}

            {/* Quoted -> Couple can accept quote; Couple or Photographer can cancel with predefined reason */}
            {b.status === 'Quoted' && (isCouple || (isPhotographer && !b.quoteAccepted)) && (
              <div className="mt-5 space-y-4 border-t border-border pt-5">
                {isCouple &&
                  (b.quoteAccepted ? (
                    <p className="rounded-xl bg-accent/10 p-3 text-xs text-accent" data-testid="status-awaiting-second-booking">
                      {bi(
                        'You accepted this quote. Waiting for the photographer to confirm a second booking on this date.',
                        'تم قبول العرض. بانتظار تأكيد المصور لإمكانية قبول حجز ثانٍ في نفس التاريخ.',
                      )}
                    </p>
                  ) : (
                    <Button
                      testId="button-accept-quote"
                      disabled={action.isPending}
                      onClick={() => runAction({ action: 'accept-quote' })}
                    >
                      <Check size={14} /> {bi('Accept quote', 'قبول العرض')}
                    </Button>
                  ))}

                <div className="grid gap-2 pt-2">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    {bi('Cancellation reason', 'سبب الإلغاء')}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="h-10 flex-1 rounded-full border border-input bg-background px-4 text-xs"
                      data-testid="select-cancel-reason"
                    >
                      {PREDEFINED_CANCEL_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {cancelReasonLabel(r)}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="outline"
                      testId="button-cancel-quoted"
                      disabled={action.isPending}
                      onClick={() => runAction({ action: 'cancel', cancelReason })}
                    >
                      {bi('Cancel booking', 'إلغاء الحجز')}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Photographer Quoted + quoteAccepted -> Double-booking confirmation (Pseudocode!) */}
            {isPhotographer && b.status === 'Quoted' && b.quoteAccepted && (
              <div className="mt-5 rounded-xl border border-accent/40 bg-accent/10 p-4" data-testid="card-second-booking-prompt">
                <p className="text-xs font-semibold text-foreground">
                  {bi(
                    'You already have a confirmed booking on this date. Do you want to confirm a second booking?',
                    'لديك حجز مؤكد بالفعل في هذا التاريخ. هل تريد تأكيد حجز ثانٍ؟',
                  )}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    testId="button-confirm-second-booking"
                    disabled={action.isPending}
                    onClick={() => runAction({ action: 'confirm-second-booking' })}
                  >
                    {bi('Yes, confirm second booking', 'نعم، تأكيد الحجز الثاني')}
                  </Button>
                  <Button
                    variant="outline"
                    testId="button-reject-second-booking"
                    disabled={action.isPending}
                    onClick={() => runAction({ action: 'reject-second-booking' })}
                  >
                    {bi('No, cannot take second booking', 'لا، لا يمكنني قبول حجز ثانٍ')}
                  </Button>
                </div>
              </div>
            )}

            {/* Confirmed -> Complete (Photographer) & Cancel with predefined reason + confirmation (Couple/Photographer) */}
            {b.status === 'Confirmed' && (
              <div className="mt-5 space-y-4 border-t border-border pt-5">
                {isPhotographer && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      testId="button-complete-booking"
                      disabled={action.isPending || !b.photosDelivered}
                      onClick={() => runAction({ action: 'complete' })}
                    >
                      <Check size={14} /> {bi('Mark booking completed', 'تحديد الحجز كمكتمل')}
                    </Button>
                    {!b.photosDelivered && (
                      <span className="self-center text-[11px] text-muted-foreground">
                        {bi('Deliver photos first to complete the booking.', 'قم بتسليم الصور أولاً لإتمام الحجز.')}
                      </span>
                    )}
                  </div>
                )}

                <div className="grid gap-2">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    {bi('Cancellation reason', 'سبب الإلغاء')}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      aria-label={bi('Cancellation reason', 'سبب الإلغاء')}
                      className="h-10 min-w-[200px] flex-1 rounded-full border border-input bg-background px-4 text-xs"
                      data-testid="select-cancel-reason"
                    >
                      {PREDEFINED_CANCEL_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {cancelReasonLabel(r)}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="outline"
                      testId="button-cancel-booking"
                      disabled={action.isPending}
                      onClick={() => setConfirmCancelOpen(true)}
                    >
                      {bi('Cancel booking', 'إلغاء الحجز')}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {actionError && (
              <p className="mt-3 text-xs text-destructive" data-testid="status-booking-action-error">
                {actionError}
              </p>
            )}
          </Card>

          {/* Electronic Photo Delivery */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                  {bi('Private delivery · Original quality', 'تسليم خاص · بالجودة الأصلية')}
                </p>
                <h2 className="mt-2 font-editorial text-3xl">{bi('Your photographs', 'صور الزفاف')}</h2>
              </div>
              <div className="flex items-center gap-2">
                {photos.data && photos.data.length > 0 && b.photosDelivered && (
                  <a
                    href={`/api/bookings/${id}/photos/archive`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold hover:bg-secondary"
                    data-testid="button-download-all-zip"
                  >
                    <ArrowDown size={13} /> {bi('Download all (ZIP)', 'تحميل الكل (ZIP)')}
                  </a>
                )}
                <LockKeyhole className="text-primary" />
              </div>
            </div>

            {photos.isLoading ? (
              <div className="mt-5">
                <Loading />
              </div>
            ) : photos.data?.length ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {photos.data.map((photo) => (
                  <div
                    key={photo.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-secondary/55 p-3"
                    data-testid={`photo-${photo.id}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {photo.downloadUrl && (
                        <img
                          src={photo.downloadUrl}
                          alt={photo.fileName}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{photo.fileName}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground">
                          {(photo.sizeBytes / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      testId={`button-download-photo-${photo.id}`}
                      disabled={requestDownload.isPending}
                      onClick={() =>
                        requestDownload.mutate(
                          { photoId: photo.id },
                          { onSuccess: (t) => window.open(t.downloadUrl, '_blank', 'noopener,noreferrer') },
                        )
                      }
                    >
                      <ArrowDown size={13} />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-5">
                <Empty
                  title={bi('A private place, ready', 'معرض التسليم الخاص جاهز')}
                  hint={bi(
                    'Delivered photographs in original quality appear here once the studio uploads and delivers your gallery.',
                    'ستظهر الصور المسلمة بالجودة الأصلية هنا فور رفعها وتسليمها من الاستوديو.',
                  )}
                />
              </div>
            )}

            {/* Photographer Batch Resumable Upload & Deliver Button */}
            {isPhotographer && b.status === 'Confirmed' && (
              <div className="mt-5 space-y-4 border-t border-border pt-5">
                <label
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground hover:bg-secondary/50"
                  data-testid="label-upload-photos"
                >
                  <Upload size={15} />
                  {bi(
                    'Select original-quality photos (batch upload, resumable, >=25 MB supported)',
                    'اختر الصور بالجودة الأصلية (رفع دفعة واحدة قابل للاستكمال)',
                  )}
                  <input
                    type="file"
                    multiple
                    className="sr-only"
                    accept="image/*"
                    disabled={isUploadingBatch}
                    onChange={(e) => {
                      void handleBatchSelect(e.target.files);
                      e.target.value = '';
                    }}
                    data-testid="input-upload-photo"
                  />
                </label>

                {uploadQueue.length > 0 && (
                  <div className="space-y-2" data-testid="list-upload-queue">
                    {uploadQueue.map((item) => (
                      <div key={item.localId} className="rounded-xl border border-border p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{item.file.name}</span>
                          <span className="font-mono text-[10px]">
                            {item.status === 'completed'
                              ? '100%'
                              : item.status === 'failed'
                                ? bi('Failed', 'فشل')
                                : `${item.progress}%`}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                          <div
                            className={`h-full transition-all ${item.status === 'failed' ? 'bg-destructive' : 'bg-primary'}`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        {item.status === 'failed' && (
                          <div className="mt-2 flex items-center justify-between text-[11px] text-destructive">
                            <span>{item.error}</span>
                            <button
                              type="button"
                              onClick={() => void retryUploadItem(item)}
                              className="inline-flex items-center gap-1 font-semibold underline"
                              data-testid={`button-retry-upload-${item.file.name}`}
                            >
                              <RefreshCw size={11} /> {bi('Retry', 'إعادة المحاولة')}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!b.photosDelivered && (photos.data?.length ?? 0) > 0 && (
                  <Button
                    testId="button-deliver-photos"
                    disabled={action.isPending}
                    onClick={() => runAction({ action: 'deliver-photos' })}
                  >
                    <Send size={14} /> {bi('Deliver gallery & notify couple', 'تسليم المعرض وإشعار العروسين')}
                  </Button>
                )}
              </div>
            )}

            {/* Single-Form Multi-Photo Print Order Builder (3.5 Req.2) */}
            {isCouple &&
              b.photosDelivered &&
              (b.status === 'Confirmed' || b.status === 'Completed') &&
              (photos.data?.length ?? 0) > 0 &&
              (studio.data?.printSizes?.length ?? 0) > 0 && (
                <div className="mt-6 border-t border-border pt-5">
                  <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                    {bi('Make it tangible', 'اطلب طباعة ذكرياتكما')}
                  </p>
                  <h3 className="mt-2 font-editorial text-2xl">{bi('Create an organized print order', 'إنشاء طلب طباعة منظم')}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {bi(
                      'Add all desired photos, offered print sizes, and quantities in one order before submitting.',
                      'أضف كل الصور والأحجام والكميات المطلوبة في نموذج واحد قبل الإرسال.',
                    )}
                  </p>

                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_90px_auto]">
                    <select
                      value={draftPhotoId}
                      onChange={(e) => {
                        setDraftPhotoId(e.target.value);
                        setPrintDraftError(null);
                      }}
                      className="rounded-lg border border-input bg-background p-3 text-xs"
                      data-testid="select-print-photo"
                    >
                      <option value="">{bi('Choose a photo', 'اختر صورة')}</option>
                      {photos.data!.map((photo) => (
                        <option key={photo.id} value={photo.id}>
                          {photo.fileName}
                        </option>
                      ))}
                    </select>
                    <select
                      value={draftSizeId}
                      onChange={(e) => {
                        setDraftSizeId(e.target.value);
                        setPrintDraftError(null);
                      }}
                      className="rounded-lg border border-input bg-background p-3 text-xs"
                      data-testid="select-print-size"
                    >
                      <option value="">{bi('Print size', 'حجم الطباعة')}</option>
                      {studio.data!.printSizes!.map((size) => (
                        <option key={size.id} value={size.id}>
                          {size.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      step="1"
                      value={draftQty}
                      onChange={(e) => {
                        setDraftQty(e.target.value);
                        setPrintDraftError(null);
                      }}
                      className="rounded-lg border border-input bg-background p-3 text-xs"
                      aria-label={bi('Quantity', 'الكمية')}
                      data-testid="input-print-quantity"
                    />
                    <Button
                      variant="outline"
                      testId="button-add-print-row"
                      onClick={addPrintRow}
                    >
                      <Plus size={14} /> {bi('Add', 'إضافة')}
                    </Button>
                  </div>
                  {printDraftError && <p className="mt-2 text-xs text-destructive" role="alert" data-testid="status-print-row-error">{printDraftError}</p>}

                  {printRows.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {printRows.map((row) => (
                        <div
                          key={`${row.photoId}-${row.printSizeId}`}
                          className="flex items-center justify-between rounded-xl bg-secondary/50 px-4 py-2.5 text-xs"
                        >
                          <span>
                            {photoMap.get(row.photoId)} · <strong>{sizeMap.get(row.printSizeId)}</strong> × {row.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPrintRows((prev) =>
                                prev.filter((r) => !(r.photoId === row.photoId && r.printSizeId === row.printSizeId)),
                              )
                            }
                            className="text-destructive"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                      <Button
                        testId="button-create-print-order"
                        disabled={printOrder.isPending}
                        onClick={() =>
                          printOrder.mutate(
                            { data: { bookingId: id, items: printRows } },
                            {
                              onSuccess: (created) => {
                                void qc.invalidateQueries({ queryKey: getListMyPrintOrdersQueryKey() });
                                setPrintRows([]);
                                setPrintSuccessId(created.id);
                              },
                            },
                          )
                        }
                      >
                        {printOrder.isPending ? bi('Preparing order…', 'جاري الإرسال…') : bi('Submit organized print order', 'إرسال طلب الطباعة المنظم')}{' '}
                        <ArrowRight size={13} className="rtl:rotate-180" />
                      </Button>
                    </div>
                  )}

                  {printSuccessId && (
                    <p className="mt-3 text-xs text-primary" data-testid="status-print-order-created">
                      {bi('Print order submitted!', 'تم إرسال طلب الطباعة!')}{' '}
                      <Link href={`/print-orders/${printSuccessId}`} className="underline">
                        {bi('Track order', 'تتبع الطلب')}
                      </Link>
                    </p>
                  )}
                  <FormSubmissionError error={printOrder.error} />
                </div>
              )}

            {/* Verified Review Form (3.4 Req.1) */}
            {isCouple && b.status === 'Completed' && (
              b.hasReview ? (
                <p className="mt-6 border-t border-border pt-4 text-xs text-primary" data-testid="status-review-already-submitted">
                  {bi('Your verified review has been published on the studio profile.', 'تم نشر تقييمك الموثق على ملف الاستوديو.')}
                </p>
              ) : (
                <Form {...reviewForm}>
                  <FormSubmissionError error={createReview.error} />
                  <form
                    className="mt-6 border-t border-border pt-5"
                    onSubmit={reviewForm.handleSubmit((v) =>
                      createReview.mutate(
                        { data: { bookingId: id, rating: Number(v.rating), comment: v.comment } },
                        {
                          onSuccess: () => {
                            void qc.invalidateQueries({ queryKey: getListPhotographerReviewsQueryKey(b.photographerId) });
                            refresh();
                          },
                        },
                      ),
                    )}
                  >
                    <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                      {bi('A verified review', 'تقييم موثق')}
                    </p>
                    <h3 className="mt-2 font-editorial text-2xl">{bi('How did it feel?', 'كيف كانت تجربتكما؟')}</h3>
                    <div className="mt-3 grid gap-3 sm:grid-cols-[160px_1fr]">
                      <select
                        {...reviewForm.register('rating')}
                        className="rounded-lg border border-input bg-background p-3 text-xs"
                        data-testid="select-review-rating"
                      >
                        <option value="5">5 — {bi('Wonderful', 'ممتاز')}</option>
                        <option value="4">4 — {bi('Lovely', 'جميل جداً')}</option>
                        <option value="3">3 — {bi('Good', 'جيد')}</option>
                        <option value="2">2 — {bi('Fair', 'مقبول')}</option>
                        <option value="1">1 — {bi('Poor', 'ضعيف')}</option>
                      </select>
                      <textarea
                        {...reviewForm.register('comment', {
                          required: bi('Write a review before submitting.', 'اكتب التقييم قبل الإرسال.'),
                          validate: (value) => (value.trim().length > 0 && value.length <= 3000) || bi('Review must be 1–3000 characters.', 'يجب أن يتراوح التقييم بين حرف واحد و3000 حرف.'),
                        })}
                        placeholder={bi('What should another couple know?', 'ما الذي تودان إخبار الأزواج الآخرين به؟')}
                        className="min-h-20 rounded-lg border border-input bg-background p-3 text-xs"
                        data-testid="input-review-comment"
                      />
                    </div>
                    <div className="mt-3">
                      <Button type="submit" testId="button-submit-review" disabled={createReview.isPending}>
                        {createReview.isPending ? bi('Sharing…', 'جاري النشر…') : bi('Share your review', 'نشر التقييم')}
                      </Button>
                    </div>
                    {createReview.isSuccess && (
                      <p className="mt-2 text-xs text-primary" data-testid="status-review-saved">
                        {bi('Thank you for sharing your verified review.', 'شكراً لمشاركة تقييمكما الموثق.')}
                      </p>
                    )}
                  </form>
                </Form>
              )
            )}
          </Card>
        </div>

        <aside className="space-y-5">
          <Card className="bg-secondary/55">
            <ShieldCheck className="text-primary" />
            <h3 className="mt-3 font-editorial text-2xl">{bi('Kept private', 'خصوصية تامة')}</h3>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {bi(
                'Only the couple and assigned photographer on this booking can access delivered photos via expiring secure links.',
                'يقتصر الوصول إلى الصور المسلمة على العروسين والمصور المعني فقط عبر روابط مؤقتة ومشفرة.',
              )}
            </p>
          </Card>

          <Card>
            <h3 className="font-editorial text-2xl">{bi('Booking timeline', 'سجل الحجز')}</h3>
            <div className="mt-4 grid gap-4">
              {[
                [bi('Request sent', 'تم إرسال الطلب'), b.requestTime],
                [bi('Studio response', 'رد الاستوديو'), b.responseTime],
                [bi('Photos delivered', 'تم تسليم الصور'), b.photosDelivered ? b.eventDate : null],
              ]
                .filter((x) => x[1])
                .map(([label, date]) => (
                  <div key={String(label)} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-accent" />
                    <div>
                      <p className="text-xs font-semibold">{label}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">{new Date(String(date)).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
            </div>
          </Card>
        </aside>
      </div>

      {/* Confirmed Booking Cancellation Confirmation (SRS 4.2.3) */}
      <ConfirmDialog
        open={confirmCancelOpen}
        title={bi('Cancel confirmed booking?', 'إلغاء الحجز المؤكد؟')}
        description={bi(
          'Select the cancellation reason below and confirm. This cannot be undone.',
          'اختر سبب الإلغاء أدناه ثم أكّد. لا يمكن التراجع عن هذا الإجراء.',
        )}
        confirmLabel={bi('Yes, cancel booking', 'نعم، إلغاء الحجز')}
        danger
        busy={action.isPending}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={() => runAction({ action: 'cancel', cancelReason, confirmCancellation: true })}
      >
        <label className="grid gap-1.5 text-xs">
          <span>{bi('Cancellation reason', 'سبب الإلغاء')}</span>
          <select
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-xs"
            data-testid="select-cancel-reason-dialog"
          >
            {PREDEFINED_CANCEL_REASONS.map((r) => (
              <option key={r} value={r}>
                {cancelReasonLabel(r)}
              </option>
            ))}
          </select>
        </label>
      </ConfirmDialog>

      {/* Double-booking Confirmation Dialog (Pseudocode Task 4 & SRS 3.2 Req.6) */}
      <ConfirmDialog
        open={secondBookingDialogOpen}
        title={bi('Second booking on same date?', 'تأكيد حجز ثانٍ في نفس التاريخ؟')}
        description={bi(
          'You already have a confirmed booking on this date. Do you want to confirm a second booking?',
          'لديك حجز مؤكد بالفعل في هذا التاريخ. هل تريد تأكيد حجز ثانٍ؟',
        )}
        confirmLabel={bi('Yes, confirm second booking', 'نعم، تأكيد الحجز الثاني')}
        busy={action.isPending}
        onCancel={() => setSecondBookingDialogOpen(false)}
        onConfirm={() => runAction({ action: 'accept-package', confirmSecondBooking: true })}
      />
    </div>
  );
}
