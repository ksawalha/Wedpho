import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Form, FormSubmissionError } from '@/components/ui/form';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  Clock3,
  Flag,
  Heart,
  Search,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  useListPhotographers,
  useGetPhotographer,
  useGetPhotographerAvailability,
  useListPhotographerReviews,
  useCreateBooking,
  useActOnReview,
  useGetMyAccount,
  getListMyBookingsQueryKey,
  getListPhotographerReviewsQueryKey,
  type ListPhotographersParams,
} from '@workspace/api-client-react';
import {
  AMMAN_AREAS,
  STANDARD_SERVICES,
  STANDARD_STYLES,
  useI18n,
} from '@/lib/i18n';
import {
  Button,
  Card,
  Empty,
  ErrorState,
  Loading,
  PageTitle,
  fallbackImages,
} from '@/components/shared';

export function HomePage() {
  const { t, bi, styleLabel, serviceLabel } = useI18n();
  const [search, setSearch] = useState('');
  const [style, setStyle] = useState('');
  const [service, setService] = useState('');
  const [area, setArea] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [sort, setSort] = useState<'recommended' | 'rating' | 'price-low' | 'price-high'>('recommended');

  const params = useMemo<ListPhotographersParams>(
    () => ({
      ...(search ? { search } : {}),
      ...(style ? { style } : {}),
      ...(service ? { service } : {}),
      ...(area ? { area } : {}),
      ...(eventDate ? { eventDate } : {}),
      ...(minPrice !== '' ? { minPrice: Number(minPrice) } : {}),
      ...(maxPrice !== '' ? { maxPrice: Number(maxPrice) } : {}),
      ...(minRating !== '' ? { minRating: Number(minRating) } : {}),
      sort,
    }),
    [search, style, service, area, eventDate, minPrice, maxPrice, minRating, sort],
  );

  const query = useListPhotographers(params);
  const data = query.data ?? [];

  const hasFilters = Boolean(search || style || service || area || eventDate || minPrice || maxPrice || minRating);
  const clearFilters = () => {
    setSearch('');
    setStyle('');
    setService('');
    setArea('');
    setEventDate('');
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setSort('recommended');
  };

  return (
    <div className="mx-auto max-w-[1440px] px-5 pb-10 md:px-10">
      <section className="relative mt-3 grid min-h-[calc(100dvh-96px)] overflow-hidden rounded-[28px] bg-[#d9cbbb] md:mt-4 md:h-[calc(100dvh-104px)] md:max-h-[680px] md:min-h-[460px] md:grid-cols-[1fr_.92fr]">
        <div className="relative z-10 flex flex-col justify-center px-6 py-7 md:px-12 md:py-8 lg:px-14">
          <div className="mb-4 flex items-center gap-3">
            <span className="h-px w-9 bg-accent" />
            <span className="font-mono text-[10px] uppercase tracking-[.2em] text-primary">
              {t('heroEyebrow')}
            </span>
          </div>
          <h1 className="max-w-[620px] font-editorial text-[clamp(2.4rem,4.9vw,4.9rem)] leading-[.84] tracking-[-.035em] text-primary rtl:leading-[.88] rtl:tracking-normal">
            {t('heroTitle1')}
            <br />
            <em className="rtl:not-italic rtl:text-accent">{t('heroTitleEm')}</em>
            <br />
            {t('heroTitle2')}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-primary/75 md:text-[15px]">{t('heroSub')}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href="#photographers"
              className="rounded-full bg-primary px-6 py-3 text-xs font-semibold text-primary-foreground transition hover:-translate-y-0.5"
              data-testid="link-explore-photographers"
            >
              {t('findPhotographer')} <ArrowRight size={15} className="inline ltr:ml-2 rtl:mr-2 rtl:rotate-180" />
            </a>
            <Link
              href="/sign-up"
              className="rounded-full border border-primary/25 bg-white/20 px-6 py-3 text-xs font-semibold text-primary"
              data-testid="link-photographer-join"
            >
              {t('imPhotographer')}
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4 text-[11px] text-primary/70">
            <span className="flex items-center gap-2">
              <ShieldCheck size={15} /> {t('trustVetted')}
            </span>
            <span className="h-4 w-px bg-primary/25" />
            <span>{t('trustJod')}</span>
            <span className="h-4 w-px bg-primary/25" />
            <span>{t('trustDelivery')}</span>
          </div>
        </div>
        <div className="relative min-h-[210px] md:min-h-0">
          <img
            src={fallbackImages[0]}
            alt={bi('A quiet wedding portrait in warm evening light', 'صورة زفاف هادئة في إضاءة المساء الدافئة')}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/45 via-transparent to-primary/5 md:bg-gradient-to-r md:from-[#d9cbbb] md:via-transparent md:to-transparent rtl:md:bg-gradient-to-l" />
          <div className="absolute bottom-6 rounded-full border border-white/50 bg-background/80 px-4 py-2 font-mono text-[9px] uppercase tracking-[.16em] backdrop-blur ltr:left-6 rtl:right-6">
            {t('heroCaption')}
          </div>
        </div>
        <div className="absolute top-8 hidden h-20 w-20 rotate-12 items-center justify-center whitespace-pre-line rounded-full border border-primary/30 text-center font-editorial text-lg leading-4 text-primary md:flex ltr:right-8 rtl:left-8 rtl:text-sm rtl:leading-5">
          {t('heroStamp')}
        </div>
      </section>

      <section id="photographers" className="scroll-mt-28 py-16 md:py-24">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[.22em] text-accent">{t('dirEyebrow')}</p>
            <h2 className="font-editorial text-4xl md:text-5xl">{t('dirTitle')}</h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">{t('dirSub')}</p>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="self-start rounded-full border border-border px-4 py-2 text-xs font-semibold text-accent hover:bg-secondary"
              data-testid="button-clear-filters"
            >
              {t('clearFilters')}
            </button>
          )}
        </div>

        <div className="mt-8 grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm md:grid-cols-4 lg:grid-cols-8">
          <label className="flex items-center gap-2 rounded-full border border-input bg-background px-4 py-2.5 md:col-span-2 lg:col-span-2">
            <Search size={15} className="shrink-0 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              data-testid="input-photographer-search"
            />
          </label>
          <select
            aria-label={t('allStyles')}
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            className="h-10 rounded-full border border-input bg-background px-3 text-xs"
            data-testid="select-style"
          >
            <option value="">{t('allStyles')}</option>
            {STANDARD_STYLES.map((s) => (
              <option key={s} value={s}>
                {styleLabel(s)}
              </option>
            ))}
          </select>
          <select
            aria-label={t('allServices')}
            value={service}
            onChange={(e) => setService(e.target.value)}
            className="h-10 rounded-full border border-input bg-background px-3 text-xs"
            data-testid="select-service"
          >
            <option value="">{t('allServices')}</option>
            {STANDARD_SERVICES.map((s) => (
              <option key={s} value={s}>
                {serviceLabel(s)}
              </option>
            ))}
          </select>
          <select
            aria-label={t('allAreas')}
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="h-10 rounded-full border border-input bg-background px-3 text-xs"
            data-testid="select-area"
          >
            <option value="">{t('allAreas')}</option>
            {AMMAN_AREAS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label={t('availableOnDate')}
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="h-10 rounded-full border border-input bg-background px-3 text-xs"
            data-testid="input-filter-date"
          />
          <div className="flex gap-1.5">
            <input
              type="number"
              min="0"
              placeholder={t('minPricePlaceholder')}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="h-10 w-1/2 rounded-full border border-input bg-background px-3 text-xs"
              data-testid="input-min-price"
            />
            <input
              type="number"
              min="0"
              placeholder={t('maxPricePlaceholder')}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="h-10 w-1/2 rounded-full border border-input bg-background px-3 text-xs"
              data-testid="input-max-price"
            />
          </div>
          <div className="flex gap-1.5">
            <select
              aria-label={t('anyRating')}
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
              className="h-10 w-1/2 rounded-full border border-input bg-background px-2 text-xs"
              data-testid="select-min-rating"
            >
              <option value="">{t('anyRating')}</option>
              <option value="4">{t('rating4Plus')}</option>
              <option value="4.5">{t('rating45Plus')}</option>
            </select>
            <select
              aria-label="Sort photographers"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="h-10 w-1/2 rounded-full border border-input bg-background px-2 text-xs"
              data-testid="select-photographer-sort"
            >
              <option value="recommended">{t('sortRecommended')}</option>
              <option value="rating">{t('sortRating')}</option>
              <option value="price-low">{t('sortPriceLow')}</option>
              <option value="price-high">{t('sortPriceHigh')}</option>
            </select>
          </div>
        </div>

        {query.isLoading ? (
          <div className="mt-8">
            <Loading />
          </div>
        ) : query.isError ? (
          <div className="mt-8">
            <ErrorState retry={() => query.refetch()} />
          </div>
        ) : data.length === 0 ? (
          <div className="mt-8">
            <Empty title={t('noStudiosTitle')} hint={t('noStudiosHint')} />
          </div>
        ) : (
          <div className="mt-9 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {data.map((p, i) => (
              <Link
                href={`/photographers/${p.id}`}
                key={p.id}
                className="group photo-card overflow-hidden rounded-2xl border border-border bg-card"
                data-testid={`card-photographer-${p.id}`}
              >
                <div className="relative h-[255px] overflow-hidden bg-secondary">
                  <img
                    src={p.coverPhotoUrl || fallbackImages[i % fallbackImages.length]}
                    alt={`${p.studioName} portfolio`}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                  />
                  {p.verified && (
                    <span className="absolute top-3 flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-[10px] font-semibold backdrop-blur ltr:left-3 rtl:right-3">
                      <BadgeCheck size={13} className="text-primary" /> {t('verified')}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Save photographer"
                    onClick={(e) => e.preventDefault()}
                    className="absolute top-3 grid h-9 w-9 place-items-center rounded-full bg-background/90 ltr:right-3 rtl:left-3"
                    data-testid={`button-save-photographer-${p.id}`}
                  >
                    <Heart size={16} />
                  </button>
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-editorial text-[24px] leading-tight">{p.studioName}</h3>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {p.areasCovered?.slice(0, 2).join(' · ') || 'Amman'}
                      </p>
                    </div>
                    <span className="flex items-center gap-1 text-xs font-semibold">
                      <Star size={13} className="fill-accent text-accent" />
                      {p.reviewCount > 0 ? p.averageRating.toFixed(1) : t('newStudio')}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.shootingStyles.slice(0, 2).map((st) => (
                      <span key={st} className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px]">
                        {styleLabel(st)}
                      </span>
                    ))}
                    {p.responseHours != null && (
                      <span className="rounded-full bg-secondary/70 px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        ~{p.responseHours.toFixed(1)}h
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-end justify-between border-t border-border pt-4">
                    <div className="text-[11px] text-muted-foreground">
                      {p.reviewCount} {t('verifiedReviewsCount')}
                    </div>
                    <div className="text-end">
                      <span className="font-mono text-[9px] text-muted-foreground">{t('from')}</span>
                      <p className="font-semibold">
                        {p.startingPrice ? `${p.startingPrice} JOD` : t('askForQuote')}
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-8 rounded-[28px] bg-primary px-7 py-10 text-primary-foreground md:grid-cols-[.8fr_1.2fr] md:px-14 md:py-14">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[.2em] text-primary-foreground/60">
            {t('whyEyebrow')}
          </p>
          <h2 className="mt-4 font-editorial text-4xl md:text-5xl">{t('whyTitle')}</h2>
        </div>
        <div className="grid gap-6 sm:grid-cols-3">
          {[
            ['01', t('why1Title'), t('why1Desc')],
            ['02', t('why2Title'), t('why2Desc')],
            ['03', t('why3Title'), t('why3Desc')],
          ].map(([n, heading, desc]) => (
            <div key={n} className="border-t border-primary-foreground/25 pt-4">
              <span className="font-mono text-[10px] text-primary-foreground/55">{n}</span>
              <h3 className="mt-4 font-editorial text-2xl">{heading}</h3>
              <p className="mt-2 text-xs leading-5 text-primary-foreground/65">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid items-center gap-8 py-20 md:grid-cols-[1fr_1fr] md:py-24">
        <div className="grid grid-cols-2 gap-3">
          <img
            src={`${import.meta.env.BASE_URL}images/ceremony-detail.jpg`}
            alt={bi('Wedding ceremony detail', 'تفاصيل حفل الزفاف')}
            className="mt-10 h-56 w-full rounded-2xl object-cover"
          />
          <img
            src={fallbackImages[2]}
            alt={bi('Wedding couple portrait', 'صورة العروسين')}
            className="h-56 w-full rounded-2xl object-cover"
          />
        </div>
        <div className="ltr:md:pl-12 rtl:md:pr-12">
          <p className="font-mono text-[10px] uppercase tracking-[.2em] text-accent">{t('ctaEyebrow')}</p>
          <h2 className="mt-4 font-editorial text-4xl md:text-5xl">{t('ctaTitle')}</h2>
          <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">{t('ctaDesc')}</p>
          <Link
            href="/sign-up"
            className="mt-7 inline-flex items-center gap-2 rounded-full border border-border px-5 py-3 text-xs font-semibold"
            data-testid="link-join-as-photographer"
          >
            {t('joinPhotographer')} <ArrowRight size={14} className="rtl:rotate-180" />
          </Link>
        </div>
      </section>
    </div>
  );
}

export function PhotographerPage() {
  const { photographerId = '' } = useParams();
  const id = Number(photographerId);
  const { t, bi, serviceLabel, styleLabel } = useI18n();
  const account = useGetMyAccount({ query: { retry: false } });
  const profile = useGetPhotographer(id);
  const availability = useGetPhotographerAvailability(id);
  const reviews = useListPhotographerReviews(id);
  const reportReview = useActOnReview();
  const [, setLocation] = useLocation();
  const [bookingOpen, setBookingOpen] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<number | undefined>();
  const [requestType, setRequestType] = useState<'Package' | 'Custom'>('Custom');
  const [receptionIncluded, setReceptionIncluded] = useState(true);
  const [selectedServices, setSelectedServices] = useState<string[]>(['Photography']);
  const [activeAlbum, setActiveAlbum] = useState<string>('ALL');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { eventDate: '', eventTime: '', location: '', hours: '8', notes: '' },
  });
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const create = useCreateBooking();
  const qc = useQueryClient();
  const p = profile.data;
  const selectedPackageData = p?.packages?.find(
    (pkg) => pkg.id === (selectedPackage ?? p.packages?.[0]?.id),
  );
  const isHourlyPackage = requestType === 'Package' && selectedPackageData?.priceType === 'Hourly';
  const showHoursField = requestType === 'Custom' || isHourlyPackage;
  useEffect(() => {
    if (!showHoursField) form.clearErrors('hours');
  }, [showHoursField, form.clearErrors]);

  const albums = useMemo(() => {
    const photos = p?.portfolioPhotos ?? [];
    return Array.from(new Set(photos.map((photo) => photo.album)));
  }, [p]);

  const visiblePhotos = useMemo(() => {
    const photos = p?.portfolioPhotos ?? [];
    if (activeAlbum === 'ALL') return photos;
    return photos.filter((photo) => photo.album === activeAlbum);
  }, [p, activeAlbum]);

  const openModal = (pkgId?: number) => {
    if (pkgId) {
      setSelectedPackage(pkgId);
      setRequestType('Package');
    } else {
      setSelectedPackage(undefined);
      setRequestType('Custom');
    }
    setBookingOpen(true);
  };

  const toggleService = (svc: string) => {
    setSelectedServices((prev) =>
      prev.includes(svc) ? (prev.length > 1 ? prev.filter((item) => item !== svc) : prev) : [...prev, svc],
    );
  };

  const onSubmit = form.handleSubmit((values) => {
    const chosenPackageId = requestType === 'Package' ? selectedPackage ?? p?.packages?.[0]?.id ?? null : null;
    const isPackage = Boolean(chosenPackageId);
    const chosenPackage = p?.packages?.find((pkg) => pkg.id === chosenPackageId);
    const packageIsHourly = isPackage && chosenPackage?.priceType === 'Hourly';
    create.mutate(
      {
        data: {
          photographerId: id,
          packageId: chosenPackageId,
          requestType: isPackage ? 'Package' : 'Custom',
          eventDate: values.eventDate,
          eventTime: values.eventTime,
          locations: values.location
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
          receptionIncluded: isPackage ? false : receptionIncluded,
          services: isPackage ? [] : selectedServices.length > 0 ? selectedServices : ['Photography'],
          estimatedHours: isPackage ? (packageIsHourly ? Number(values.hours) : 0) : Number(values.hours),
          notes: values.notes || null,
        },
      },
      {
        onSuccess: (created) => {
          void qc.invalidateQueries({ queryKey: getListMyBookingsQueryKey() });
          setBookingOpen(false);
          setLocation(`/bookings/${created.id}`);
        },
      },
    );
  });

  if (profile.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-12">
        <Loading />
      </div>
    );
  }
  if (profile.isError || !p) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-12">
        <ErrorState
          retry={() => profile.refetch()}
          message={bi('This studio profile isn’t available at the moment.', 'ملف الاستوديو غير متاح حالياً.')}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 md:px-10">
      <Link href="/" className="mb-5 inline-flex items-center gap-2 text-xs text-muted-foreground" data-testid="link-back-discover">
        <ArrowLeft size={14} className="rtl:rotate-180" /> {t('backDiscovery')}
      </Link>

      <div className="grid gap-5 md:grid-cols-[1.35fr_.65fr]">
        <div className="relative h-[350px] overflow-hidden rounded-[24px] md:h-[490px]">
          <img
            src={p.coverPhotoUrl || fallbackImages[1]}
            className="h-full w-full object-cover"
            alt={`${p.studioName} cover`}
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-primary/80 to-transparent p-7 text-white">
            {p.verified && (
              <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-[10px]">
                <BadgeCheck size={13} /> {t('verifiedStudio')}
              </span>
            )}
            <h1 className="mt-3 font-editorial text-5xl">{p.studioName}</h1>
            <p className="mt-1 text-sm text-white/80">{p.areasCovered?.join(' · ') || 'Amman, Jordan'}</p>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-[24px] border border-border bg-card p-6 md:p-8">
          <div>
            <div className="flex items-center gap-2 text-sm">
              <Star size={15} className="fill-accent text-accent" />
              <strong>{p.reviewCount > 0 ? p.averageRating.toFixed(1) : t('newStudio')}</strong>
              <span className="text-muted-foreground">({p.reviewCount})</span>
            </div>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">{p.bio}</p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.services.map((s) => (
                <span key={s} className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-medium">
                  {serviceLabel(s)}
                </span>
              ))}
              {p.shootingStyles.map((st) => (
                <span key={st} className="rounded-full border border-border px-2.5 py-1 text-[10px]">
                  {styleLabel(st)}
                </span>
              ))}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-secondary/70 p-3">
                <p className="font-mono text-[9px] text-muted-foreground">{t('experience')}</p>
                <p className="mt-1 font-semibold">
                  {p.yearsExperience} {t('years')}
                </p>
              </div>
              <div className="rounded-xl bg-secondary/70 p-3">
                <p className="font-mono text-[9px] text-muted-foreground">{t('response')}</p>
                <p className="mt-1 font-semibold">
                  {p.responseHours != null ? `~${p.responseHours.toFixed(1)} h` : t('usuallySameDay')}
                </p>
              </div>
            </div>
            {p.contactDetails && (
              <p className="mt-4 text-xs text-muted-foreground">{p.contactDetails}</p>
            )}
          </div>

          <div className="mt-6 border-t border-border pt-5">
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{t('packagesFrom')}</p>
            <p className="mt-1 mb-3 font-mono text-2xl">
              {p.startingPrice ? `${p.startingPrice} JOD` : t('askForQuote')}
            </p>
            <Button testId="button-request-booking" onClick={() => openModal()}>
              <CalendarDays size={15} /> {t('requestYourDate')}
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_340px]">
        <div>
          <PageTitle eyebrow={t('portfolioEyebrow')} title={t('portfolioTitle')} sub={t('portfolioSub')} />

          {albums.length > 0 && (
            <div className="mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveAlbum('ALL')}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold ${activeAlbum === 'ALL' ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'}`}
                data-testid="button-album-all"
              >
                {t('allAlbums')} ({p.portfolioPhotos?.length ?? 0})
              </button>
              {albums.map((album) => (
                <button
                  type="button"
                  key={album}
                  onClick={() => setActiveAlbum(album)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold ${activeAlbum === album ? 'bg-primary text-primary-foreground' : 'border border-border bg-card'}`}
                  data-testid={`button-album-${album}`}
                >
                  {album}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {visiblePhotos.map((photo, i) => (
              <button
                type="button"
                key={photo.id}
                onClick={() => setLightboxUrl(photo.previewUrl || fallbackImages[i % fallbackImages.length])}
                className="group relative overflow-hidden rounded-xl border border-border text-start"
              >
                <img
                  src={photo.previewUrl || fallbackImages[i % fallbackImages.length]}
                  alt={`${p.studioName} — ${photo.album}`}
                  className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                  data-testid={`img-portfolio-${photo.id}`}
                />
                <span className="absolute bottom-2 rounded-full bg-background/85 px-2.5 py-0.5 text-[10px] font-medium backdrop-blur ltr:left-2 rtl:right-2">
                  {photo.album}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-14">
            <PageTitle eyebrow={t('packagesEyebrow')} title={t('packagesTitle')} sub={t('packagesSub')} />
            <div className="grid gap-4 md:grid-cols-2">
              {(p.packages || []).map((pkg) => (
                <Card key={pkg.id} className="relative flex flex-col justify-between">
                  <div>
                    <span className="font-mono text-[9px] uppercase tracking-[.18em] text-accent">
                      {pkg.priceType === 'Hourly' ? bi('Hourly', 'بالساعة') : bi('Fixed', 'سعر ثابت')}
                    </span>
                    <h3 className="mt-2 font-editorial text-3xl">{pkg.name}</h3>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">{pkg.description}</p>
                    <ul className="mt-4 grid gap-2">
                      {pkg.inclusions.map((item) => (
                        <li key={item} className="flex items-center gap-2 text-xs">
                          <Check size={13} className="shrink-0 text-primary" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-5 flex items-center justify-between border-t border-border pt-4 font-mono text-xl">
                    <span>
                      {pkg.priceJod} <span className="text-xs">JOD</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openModal(pkg.id)}
                      className="rounded-full bg-primary px-4 py-2 font-sans text-[10px] font-semibold text-primary-foreground"
                      data-testid={`button-select-package-${pkg.id}`}
                    >
                      {t('choosePackage')}
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>

        <aside className="space-y-7">
          <Card>
            <h3 className="font-editorial text-2xl">{t('availabilityTitle')}</h3>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{t('availabilityHint')}</p>
            <div className="mt-4 grid gap-2">
              {!(availability.data && availability.data.length) ? (
                <p className="rounded-xl bg-secondary/50 p-3 text-xs text-primary">
                  {t('openToRequest')}
                </p>
              ) : (
                availability.data.slice(0, 12).map((day) => (
                  <div
                    key={day.date}
                    className="flex items-center justify-between border-t border-border py-2 text-xs"
                    data-testid={`availability-${day.date}`}
                  >
                    <span>{day.date}</span>
                    <span className={day.available ? 'text-primary' : 'text-destructive'}>
                      {day.available ? t('openToRequest') : day.reason || t('unavailable')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card>
            <h3 className="font-editorial text-2xl">{t('couplesNotes')}</h3>
            <div className="mt-4 grid gap-5">
              {(reviews.data || []).map((r) => (
                <div key={r.id} className="border-t border-border pt-4" data-testid={`review-${r.id}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{r.coupleName}</span>
                    <span className="flex items-center gap-1">
                      <Star size={11} className="fill-accent text-accent" />
                      {r.rating}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{r.comment}</p>
                  {r.reply && (
                    <div className="mt-3 rounded-lg bg-secondary/60 p-3 text-xs leading-5">
                      <p className="font-semibold text-primary">{t('studioReply')}</p>
                      <p className="mt-1">{r.reply}</p>
                    </div>
                  )}
                  <div className="mt-2 flex items-center justify-between">
                    <p className="font-mono text-[9px] text-muted-foreground">
                      {r.verifiedBooking ? `${t('verifiedBooking')} · ` : ''}
                      {new Date(r.reviewDate).toLocaleDateString()}
                    </p>
                    {account.data && !r.reported && (
                      <button
                        type="button"
                        onClick={() =>
                          reportReview.mutate(
                            { reviewId: r.id, data: { action: 'report' } },
                            {
                              onSuccess: () =>
                                void qc.invalidateQueries({ queryKey: getListPhotographerReviewsQueryKey(id) }),
                            },
                          )
                        }
                        className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-destructive"
                        data-testid={`button-report-review-${r.id}`}
                      >
                        <Flag size={11} /> {t('reportReview')}
                      </button>
                    )}
                    {r.reported && (
                      <span className="text-[10px] text-accent">{t('reportedLabel')}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {!reviews.data?.length && <p className="mt-3 text-xs text-muted-foreground">{t('noReviewsHint')}</p>}
          </Card>
        </aside>
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <img src={lightboxUrl} alt="Portfolio preview" className="max-h-[88dvh] max-w-full rounded-xl object-contain" />
        </div>
      )}

      {bookingOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-primary/35 p-4 backdrop-blur-sm">
          <div className="max-h-[92dvh] w-full max-w-xl overflow-auto rounded-2xl border border-border bg-card p-6 shadow-xl md:p-8">
            <div className="flex justify-between">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
                  {t('bookingModalEyebrow')}
                </p>
                <h2 className="mt-2 font-editorial text-3xl">{t('bookingModalTitle')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setBookingOpen(false)}
                aria-label={t('close')}
                data-testid="button-close-booking"
              >
                <X />
              </button>
            </div>

            {!account.data || account.data.role !== 'Couple' ? (
              <div className="mt-6 rounded-xl bg-secondary/60 p-5 text-sm">
                <p>{t('signInToBook')}</p>
                <div className="mt-4 flex gap-2">
                  <Link href="/sign-in" className="rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground">
                    {t('signIn')}
                  </Link>
                  <Link href="/sign-up" className="rounded-full border border-border px-5 py-2.5 text-xs font-semibold">
                    {t('authSignUpTitle')}
                  </Link>
                </div>
              </div>
            ) : (
              <Form {...form}>
                <FormSubmissionError error={create.error} />
                <form onSubmit={onSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
                  {(p.packages?.length ?? 0) > 0 && (
                    <div className="sm:col-span-2">
                      <p className="mb-2 text-xs font-medium">{t('requestTypeLabel')}</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRequestType('Package');
                            if (!selectedPackage && p.packages?.[0]) setSelectedPackage(p.packages[0].id);
                          }}
                          className={`rounded-xl border p-3 text-xs font-semibold ${requestType === 'Package' ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}
                          data-testid="button-request-type-package"
                        >
                          {t('packageOption')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRequestType('Custom')}
                          className={`rounded-xl border p-3 text-xs font-semibold ${requestType === 'Custom' ? 'border-primary bg-primary/10 text-primary' : 'border-border'}`}
                          data-testid="button-request-type-custom"
                        >
                          {t('customOption')}
                        </button>
                      </div>
                    </div>
                  )}

                  {requestType === 'Package' && (p.packages?.length ?? 0) > 0 && (() => {
                    const activePkg = p.packages!.find((pkg) => pkg.id === (selectedPackage ?? p.packages![0].id)) ?? p.packages![0];
                    return (
                      <div className="space-y-3 sm:col-span-2">
                        <label className="grid gap-1.5 text-xs">
                          {t('selectPackageLabel')}
                          <select
                            value={activePkg.id}
                            onChange={(e) => setSelectedPackage(Number(e.target.value))}
                            className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                            data-testid="select-booking-package"
                          >
                            {p.packages!.map((pkg) => (
                              <option key={pkg.id} value={pkg.id}>
                                {pkg.name} — {pkg.priceJod} JOD ({pkg.priceType})
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="rounded-xl bg-secondary/55 p-3 text-xs text-muted-foreground" data-testid="card-preset-package-summary">
                          <p className="font-semibold text-foreground">{activePkg.name} · {activePkg.priceJod} JOD</p>
                          {activePkg.description && <p className="mt-1">{activePkg.description}</p>}
                          {activePkg.inclusions.length > 0 && (
                            <p className="mt-1 text-[11px]">{activePkg.inclusions.join(' · ')}</p>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  <label className={`grid gap-1.5 text-xs ${requestType === 'Package' ? 'sm:col-span-2' : ''}`}>
                    {t('eventDateLabel')}
                    <input
                      type="date"
                      {...form.register('eventDate', {
                        required: bi('Choose the event date.', 'اختر تاريخ المناسبة.'),
                        validate: (value) => value >= today || bi('Event date cannot be in the past.', 'لا يمكن أن يكون تاريخ المناسبة في الماضي.'),
                      })}
                      className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                      data-testid="input-booking-date"
                    />
                  </label>

                  <label className={`grid gap-1.5 text-xs ${requestType === 'Package' ? 'sm:col-span-2' : ''}`}>
                    {bi('Event time (Jordan local time)', 'وقت المناسبة (بالتوقيت المحلي في الأردن)')}
                    <input
                      type="time"
                      {...form.register('eventTime', {
                        required: bi('Choose the event time.', 'اختر وقت المناسبة.'),
                        validate: (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) || bi('Enter a valid event time.', 'أدخل وقتاً صحيحاً للمناسبة.'),
                      })}
                      className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                      data-testid="input-booking-time"
                    />
                  </label>

                  {showHoursField && (
                    <label className={`grid gap-1.5 text-xs ${requestType === 'Package' ? 'sm:col-span-2' : ''}`}>
                      {t('estimatedHoursLabel')}
                      <input
                        type="number"
                        min="1"
                        max="24"
                        step="1"
                        {...form.register('hours', {
                          valueAsNumber: true,
                          required: bi('Enter the number of hours.', 'أدخل عدد الساعات.'),
                          validate: (value) => {
                            const hours = Number(value);
                            return (Number.isInteger(hours) && hours >= 1 && hours <= 24) || bi('Enter a whole number from 1 to 24.', 'أدخل عدداً صحيحاً من 1 إلى 24.');
                          },
                        })}
                        className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                        data-testid="input-booking-hours"
                      />
                    </label>
                  )}

                  {requestType === 'Custom' && (
                    <>
                      <div className="sm:col-span-2">
                        <p className="mb-2 text-xs">{t('eventScopeLabel')}</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border p-3 text-xs">
                            <input
                              type="radio"
                              checked={receptionIncluded}
                              onChange={() => setReceptionIncluded(true)}
                              data-testid="radio-reception-included"
                            />
                            {t('receptionIncludedOption')}
                          </label>
                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border p-3 text-xs">
                            <input
                              type="radio"
                              checked={!receptionIncluded}
                              onChange={() => setReceptionIncluded(false)}
                              data-testid="radio-katb-only"
                            />
                            {t('katbAlKitabOnlyOption')}
                          </label>
                        </div>
                      </div>
                    </>
                  )}

                  <label className="grid gap-1.5 text-xs sm:col-span-2">
                    {t('locationsLabel')}{' '}
                    <span className="text-muted-foreground">{t('locationsHint')}</span>
                    <input
                      {...form.register('location', {
                        required: bi('Enter the event location.', 'أدخل موقع المناسبة.'),
                        validate: (value) => value.trim().length > 0 || bi('Enter the event location.', 'أدخل موقع المناسبة.'),
                      })}
                      placeholder="Jabal Amman, Four Seasons Amman"
                      className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                      data-testid="input-booking-locations"
                    />
                  </label>

                  {requestType === 'Custom' && (
                    <div className="sm:col-span-2">
                      <p className="mb-2 text-xs">{t('servicesLabel')}</p>
                      <div className="flex flex-wrap gap-2">
                        {STANDARD_SERVICES.map((svc) => (
                          <label
                            key={svc}
                            className="flex cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 py-2 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={selectedServices.includes(svc)}
                              onChange={() => toggleService(svc)}
                              data-testid={`checkbox-service-${svc.toLowerCase().replaceAll(' ', '-')}`}
                            />
                            {serviceLabel(svc)}
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  <label className="grid gap-1.5 text-xs sm:col-span-2">
                    {t('notesLabel')}
                    <textarea
                      {...form.register('notes')}
                      rows={3}
                      className="rounded-lg border border-input bg-background px-3 py-3 text-sm"
                      data-testid="input-booking-notes"
                    />
                  </label>


                  <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                    <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <Clock3 size={12} /> {t('noPaymentNote')}
                    </span>
                    <Button type="submit" testId="button-submit-booking" disabled={create.isPending}>
                      {create.isPending ? t('sending') : t('sendRequest')}{' '}
                      <ArrowRight size={14} className="rtl:rotate-180" />
                    </Button>
                  </div>
                </form>
              </Form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
