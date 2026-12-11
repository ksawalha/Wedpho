import { useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Form, FormSubmissionError } from '@/components/ui/form';
import { ArrowDown, ArrowLeft, ArrowRight, Check, Download, Image, Lock, X } from 'lucide-react';
import {
  useGetMyAccount,
  useUpdateMyAccount,
  useDeleteMyAccount,
  useExportMyData,
  useListMyPrintOrders,
  useGetPrintOrder,
  useUpdatePrintOrder,
  useExportPrintOrder,
  getGetMyAccountQueryKey,
  getListMyPrintOrdersQueryKey,
  getGetPrintOrderQueryKey,
  getExportPrintOrderQueryKey,
} from '@workspace/api-client-react';
import { useI18n } from '@/lib/i18n';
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

const PRINT_STAGES = ['Requested', 'Accepted', 'Sent to print', 'Ready', 'Delivered'] as const;

export function PrintOrdersPage() {
  const { bi } = useI18n();
  const orders = useListMyPrintOrders();
  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('From gallery to keepsake', 'من المعرض إلى الطباعة')}
        title={bi('Print orders', 'طلبات الطباعة')}
        sub={bi('Organized print orders grouped by size in original quality.', 'طلبات طباعة منظمة ومصنفة حسب الحجم وبالجودة الأصلية.')}
      />
      {orders.isLoading ? (
        <Loading />
      ) : orders.isError ? (
        <ErrorState retry={() => orders.refetch()} />
      ) : !orders.data?.length ? (
        <Empty
          title={bi('Your print shelf is empty', 'لا توجد طلبات طباعة بعد')}
          hint={bi('Once a gallery is delivered, couples can select photos, sizes, and quantities in one order.', 'بمجرد تسليم الصور، يمكن اختيار الصور والأحجام والكميات في طلب واحد.')}
          action={
            <Link href="/bookings" className="text-xs text-accent" data-testid="link-prints-to-bookings">
              {bi('View bookings', 'عرض الحجوزات')}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {orders.data.map((o) => (
            <Link
              key={o.id}
              href={`/print-orders/${o.id}`}
              className="rounded-2xl border border-border bg-card p-5 transition hover:bg-secondary/35"
              data-testid={`card-print-order-${o.id}`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                    {bi(`Order #${o.id}`, `طلب #${o.id}`)}
                  </p>
                  <h2 className="mt-2 font-editorial text-3xl">{bi('Organized print set', 'مجموعة طباعة منظمة')}</h2>
                </div>
                <StatusPill status={o.status} />
              </div>
              <div className="mt-5 flex justify-between border-t border-border pt-4 text-xs">
                <span>
                  {o.items.length} {bi('items', 'عناصر')}
                </span>
                <span className="text-muted-foreground">{new Date(o.orderDate).toLocaleDateString()}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function PrintOrderPage() {
  const { printOrderId = '' } = useParams();
  const id = Number(printOrderId);
  const { bi, statusLabel } = useI18n();
  const account = useGetMyAccount({ query: { retry: false } });
  const isPhotographer = account.data?.role === 'Photographer';
  const order = useGetPrintOrder(id);
  const update = useUpdatePrintOrder();
  const exportOrder = useExportPrintOrder(id, {
    query: { enabled: false, queryKey: getExportPrintOrderQueryKey(id) },
  });
  const qc = useQueryClient();

  const next: Record<string, 'Accepted' | 'Sent to print' | 'Ready' | 'Delivered'> = {
    Requested: 'Accepted',
    Accepted: 'Sent to print',
    'Sent to print': 'Ready',
    Ready: 'Delivered',
  };

  const o = order.data;
  const currentIdx = o ? PRINT_STAGES.indexOf(o.status as (typeof PRINT_STAGES)[number]) : -1;
  const isLocked = currentIdx >= 2; // Sent to print or later (3.5 Req.6)

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <Link href="/print-orders" className="mb-6 inline-flex items-center gap-2 text-xs text-muted-foreground" data-testid="link-prints-back">
        <ArrowLeft size={14} className="rtl:rotate-180" /> {bi('All print orders', 'كل طلبات الطباعة')}
      </Link>

      {order.isLoading ? (
        <Loading />
      ) : order.isError || !o ? (
        <ErrorState retry={() => order.refetch()} message={bi('This print order isn’t available.', 'طلب الطباعة غير متاح.')} />
      ) : (
        <>
          <PageTitle
            eyebrow={bi(`Print order #${o.id}`, `طلب طباعة #${o.id}`)}
            title={bi('Organized print package', 'حزمة الطباعة المنظمة')}
            sub={`${bi('Requested', 'تاريخ الطلب')} ${new Date(o.orderDate).toLocaleDateString()}`}
            actions={<StatusPill status={o.status} />}
          />

          {/* 5-step tracker (3.5 Req.4 & Req.7) */}
          <Card className="mb-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {PRINT_STAGES.map((stage, idx) => {
                const reached = idx <= currentIdx;
                return (
                  <div
                    key={stage}
                    className={`rounded-xl border p-3 text-xs ${reached ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px]">0{idx + 1}</span>
                      {reached && <Check size={13} />}
                    </div>
                    <p className="mt-1.5 font-semibold">{statusLabel(stage)}</p>
                  </div>
                );
              })}
            </div>
            {isLocked && (
              <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground" data-testid="text-print-locked">
                <Lock size={13} className="text-accent" />
                {bi(
                  'Order contents are locked because this order has been sent to print. Submit a new print order for additional prints or sizes.',
                  'تم قفل محتويات الطلب بعد إرساله للمطبعة. أي تعديل يتطلب إنشاء طلب طباعة جديد.',
                )}
              </p>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                  {bi('Selected photographs', 'الصور المختارة')}
                </p>
                <h2 className="mt-2 font-editorial text-3xl">
                  {o.items.length} {bi('print selections', 'تحديدات طباعة')}
                </h2>
              </div>
              <Image className="text-primary" />
            </div>

            <div className="mt-5 grid gap-2">
              {o.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl bg-secondary/55 p-4" data-testid={`row-print-item-${item.id}`}>
                  <div>
                    <p className="text-sm font-semibold">{item.fileName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.printSizeLabel}</p>
                  </div>
                  <span className="font-mono text-sm">× {item.quantity}</span>
                </div>
              ))}
            </div>

            {isPhotographer && (
              <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-5">
                <Button
                  variant="outline"
                  testId="button-export-print-order"
                  disabled={exportOrder.isFetching}
                  onClick={() =>
                    void exportOrder.refetch().then((result) => {
                      if (result.data) {
                        const url = URL.createObjectURL(result.data);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `wedpho-print-order-${id}.zip`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }
                    })
                  }
                >
                  <ArrowDown size={14} />
                  {exportOrder.isFetching ? bi('Preparing…', 'جاري التحضير…') : bi('Export print-shop ZIP', 'تصدير حزمة المطبعة (ZIP)')}
                </Button>

                {next[o.status] && (
                  <Button
                    testId="button-advance-print-order"
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate(
                        { printOrderId: id, data: { status: next[o.status] } },
                        {
                          onSuccess: () => {
                            void qc.invalidateQueries({ queryKey: getGetPrintOrderQueryKey(id) });
                            void qc.invalidateQueries({ queryKey: getListMyPrintOrdersQueryKey() });
                          },
                        },
                      )
                    }
                  >
                    {bi(`Mark ${next[o.status]}`, `تحديث إلى: ${statusLabel(next[o.status])}`)}{' '}
                    <ArrowRight size={14} className="rtl:rotate-180" />
                  </Button>
                )}
              </div>
            )}

            {exportOrder.isError && (
              <p className="mt-3 text-xs text-destructive" data-testid="status-print-export-error">
                {bi('Print files could not be prepared.', 'تعذر تجهيز ملفات الطباعة.')}
              </p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export function SettingsPage() {
  const { bi } = useI18n();
  const [, setLocation] = useLocation();
  const account = useGetMyAccount({ query: { retry: false } });
  const update = useUpdateMyAccount();
  const remove = useDeleteMyAccount();
  const exportData = useExportMyData({ query: { enabled: false } });
  const qc = useQueryClient();
  const form = useForm({
    defaultValues: { fullName: '', phone: '', coupleNames: '', consentGiven: false, shareWithThirdParties: false },
  });
  const [loaded, setLoaded] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  if (account.data && !loaded) {
    form.reset({
      fullName: account.data.fullName,
      phone: account.data.phone || '',
      coupleNames: account.data.coupleNames || '',
      consentGiven: account.data.consentGiven,
      shareWithThirdParties: account.data.shareWithThirdParties,
    });
    setLoaded(true);
  }

  const submit = form.handleSubmit((v) =>
    update.mutate(
      {
        data: {
          fullName: v.fullName,
          phone: v.phone || null,
          coupleNames: v.coupleNames || null,
          consentGiven: v.consentGiven,
          shareWithThirdParties: v.shareWithThirdParties,
        },
      },
      { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetMyAccountQueryKey() }) },
    ),
  );

  const handleExportPersonalData = async () => {
    const res = await exportData.refetch();
    if (!res.data) return;
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wedpho-personal-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Your information belongs to you', 'بياناتك ملكك')}
        title={bi('Account settings', 'إعدادات الحساب')}
        sub={bi('Update account details, manage PDPL consent, export data, or delete your account.', 'تحديث البيانات الشخصية وإدارة الموافقات وتصدير البيانات أو حذف الحساب.')}
      />

      {account.isLoading ? (
        <Loading />
      ) : account.isError ? (
        <ErrorState message={bi('Sign in to access account and data controls.', 'سجّل الدخول للوصول إلى إعدادات الحساب والبيانات.')} />
      ) : (
        <div className="space-y-5">
          <Card>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('Account details', 'تفاصيل الحساب')}</p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('The basics', 'البيانات الأساسية')}</h2>
            <Form {...form}>
              <form onSubmit={submit} className="mt-5 grid gap-4 md:grid-cols-2">
                <label className="grid gap-1 text-xs">
                  {bi('Full name', 'الاسم الكامل')}
                  <input
                    {...form.register('fullName', {
                      required: bi('Enter your full name.', 'أدخل اسمك الكامل.'),
                      validate: (value) => (value.trim().length > 0 && value.trim().length <= 120) || bi('Name must be 1–120 characters.', 'يجب أن يتراوح الاسم بين حرف واحد و120 حرفاً.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-settings-name"
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  {bi('Phone', 'رقم الهاتف')}
                  <input {...form.register('phone')} className="rounded-lg border border-input bg-background p-3 text-sm" data-testid="input-settings-phone" />
                </label>
                {account.data?.role === 'Couple' && (
                  <label className="grid gap-1 text-xs md:col-span-2">
                    {bi('Couple names', 'أسماء العروسين')}
                    <input {...form.register('coupleNames')} className="rounded-lg border border-input bg-background p-3 text-sm" data-testid="input-settings-couple-names" />
                  </label>
                )}
                <div className="md:col-span-2">
                  <Button type="submit" testId="button-save-settings" disabled={update.isPending}>
                    {update.isPending ? bi('Saving…', 'جاري الحفظ…') : bi('Save account details', 'حفظ البيانات')}
                  </Button>
                  {update.isSuccess && (
                    <span className="text-xs text-primary ltr:ml-3 rtl:mr-3" data-testid="status-settings-saved">
                      {bi('Saved.', 'تم الحفظ.')}
                    </span>
                  )}
                </div>
              </form>
            </Form>
            <FormSubmissionError error={update.error} />
          </Card>

          <Card>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
              {bi('Consent & PDPL data rights', 'الموافقة وحقوق البيانات')}
            </p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Choose what you share.', 'تحكم في موافقاتك.')}</h2>
            <Form {...form} showValidationSummary={false}>
              <form onSubmit={submit} className="mt-5 grid gap-4">
                <label className="flex items-start gap-3 rounded-xl bg-secondary/55 p-4 text-xs leading-5">
                  <input type="checkbox" {...form.register('consentGiven')} className="mt-1" data-testid="checkbox-settings-consent" />
                  <span>
                    <strong>{bi('Account and booking data processing', 'معالجة بيانات الحساب والحجوزات')}</strong>
                    <br />
                    {bi('Allow Wedpho to process information needed to provide the service. Unchecking withdraws consent.', 'السماح لمنصة ويدفو بمعالجة البيانات اللازمة لتشغيل الخدمة. إزالة التحديد تسحب الموافقة.')}
                  </span>
                </label>
                <label className="flex items-start gap-3 rounded-xl bg-secondary/55 p-4 text-xs leading-5">
                  <input type="checkbox" {...form.register('shareWithThirdParties')} className="mt-1" data-testid="checkbox-settings-third-party" />
                  <span>
                    <strong>{bi('Third-party sharing preference', 'المشاركة مع جهات خارجية')}</strong>
                    <br />
                    {bi('Keep unchecked to prevent sharing your personal data with external systems.', 'اتركه غير محدد لمنع مشاركة بياناتك مع أي جهات خارجية.')}
                  </span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="outline" testId="button-save-consent">
                    {bi('Save consent choices', 'حفظ خيارات الموافقة')}
                  </Button>
                  <Button variant="outline" testId="button-export-personal-data" onClick={() => void handleExportPersonalData()}>
                    <Download size={14} /> {bi('Download my personal data (JSON)', 'تحميل بياناتي الشخصية (JSON)')}
                  </Button>
                </div>
              </form>
            </Form>
          </Card>

          <Card className="border-destructive/30">
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-destructive">{bi('Data rights', 'حذف الحساب')}</p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Delete your account', 'حذف الحساب نهائياً')}</h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {bi('This permanently removes your profile, credentials, and personal contact data.', 'سيؤدي هذا إلى إزالة ملفك وبيانات دخولك وتفاصيل تواصلك نهائياً.')}
            </p>
            <div className="mt-4">
              <Button variant="outline" testId="button-delete-account" disabled={remove.isPending} onClick={() => setConfirmDeleteOpen(true)}>
                <X size={14} /> {remove.isPending ? bi('Deleting…', 'جاري الحذف…') : bi('Request account deletion', 'طلب حذف الحساب')}
              </Button>
            </div>
            {remove.isError && (
              <p className="mt-3 text-xs text-destructive" data-testid="status-delete-account-error">
                {bi('Deletion couldn’t be completed right now.', 'تعذر إتمام حذف الحساب حالياً.')}
              </p>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={bi('Permanently delete your account?', 'هل تريد حذف حسابك نهائياً؟')}
        description={bi('This action cannot be undone. Your personal profile and credentials will be erased immediately.', 'لا يمكن التراجع عن هذا الإجراء. سيتم محو ملفك الشخصي وبيانات دخولك فوراً.')}
        confirmLabel={bi('Yes, delete account', 'نعم، احذف الحساب')}
        danger
        busy={remove.isPending}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() =>
          remove.mutate(undefined, {
            onSuccess: () => {
              setConfirmDeleteOpen(false);
              qc.clear();
              setLocation('/');
            },
          })
        }
      />
    </div>
  );
}
