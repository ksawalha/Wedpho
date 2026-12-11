import { useState } from 'react';
import { Link } from 'wouter';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Form, FormSubmissionError } from '@/components/ui/form';
import { ArrowDown, ArrowRight, ArrowUp, CalendarDays, Check, Plus, Star, Trash2, Upload, X } from 'lucide-react';
import {
  useGetMyPhotographerProfile,
  useUpdateMyPhotographerProfile,
  useListPhotographerReviews,
  useActOnReview,
  useListMyPackages,
  useCreateMyPackage,
  useUpdateMyPackage,
  useDeleteMyPackage,
  useListMyUnavailableDates,
  useAddUnavailableDate,
  useRemoveUnavailableDate,
  useRequestPortfolioUpload,
  useCreatePortfolioPhoto,
  useUpdatePortfolioPhoto,
  useDeletePortfolioPhoto,
  useListMyPrintSizes,
  useCreatePrintSize,
  useDeletePrintSize,
  getGetMyPhotographerProfileQueryKey,
  getListPhotographerReviewsQueryKey,
  getListMyPackagesQueryKey,
  getListMyUnavailableDatesQueryKey,
  getListMyPrintSizesQueryKey,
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
  compressImageForPreview,
} from '@/components/shared';

export function ProfilePage() {
  const { bi } = useI18n();
  const profile = useGetMyPhotographerProfile();
  const update = useUpdateMyPhotographerProfile();
  const printSizes = useListMyPrintSizes();
  const createPrintSize = useCreatePrintSize();
  const deletePrintSize = useDeletePrintSize();
  const requestPortfolioUpload = useRequestPortfolioUpload();
  const createPortfolioPhoto = useCreatePortfolioPhoto();
  const updatePortfolioPhoto = useUpdatePortfolioPhoto();
  const deletePortfolioPhoto = useDeletePortfolioPhoto();
  const respond = useActOnReview();
  const qc = useQueryClient();

  const reviews = useListPhotographerReviews(profile.data?.id ?? 0, {
    query: { enabled: !!profile.data?.id, queryKey: getListPhotographerReviewsQueryKey(profile.data?.id ?? 0) },
  });

  const form = useForm({
    defaultValues: {
      studioName: '',
      bio: '',
      yearsExperience: 0,
      areasCovered: '',
      services: '',
      shootingStyles: '',
      contactDetails: '',
      existingWorkLinks: '',
    },
  });

  const [initialized, setInitialized] = useState(false);
  const [replyDraft, setReplyDraft] = useState<Record<number, string>>({});
  const [replyDraftError, setReplyDraftError] = useState<Record<number, string>>({});
  const [albumName, setAlbumName] = useState('Weddings');
  const [newSizeLabel, setNewSizeLabel] = useState('');
  const [newSizeError, setNewSizeError] = useState<string | null>(null);
  const [uploadingPortfolio, setUploadingPortfolio] = useState(false);
  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState<number | null>(null);

  if (profile.data && !initialized) {
    form.reset({
      studioName: profile.data.studioName,
      bio: profile.data.bio,
      yearsExperience: profile.data.yearsExperience,
      areasCovered: profile.data.areasCovered.join(', '),
      services: profile.data.services.join(', '),
      shootingStyles: profile.data.shootingStyles.join(', '),
      contactDetails: profile.data.contactDetails || '',
      existingWorkLinks: (profile.data.existingWorkLinks ?? []).join('\n'),
    });
    setInitialized(true);
  }

  if (profile.isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-10">
        <Loading />
      </div>
    );
  }

  const onSubmit = form.handleSubmit((v) =>
    update.mutate(
      {
        data: {
          studioName: v.studioName,
          bio: v.bio,
          yearsExperience: Number(v.yearsExperience),
          areasCovered: v.areasCovered.split(',').map((x) => x.trim()).filter(Boolean),
          services: v.services.split(',').map((x) => x.trim()).filter(Boolean),
          shootingStyles: v.shootingStyles.split(',').map((x) => x.trim()).filter(Boolean),
          contactDetails: v.contactDetails || undefined,
          existingWorkLinks: v.existingWorkLinks.split('\n').map((x) => x.trim()).filter(Boolean),
        },
      },
      { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() }) },
    ),
  );

  const handlePortfolioUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPortfolio(true);
    try {
      for (const file of Array.from(files)) {
        const compressed = await compressImageForPreview(file);
        const ticket = await requestPortfolioUpload.mutateAsync({
          data: {
            fileName: file.name,
            contentType: compressed.type || file.type || 'image/jpeg',
            sizeBytes: compressed.size,
          },
        });
        const putRes = await fetch(ticket.uploadUrl, {
          method: 'PUT',
          body: compressed,
          headers: { 'Content-Type': compressed.type || 'image/jpeg' },
        });
        if (!putRes.ok) continue;
        await createPortfolioPhoto.mutateAsync({
          data: {
            objectKey: ticket.objectKey,
            fileName: file.name,
            album: albumName.trim() || 'Weddings',
            sortOrder: 0,
          },
        });
      }
      void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() });
    } finally {
      setUploadingPortfolio(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Your public presence', 'ملف الاستوديو')}
        title={bi('Studio profile', 'ملف الاستوديو')}
        sub={bi('Details, sample work links, portfolio albums, and offered print sizes.', 'البيانات وروابط الأعمال السابقة وألبومات المعرض وأحجام الطباعة المتوفرة.')}
        actions={<StatusPill status={profile.data?.approvalStatus || 'Pending'} />}
      />

      {profile.isError ? (
        <ErrorState
          retry={() => profile.refetch()}
          message={bi('Photographer profile access is available to photographer accounts.', 'هذه الصفحة مخصصة لحسابات المصورين.')}
        />
      ) : (
        <div className="space-y-6">
          <Card>
            <Form {...form}>
              <FormSubmissionError error={update.error} />
              <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-1.5 text-xs">
                  {bi('Studio name', 'اسم الاستوديو')}
                  <input
                    {...form.register('studioName', {
                      required: bi('Enter a studio name.', 'أدخل اسم الاستوديو.'),
                      validate: (value) => (value.trim().length > 0 && value.trim().length <= 120) || bi('Studio name must be 1–120 characters.', 'يجب أن يتراوح اسم الاستوديو بين حرف واحد و120 حرفاً.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-studio-name"
                  />
                </label>
                <label className="grid gap-1.5 text-xs">
                  {bi('Years of experience', 'سنوات الخبرة')}
                  <input
                    type="number"
                    min="0"
                    max="80"
                    step="1"
                    {...form.register('yearsExperience', {
                      valueAsNumber: true,
                      validate: (value) => (Number.isInteger(value) && value >= 0 && value <= 80) || bi('Enter a whole number from 0 to 80.', 'أدخل عدداً صحيحاً من 0 إلى 80.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-years-experience"
                  />
                </label>
                <label className="grid gap-1.5 text-xs md:col-span-2">
                  {bi('Biography', 'نبذة عن الاستوديو')}
                  <textarea
                    rows={4}
                    {...form.register('bio', {
                      required: bi('Add a short biography.', 'أضف نبذة قصيرة عن الاستوديو.'),
                      validate: (value) => (value.trim().length > 0 && value.length <= 3000) || bi('Biography must be 1–3000 characters.', 'يجب أن تتراوح النبذة بين حرف واحد و3000 حرف.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-studio-bio"
                  />
                </label>
                <label className="grid gap-1.5 text-xs">
                  {bi('Areas covered (comma-separated)', 'المناطق المغطاة (مفصولة بفاصلة)')}
                  <input
                    {...form.register('areasCovered', {
                      validate: (value) => value.split(',').filter((item) => item.trim()).length <= 30 || bi('Enter no more than 30 areas.', 'أدخل 30 منطقة كحد أقصى.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-areas-covered"
                  />
                </label>
                <label className="grid gap-1.5 text-xs">
                  {bi('Services (Photography, Videography, Cinematic filming)', 'الخدمات')}
                  <input
                    {...form.register('services', {
                      validate: (value) => value.split(',').filter((item) => item.trim()).length <= 20 || bi('Enter no more than 20 services.', 'أدخل 20 خدمة كحد أقصى.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-services"
                  />
                </label>
                <label className="grid gap-1.5 text-xs">
                  {bi('Shooting styles', 'أساليب التصوير')}
                  <input
                    {...form.register('shootingStyles', {
                      validate: (value) => value.split(',').filter((item) => item.trim()).length <= 20 || bi('Enter no more than 20 shooting styles.', 'أدخل 20 أسلوب تصوير كحد أقصى.'),
                    })}
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-shooting-styles"
                  />
                </label>
                <label className="grid gap-1.5 text-xs">
                  {bi('Contact details', 'بيانات التواصل')}
                  <input {...form.register('contactDetails')} className="rounded-lg border border-input bg-background p-3 text-sm" data-testid="input-contact-details" />
                </label>
                <label className="grid gap-1.5 text-xs md:col-span-2">
                  {bi('Existing work / social links (one HTTPS URL per line)', 'روابط الأعمال السابقة / انستغرام (رابط في كل سطر)')}
                  <textarea
                    rows={2}
                    {...form.register('existingWorkLinks', {
                      validate: (value) => {
                        const links = value.split('\n').map((link) => link.trim()).filter(Boolean);
                        if (links.length > 30) return bi('Enter no more than 30 portfolio links.', 'أدخل 30 رابطاً للأعمال كحد أقصى.');
                        return links.every((link) => {
                          try {
                            const url = new URL(link);
                            return url.protocol === 'https:' || url.protocol === 'http:';
                          } catch {
                            return false;
                          }
                        }) || bi('Each portfolio link must be a valid HTTP or HTTPS URL.', 'يجب أن يكون كل رابط صالحاً ويبدأ بـ HTTP أو HTTPS.');
                      },
                    })}
                    placeholder="https://instagram.com/yourstudio"
                    className="rounded-lg border border-input bg-background p-3 text-sm"
                    data-testid="input-existing-links"
                  />
                </label>
                {profile.data?.rejectionReason && (
                  <p className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive md:col-span-2" data-testid="text-rejection-reason">
                    {bi('Admin notes:', 'ملاحظات الإدارة:')} {profile.data.rejectionReason}
                  </p>
                )}
                <div className="flex items-center gap-3 md:col-span-2">
                  <Button type="submit" testId="button-save-profile" disabled={update.isPending}>
                    {update.isPending ? bi('Saving…', 'جاري الحفظ…') : bi('Save profile', 'حفظ الملف')}
                  </Button>
                  {update.isSuccess && (
                    <span className="text-xs text-primary" data-testid="status-profile-saved">
                      {bi('Changes saved.', 'تم حفظ التغييرات.')}
                    </span>
                  )}
                </div>
              </form>
            </Form>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Link href="/photographer/packages" className="rounded-full border border-border px-4 py-2 text-xs" data-testid="link-profile-packages">
              {bi('Manage packages', 'إدارة الباقات')} <ArrowRight className="inline ltr:ml-1 rtl:mr-1 rtl:rotate-180" size={12} />
            </Link>
            <Link href="/photographer/availability" className="rounded-full border border-border px-4 py-2 text-xs" data-testid="link-profile-availability">
              {bi('Set availability', 'إدارة التوفر')} <ArrowRight className="inline ltr:ml-1 rtl:mr-1 rtl:rotate-180" size={12} />
            </Link>
          </div>

          {/* Portfolio Album Manager (3.1 Req.2 & 4.1.3) */}
          {profile.data && (
            <Card>
              <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                {bi('Albums & compressed previews', 'الألبومات والمعرض')}
              </p>
              <h2 className="mt-2 font-editorial text-3xl">{bi('Portfolio photos', 'صور معرض الأعمال')}</h2>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input
                  value={albumName}
                  onChange={(e) => setAlbumName(e.target.value)}
                  placeholder={bi('Album name (e.g. Ceremony)', 'اسم الألبوم')}
                  className="rounded-full border border-input bg-background px-4 py-2.5 text-xs"
                  data-testid="input-portfolio-album"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground" data-testid="label-upload-portfolio">
                  <Upload size={14} /> {uploadingPortfolio ? bi('Uploading…', 'جاري الرفع…') : bi('Upload photos to album', 'رفع صور للألبوم')}
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="sr-only"
                    disabled={uploadingPortfolio}
                    onChange={(e) => {
                      void handlePortfolioUpload(e.target.files);
                      e.target.value = '';
                    }}
                    data-testid="input-upload-portfolio"
                  />
                </label>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {(profile.data.portfolioPhotos ?? []).map((photo, index) => (
                  <div key={photo.id} className="overflow-hidden rounded-xl border border-border bg-secondary/35">
                    <img
                      src={photo.previewUrl || ''}
                      alt={photo.album}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                      <span className="truncate font-medium">{photo.album}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title={bi('Move earlier', 'تقديم')}
                          onClick={() =>
                            updatePortfolioPhoto.mutate(
                              { photoId: photo.id, data: { sortOrder: Math.max(1, photo.sortOrder - 1) } },
                              { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() }) },
                            )
                          }
                          disabled={index === 0}
                          className="rounded p-1 hover:bg-secondary disabled:opacity-30"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          title={bi('Move later', 'تأخير')}
                          onClick={() =>
                            updatePortfolioPhoto.mutate(
                              { photoId: photo.id, data: { sortOrder: photo.sortOrder + 1 } },
                              { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() }) },
                            )
                          }
                          className="rounded p-1 hover:bg-secondary"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          title={bi('Remove', 'حذف')}
                          onClick={() => setConfirmDeletePhotoId(photo.id)}
                          className="rounded p-1 text-destructive hover:bg-destructive/10"
                          data-testid={`button-delete-portfolio-${photo.id}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Offered Print Sizes Manager (3.5 Req.2 & DFD 1.0) */}
          <Card>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
              {bi('Print shop options', 'خيارات الطباعة')}
            </p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Offered print sizes', 'أحجام الطباعة المتاحة')}</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <input
                value={newSizeLabel}
                maxLength={64}
                aria-invalid={!!newSizeError}
                onChange={(e) => {
                  setNewSizeLabel(e.target.value);
                  setNewSizeError(null);
                  createPrintSize.reset();
                }}
                placeholder="e.g. 20×30 cm"
                className="rounded-full border border-input bg-background px-4 py-2 text-xs"
                data-testid="input-new-print-size"
              />
              <Button
                variant="outline"
                testId="button-add-print-size"
                disabled={createPrintSize.isPending}
                onClick={() => {
                  const label = newSizeLabel.trim();
                  if (!label) {
                    setNewSizeError(bi('Enter a print size label.', 'أدخل اسم حجم الطباعة.'));
                    return;
                  }
                  if (label.length > 64) {
                    setNewSizeError(bi('Print size label must be 64 characters or fewer.', 'يجب ألا يتجاوز اسم حجم الطباعة 64 حرفاً.'));
                    return;
                  }
                  setNewSizeError(null);
                  createPrintSize.mutate(
                    { data: { label } },
                    {
                      onSuccess: () => {
                        setNewSizeLabel('');
                        setNewSizeError(null);
                        void qc.invalidateQueries({ queryKey: getListMyPrintSizesQueryKey() });
                        void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() });
                      },
                    },
                  );
                }}
              >
                <Plus size={14} /> {bi('Add print size', 'إضافة حجم')}
              </Button>
            </div>
            {newSizeError && <p className="mt-2 text-xs text-destructive" role="alert" data-testid="status-print-size-validation">{newSizeError}</p>}
            <FormSubmissionError error={createPrintSize.error} />
            <div className="mt-4 flex flex-wrap gap-2">
              {(printSizes.data ?? []).map((sz) => (
                <span key={sz.id} className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/45 px-3 py-1.5 text-xs">
                  {sz.label}
                  <button
                    type="button"
                    onClick={() =>
                      deletePrintSize.mutate(
                        { printSizeId: sz.id },
                        {
                          onSuccess: () => {
                            void qc.invalidateQueries({ queryKey: getListMyPrintSizesQueryKey() });
                            void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() });
                          },
                        },
                      )
                    }
                    className="text-muted-foreground hover:text-destructive"
                    data-testid={`button-delete-print-size-${sz.id}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          </Card>

          {/* Reviews & One-Time Public Replies */}
          {profile.data && (
            <Card>
              <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                {bi('Verified booking feedback', 'تقييمات الحجوزات الموثقة')}
              </p>
              <h2 className="mt-2 font-editorial text-3xl">{bi('Reviews & replies', 'التقييمات والردود')}</h2>
              {reviews.isLoading ? (
                <div className="mt-4">
                  <Loading />
                </div>
              ) : reviews.isError ? (
                <div className="mt-4">
                  <ErrorState retry={() => reviews.refetch()} />
                </div>
              ) : !reviews.data?.length ? (
                <div className="mt-4">
                  <Empty
                    title={bi('No reviews yet', 'لا توجد تقييمات بعد')}
                    hint={bi('Verified reviews appear here after completed bookings.', 'تظهر التقييمات بعد إتمام الحجوزات.')}
                  />
                </div>
              ) : (
                <div className="mt-4 grid gap-3">
                  <FormSubmissionError error={respond.error} />
                  {reviews.data.map((review) => (
                    <div key={review.id} className="rounded-xl border border-border p-4" data-testid={`studio-review-${review.id}`}>
                      <div className="flex justify-between">
                        <p className="text-xs font-semibold">{review.coupleName}</p>
                        <p className="flex items-center gap-1 text-xs">
                          <Star size={12} className="fill-accent text-accent" />
                          {review.rating}
                        </p>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-muted-foreground">{review.comment}</p>
                      {review.reply ? (
                        <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-xs leading-5">
                          <strong>{bi('Your reply', 'ردك')}</strong>
                          <br />
                          {review.reply}
                        </p>
                      ) : (
                        <div className="mt-3 flex gap-2">
                          <input
                            value={replyDraft[review.id] || ''}
                            aria-invalid={!!replyDraftError[review.id]}
                            onChange={(e) => {
                              setReplyDraft((old) => ({ ...old, [review.id]: e.target.value }));
                              setReplyDraftError((old) => ({ ...old, [review.id]: '' }));
                              respond.reset();
                            }}
                            maxLength={2000}
                            placeholder={bi('Write one public reply', 'اكتب رداً عاماً واحداً')}
                            className="min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-xs"
                            data-testid={`input-review-reply-${review.id}`}
                          />
                          <Button
                            testId={`button-reply-review-${review.id}`}
                            disabled={respond.isPending}
                            onClick={() => {
                              const text = (replyDraft[review.id] || '').trim();
                              if (!text) {
                                setReplyDraftError((old) => ({ ...old, [review.id]: bi('Write a reply before submitting.', 'اكتب الرد قبل الإرسال.') }));
                                return;
                              }
                              setReplyDraftError((old) => ({ ...old, [review.id]: '' }));
                              respond.mutate(
                                { reviewId: review.id, data: { action: 'reply', text } },
                                {
                                  onSuccess: () => {
                                    setReplyDraft((old) => ({ ...old, [review.id]: '' }));
                                    void qc.invalidateQueries({ queryKey: getListPhotographerReviewsQueryKey(profile.data!.id) });
                                  },
                                },
                              );
                            }}
                          >
                            {bi('Reply', 'رد')}
                          </Button>
                        </div>
                      )}
                      {replyDraftError[review.id] && <p className="mt-2 text-xs text-destructive" role="alert">{replyDraftError[review.id]}</p>}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmDeletePhotoId !== null}
        title={bi('Delete portfolio photo?', 'حذف صورة من المعرض؟')}
        description={bi('This permanently removes the photo from your studio portfolio.', 'سيتم حذف هذه الصورة نهائياً من معرض الاستوديو.')}
        confirmLabel={bi('Delete photo', 'حذف الصورة')}
        danger
        busy={deletePortfolioPhoto.isPending}
        onCancel={() => setConfirmDeletePhotoId(null)}
        onConfirm={() => {
          if (confirmDeletePhotoId === null) return;
          deletePortfolioPhoto.mutate(
            { photoId: confirmDeletePhotoId },
            {
              onSuccess: () => {
                setConfirmDeletePhotoId(null);
                void qc.invalidateQueries({ queryKey: getGetMyPhotographerProfileQueryKey() });
              },
            },
          );
        }}
      />
    </div>
  );
}

export function PackagesPage() {
  const { bi } = useI18n();
  const query = useListMyPackages();
  const create = useCreateMyPackage();
  const update = useUpdateMyPackage();
  const remove = useDeleteMyPackage();
  const qc = useQueryClient();
  const form = useForm({
    defaultValues: { name: '', description: '', inclusions: '', priceJod: 0, priceType: 'Fixed' },
  });
  const [editing, setEditing] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const save = form.handleSubmit((v) => {
    const data = {
      name: v.name,
      description: v.description,
      inclusions: v.inclusions.split('\n').map((x) => x.trim()).filter(Boolean),
      priceJod: Number(v.priceJod),
      priceType: v.priceType as 'Fixed' | 'Hourly',
    };
    const done = () => {
      void qc.invalidateQueries({ queryKey: getListMyPackagesQueryKey() });
      setEditing(null);
      form.reset({ name: '', description: '', inclusions: '', priceJod: 0, priceType: 'Fixed' });
    };
    if (editing) update.mutate({ packageId: editing, data }, { onSuccess: done });
    else create.mutate({ data }, { onSuccess: done });
  });

  const packages = query.data || [];
  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Transparent by design', 'وضوح الأسعار')}
        title={bi('Packages', 'الباقات')}
        sub={bi('Clear JOD rates help couples choose with confidence.', 'الأسعار الواضحة بالدينار الأردني تساعد العروسين على الاختيار بثقة.')}
      />
      {query.isLoading ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState retry={() => query.refetch()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {packages.map((pkg) => (
            <Card key={pkg.id} className="relative">
              <div className="flex justify-between">
                <span className="rounded-full bg-secondary px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider">
                  {pkg.priceType}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(pkg.id);
                      form.reset({
                        name: pkg.name,
                        description: pkg.description,
                        inclusions: pkg.inclusions.join('\n'),
                        priceJod: pkg.priceJod,
                        priceType: pkg.priceType,
                      });
                    }}
                    className="text-xs text-accent"
                    data-testid={`button-edit-package-${pkg.id}`}
                  >
                    {bi('Edit', 'تعديل')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(pkg.id)}
                    className="text-xs text-destructive"
                    data-testid={`button-delete-package-${pkg.id}`}
                  >
                    {bi('Remove', 'حذف')}
                  </button>
                </div>
              </div>
              <h2 className="mt-4 font-editorial text-3xl">{pkg.name}</h2>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{pkg.description}</p>
              <ul className="mt-4 grid gap-2">
                {pkg.inclusions.map((inc, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs">
                    <Check size={13} className="text-primary" />
                    {inc}
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-border pt-4 font-mono text-xl">
                {pkg.priceJod} <span className="text-xs">JOD</span>
              </p>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <div className="mb-5">
          <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
            {editing ? bi('Refine a package', 'تعديل الباقة') : bi('Add to your offering', 'إضافة باقة')}
          </p>
          <h2 className="mt-2 font-editorial text-3xl">{editing ? bi('Edit package', 'تعديل الباقة') : bi('New package', 'باقة جديدة')}</h2>
        </div>
        <Form {...form}>
          <FormSubmissionError error={editing ? update.error : create.error} />
          <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-1 text-xs">
              {bi('Package name', 'اسم الباقة')}
              <input
                {...form.register('name', {
                  required: bi('Enter a package name.', 'أدخل اسم الباقة.'),
                  validate: (value) => (value.trim().length > 0 && value.trim().length <= 100) || bi('Package name must be 1–100 characters.', 'يجب أن يتراوح اسم الباقة بين حرف واحد و100 حرف.'),
                })}
                className="rounded-lg border border-input bg-background p-3 text-sm"
                data-testid="input-package-name"
              />
            </label>
            <label className="grid gap-1 text-xs">
              {bi('Price in JOD', 'السعر بالدينار الأردني')}
              <input
                type="number"
                min="0.01"
                max="1000000"
                step="0.01"
                aria-describedby="package-price-help"
                {...form.register('priceJod', {
                  valueAsNumber: true,
                  validate: (value) => (Number.isFinite(value) && value > 0 && value <= 1_000_000) || bi('Enter a price greater than 0 and no more than 1,000,000 JOD.', 'أدخل سعراً أكبر من 0 ولا يتجاوز 1,000,000 دينار أردني.'),
                })}
                className="rounded-lg border border-input bg-background p-3 text-sm"
                data-testid="input-package-price"
              />
              <span id="package-price-help" className="text-[11px] text-muted-foreground">
                {bi('Price must be greater than 0 JOD.', 'يجب أن يكون السعر أكبر من 0 دينار أردني.')}
              </span>
            </label>
            <label className="grid gap-1 text-xs">
              {bi('Pricing type', 'نوع التسعير')}
              <select
                {...form.register('priceType', { required: bi('Choose a pricing type.', 'اختر نوع التسعير.') })}
                className="rounded-lg border border-input bg-background p-3 text-sm"
                data-testid="select-package-price-type"
              >
                <option value="Fixed">{bi('Fixed price', 'سعر ثابت')}</option>
                <option value="Hourly">{bi('Hourly', 'بالساعة')}</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs">
              {bi('Description', 'الوصف')}
              <textarea
                {...form.register('description', {
                  required: bi('Add a package description.', 'أضف وصفاً للباقة.'),
                  validate: (value) => (value.trim().length > 0 && value.length <= 1000) || bi('Description must be 1–1000 characters.', 'يجب أن يتراوح الوصف بين حرف واحد و1000 حرف.'),
                })}
                rows={2}
                className="rounded-lg border border-input bg-background p-3 text-sm"
                data-testid="input-package-description"
              />
            </label>
            <label className="grid gap-1 text-xs md:col-span-2">
              {bi('Inclusions (one per line)', 'ما تشمله الباقة (عنصر في كل سطر)')}
              <textarea
                {...form.register('inclusions', {
                  validate: (value) => value.split('\n').filter((line) => line.trim()).length <= 40 || bi('Enter no more than 40 inclusions.', 'أدخل 40 عنصراً كحد أقصى.'),
                })}
                rows={4}
                className="rounded-lg border border-input bg-background p-3 text-sm"
                data-testid="input-package-inclusions"
              />
            </label>
            <div className="flex gap-2 md:col-span-2">
              <Button type="submit" testId="button-save-package" disabled={create.isPending || update.isPending}>
                {editing ? bi('Save changes', 'حفظ التغييرات') : bi('Add package', 'إضافة الباقة')}
              </Button>
              {editing && (
                <Button
                  variant="quiet"
                  testId="button-cancel-package-edit"
                  onClick={() => {
                    setEditing(null);
                    form.reset();
                  }}
                >
                  {bi('Cancel', 'إلغاء')}
                </Button>
              )}
            </div>
          </form>
        </Form>
      </Card>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title={bi('Remove package?', 'حذف الباقة؟')}
        description={bi('Historical bookings keep their reference, but couples will no longer see this package.', 'ستبقى الحجوزات السابقة كما هي ولن تظهر الباقة للأزواج الجدد.')}
        confirmLabel={bi('Remove package', 'حذف الباقة')}
        danger
        busy={remove.isPending}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId === null) return;
          remove.mutate(
            { packageId: confirmDeleteId },
            {
              onSuccess: () => {
                setConfirmDeleteId(null);
                void qc.invalidateQueries({ queryKey: getListMyPackagesQueryKey() });
              },
            },
          );
        }}
      />
    </div>
  );
}

export function AvailabilityPage() {
  const { bi } = useI18n();
  const dates = useListMyUnavailableDates();
  const add = useAddUnavailableDate();
  const remove = useRemoveUnavailableDate();
  const qc = useQueryClient();
  const form = useForm({ defaultValues: { date: '', reason: '' } });
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const submit = form.handleSubmit((v) =>
    add.mutate(
      { data: { date: v.date, reason: v.reason || null } },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getListMyUnavailableDatesQueryKey() });
          form.reset();
        },
      },
    ),
  );
  const days = dates.data || [];

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Protect your calendar', 'إدارة التقويم')}
        title={bi('Availability', 'التوفر')}
        sub={bi('Mark dates you cannot take a booking.', 'حدد التواريخ غير المتاحة للحجز.')}
      />
      <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
        <Card>
          <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('Block a date', 'إغلاق تاريخ')}</p>
          <h2 className="mt-2 font-editorial text-3xl">{bi('Keep your calendar up to date.', 'حدّث تقويمك باستمرار.')}</h2>
          <Form {...form}>
            <FormSubmissionError error={add.error} />
            <form onSubmit={submit} className="mt-5 grid gap-3">
              <label className="grid gap-1 text-xs">
                {bi('Date', 'التاريخ')}
                <input
                  type="date"
                  min={today}
                  {...form.register('date', {
                    required: bi('Choose a date.', 'اختر تاريخاً.'),
                    validate: (value) => value >= today || bi('Date cannot be in the past.', 'لا يمكن اختيار تاريخ في الماضي.'),
                  })}
                  className="rounded-lg border border-input bg-background p-3 text-sm"
                  data-testid="input-unavailable-date"
                />
              </label>
              <label className="grid gap-1 text-xs">
                {bi('Reason (optional)', 'السبب (اختياري)')}
                <input {...form.register('reason')} className="rounded-lg border border-input bg-background p-3 text-sm" data-testid="input-unavailable-reason" />
              </label>
              <Button type="submit" testId="button-add-unavailable-date" disabled={add.isPending}>
                {bi('Block date', 'تحديد كغير متاح')}
              </Button>
            </form>
          </Form>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('Unavailable dates', 'التواريخ المغلقة')}</p>
              <h2 className="mt-2 font-editorial text-3xl">{bi('Your blocked dates', 'تواريخك غير المتاحة')}</h2>
            </div>
            <CalendarDays className="text-muted-foreground" />
          </div>
          {dates.isLoading ? (
            <div className="mt-5">
              <Loading />
            </div>
          ) : dates.isError ? (
            <div className="mt-5">
              <ErrorState retry={() => dates.refetch()} />
            </div>
          ) : !days.length ? (
            <div className="mt-5">
              <Empty title={bi('Nothing blocked', 'لا توجد تواريخ مغلقة')} hint={bi('Your calendar is open for new requests.', 'تقويمك مفتوح للطلبات الجديدة.')} />
            </div>
          ) : (
            <div className="mt-5 grid gap-2">
              {days.map((day, i) => (
                <div key={day.id ?? day.date} className="flex items-center justify-between gap-3 rounded-xl bg-secondary/55 p-4" data-testid={`row-unavailable-${day.id ?? i}`}>
                  <div>
                    <p className="text-sm font-semibold">{day.date}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{day.reason || bi('Unavailable', 'غير متاح')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      day.id &&
                      remove.mutate(
                        { dateId: day.id },
                        { onSuccess: () => void qc.invalidateQueries({ queryKey: getListMyUnavailableDatesQueryKey() }) },
                      )
                    }
                    className="rounded-full border border-border p-2 text-muted-foreground hover:text-destructive"
                    aria-label={bi('Remove unavailable date', 'إزالة التاريخ')}
                    data-testid={`button-remove-unavailable-${day.id ?? i}`}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
