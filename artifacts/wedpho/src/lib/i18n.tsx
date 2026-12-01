import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'ar';

const translations = {
  en: {
    brandSub: 'AMMAN · JORDAN',
    navDiscover: 'Discover',
    navWorkspace: 'Workspace',
    navBookings: 'Bookings',
    navPrints: 'Prints',
    navSettings: 'Settings',
    navProfile: 'Studio profile',
    navPackages: 'Packages',
    navAvailability: 'Availability',
    navAdmin: 'Admin desk',
    navHelp: 'Guide',
    signIn: 'Sign in',
    signOut: 'Sign out',
    workspace: 'Workspace',
    footerTagline: 'Made for the photographs you’ll keep.',
    footerCopyright: 'AMMAN, JORDAN · © WEDPHO',
    joinPhotographer: 'Join as a photographer',
    privacyAndData: 'Privacy & data',
    termsOfUse: 'Terms of use',
    photographerAgreement: 'Photographer agreement',
    helpGuide: 'Help guide',

    heroEyebrow: 'A better way to find your photographer',
    heroTitle1: 'Your day,',
    heroTitleEm: 'beautifully',
    heroTitle2: 'remembered.',
    heroSub: 'Meet Amman’s verified wedding photographers. Compare real portfolios, clear JOD packages and dates — all in one thoughtful place.',
    findPhotographer: 'Find your photographer',
    imPhotographer: 'I’m a photographer',
    trustVetted: 'Vetted studios',
    trustJod: 'Prices in JOD',
    trustDelivery: 'Private delivery',
    heroCaption: 'One date. A thousand small moments.',
    heroStamp: 'made\nto last',

    dirEyebrow: 'The good ones, gathered',
    dirTitle: 'Find the eye that feels like yours.',
    dirSub: 'Every studio here is reviewed before joining. Start with a feeling, then compare the details.',
    searchPlaceholder: 'Search by studio, style, or Amman area…',
    allStyles: 'All styles',
    allServices: 'All services',
    allAreas: 'All areas',
    minPricePlaceholder: 'Min JOD',
    maxPricePlaceholder: 'Max JOD',
    availableOnDate: 'Available on date',
    anyRating: 'Any rating',
    rating4Plus: '4.0+ stars',
    rating45Plus: '4.5+ stars',
    sortRecommended: 'Recommended',
    sortRating: 'Top rated',
    sortPriceLow: 'Price: low first',
    sortPriceHigh: 'Price: high first',
    clearFilters: 'Clear filters',
    verified: 'Verified',
    verifiedStudio: 'Verified studio',
    verifiedBooking: 'VERIFIED BOOKING',
    verifiedReviewsCount: 'verified reviews',
    from: 'FROM',
    askForQuote: 'Ask for quote',
    newStudio: 'New',
    noStudiosTitle: 'No studios in this frame',
    noStudiosHint: 'Try clearing a filter or picking another date or style.',

    whyEyebrow: 'A calmer kind of planning',
    whyTitle: 'Good decisions start with clarity.',
    why1Title: 'See the real work',
    why1Desc: 'Vetted portfolios from photographers who know the rhythm of a Jordanian wedding.',
    why2Title: 'Know the number',
    why2Desc: 'Packages and starting prices are shown in JOD before you enquire.',
    why3Title: 'Keep it together',
    why3Desc: 'Booking details, private photo delivery and print orders live in one place.',

    ctaEyebrow: 'For the people behind the lens',
    ctaTitle: 'Let the work speak clearly.',
    ctaDesc: 'A considered profile, structured requests, and a private delivery space — so you can spend less time sorting logistics and more time seeing the moment.',

    backDiscovery: 'Back to discovery',
    experience: 'EXPERIENCE',
    years: 'years',
    response: 'RESPONSE',
    usuallySameDay: 'Usually same day',
    packagesFrom: 'Packages from',
    requestYourDate: 'Request your date',
    portfolioEyebrow: 'Selected frames',
    portfolioTitle: 'Portfolio',
    portfolioSub: 'A small window into the way this studio sees a wedding.',
    allAlbums: 'All albums',
    packagesEyebrow: 'Thoughtfully clear',
    packagesTitle: 'Packages',
    packagesSub: 'Published rates, in JOD. Confirm exact coverage with your photographer.',
    choosePackage: 'Choose package',
    availabilityTitle: 'Availability calendar',
    availabilityHint: 'Blocked or already booked dates are listed below. All other upcoming dates are open to request.',
    openToRequest: 'Open to request',
    unavailable: 'Unavailable',
    couplesNotes: 'Couples’ notes',
    noReviewsHint: 'Reviews appear here after completed bookings.',
    studioReply: 'Studio reply',
    reportReview: 'Report',
    reportedLabel: 'Reported',

    bookingModalEyebrow: 'A clear first step',
    bookingModalTitle: 'Request your date',
    requestTypeLabel: 'Request type',
    packageOption: 'Predefined package',
    customOption: 'Custom quote',
    selectPackageLabel: 'Choose package',
    eventDateLabel: 'Event date',
    estimatedHoursLabel: 'Estimated hours',
    eventScopeLabel: 'Ceremony scope',
    receptionIncludedOption: 'Includes reception / wedding celebration',
    katbAlKitabOnlyOption: 'Marriage contract signing only (Katb Al-Kitab)',
    locationsLabel: 'Locations',
    locationsHint: 'Separate multiple locations (e.g., groom’s home, bride’s home, venue)',
    servicesLabel: 'Services needed',
    notesLabel: 'Notes for the studio',
    noPaymentNote: 'No payment or in-app chat is needed. Deposits are settled directly with the studio.',
    sendRequest: 'Send request',
    sending: 'Sending…',
    signInToBook: 'Please sign in as a couple to send a structured booking request.',
    bookingError: 'Couldn’t send the request. Check that the date is available and all fields are valid.',

    authSignInTitle: 'Sign in',
    authSignUpTitle: 'Create your account',
    authSignInSub: 'Pick up where your planning left off.',
    authSignUpSub: 'Start a couple or photographer account.',
    fullName: 'Full name',
    joiningAs: 'I’m joining as',
    roleCouple: 'A couple',
    rolePhotographer: 'Photographer',
    coupleNames: 'Couple names (optional)',
    phone: 'Phone (optional)',
    email: 'Email',
    password: 'Password',
    forgotPassword: 'Forgot password?',
    consentText: 'I agree to Wedpho storing and processing my personal data for account, booking, and delivery services in accordance with Jordan PDPL Law No. 24 of 2023.',
    shareDataText: 'Allow necessary contact details to be shared with external service providers only when required.',
    reviewDataRights: 'Review privacy policy & data rights',
    protectedSession: 'Your account is protected with a salted password hash and private session.',

    loadingLabel: 'Gathering the details…',
    genericError: 'We couldn’t load this just now.',
    tryAgain: 'Try again',
    cancel: 'Cancel',
    confirm: 'Confirm',
    save: 'Save',
    deleteLabel: 'Delete',
    close: 'Close',
  },
  ar: {
    brandSub: 'عمّان · الأردن',
    navDiscover: 'اكتشف',
    navWorkspace: 'مساحة العمل',
    navBookings: 'الحجوزات',
    navPrints: 'الطباعة',
    navSettings: 'الإعدادات',
    navProfile: 'ملف الاستوديو',
    navPackages: 'الباقات',
    navAvailability: 'التوفر',
    navAdmin: 'الإدارة',
    navHelp: 'الدليل',
    signIn: 'تسجيل الدخول',
    signOut: 'تسجيل الخروج',
    workspace: 'مساحة العمل',
    footerTagline: 'صُمم للصور التي ستحتفظون بها للأبد.',
    footerCopyright: 'عمّان، الأردن · © WEDPHO',
    joinPhotographer: 'انضم كمصور',
    privacyAndData: 'الخصوصية والبيانات',
    termsOfUse: 'شروط الاستخدام',
    photographerAgreement: 'اتفاقية المصور',
    helpGuide: 'دليل الاستخدام',

    heroEyebrow: 'طريقة أوضح لاختيار مصور زفافك',
    heroTitle1: 'يومك،',
    heroTitleEm: 'بأجمل صورة',
    heroTitle2: 'تبقى في الذاكرة.',
    heroSub: 'تعرّف على مصوري الأعراس المعتمدين في عمّان. قارن الأعمال الحقيقية والباقات الواضحة بالدينار الأردني والتواريخ المتاحة — في مكان واحد.',
    findPhotographer: 'ابحث عن مصورك',
    imPhotographer: 'أنا مصور',
    trustVetted: 'استوديوهات معتمدة',
    trustJod: 'الأسعار بالدينار الأردني',
    trustDelivery: 'تسليم خاص وآمن',
    heroCaption: 'يوم واحد. آلاف التفاصيل الصغيرة.',
    heroStamp: 'صُنع\nليدوم',

    dirEyebrow: 'نخبة المصورين في مكان واحد',
    dirTitle: 'اختر العدسة التي تشبه ذوقكما.',
    dirSub: 'يتم التحقق من كل استوديو قبل ظهوره هنا. ابدأ بالإحساس، ثم قارن التفاصيل.',
    searchPlaceholder: 'ابحث باسم الاستوديو، الأسلوب، أو المنطقة في عمّان…',
    allStyles: 'كل الأساليب',
    allServices: 'كل الخدمات',
    allAreas: 'كل المناطق',
    minPricePlaceholder: 'أدنى سعر (د.أ)',
    maxPricePlaceholder: 'أعلى سعر (د.أ)',
    availableOnDate: 'متاح بتاريخ',
    anyRating: 'أي تقييم',
    rating4Plus: '4.0+ نجوم',
    rating45Plus: '4.5+ نجوم',
    sortRecommended: 'الموصى به',
    sortRating: 'الأعلى تقييماً',
    sortPriceLow: 'السعر: من الأقل',
    sortPriceHigh: 'السعر: من الأعلى',
    clearFilters: 'مسح الفلاتر',
    verified: 'موثّق',
    verifiedStudio: 'استوديو موثّق',
    verifiedBooking: 'حجز موثّق',
    verifiedReviewsCount: 'تقييمات موثّقة',
    from: 'تبدأ من',
    askForQuote: 'اطلب عرض سعر',
    newStudio: 'جديد',
    noStudiosTitle: 'لا توجد استوديوهات مطابقة',
    noStudiosHint: 'جرّب تغيير الفلاتر أو اختيار تاريخ أو أسلوب تصوير آخر.',

    whyEyebrow: 'تخطيط أكثر هدوءاً',
    whyTitle: 'القرارات الجيدة تبدأ بالوضوح.',
    why1Title: 'أعمال حقيقية موثوقة',
    why1Desc: 'معارض أعمال معتمدة لمصورين يفهمون تفاصيل الأعراس الأردنية.',
    why2Title: 'أسعار واضحة مسبقاً',
    why2Desc: 'الباقات والأسعار الابتدائية معروضة بالدينار الأردني قبل إرسال أي طلب.',
    why3Title: 'كل شيء في مكان واحد',
    why3Desc: 'تفاصيل الحجز وتسليم الصور الأصلي وطلبات الطباعة منظمة في لوحة واحدة.',

    ctaEyebrow: 'لأصحاب العدسة',
    ctaTitle: 'دع أعمالك تتحدث بوضوح.',
    ctaDesc: 'ملف احترافي وطلبات حجز منظمة ومساحة تسليم خاصة — لتقضي وقتاً أقل في الرسائل ووقتاً أطول في الإبداع.',

    backDiscovery: 'العودة للدليل',
    experience: 'الخبرة',
    years: 'سنوات',
    response: 'سرعة الرد',
    usuallySameDay: 'عادةً في نفس اليوم',
    packagesFrom: 'الباقات تبدأ من',
    requestYourDate: 'اطلب موعدك',
    portfolioEyebrow: 'مختارات من الأعمال',
    portfolioTitle: 'معرض الأعمال',
    portfolioSub: 'لمحة من أسلوب الاستوديو في توثيق يوم الزفاف.',
    allAlbums: 'كل الألبومات',
    packagesEyebrow: 'وضوح تام',
    packagesTitle: 'الباقات',
    packagesSub: 'الأسعار بالدينار الأردني. يتم تأكيد التفاصيل النهائية مع المصور.',
    choosePackage: 'اختر الباقة',
    availabilityTitle: 'تقويم التوفر',
    availabilityHint: 'التواريخ المحجوزة أو غير المتاحة معروضة أدناه. باقي التواريخ القادمة متاحة للطلب.',
    openToRequest: 'متاح للطلب',
    unavailable: 'غير متاح',
    couplesNotes: 'آراء الأزواج',
    noReviewsHint: 'تظهر التقييمات بعد إتمام الحجوزات.',
    studioReply: 'رد الاستوديو',
    reportReview: 'إبلاغ',
    reportedLabel: 'تم الإبلاغ',

    bookingModalEyebrow: 'خطوة أولى واضحة',
    bookingModalTitle: 'اطلب موعد الزفاف',
    requestTypeLabel: 'نوع الطلب',
    packageOption: 'باقة محددة',
    customOption: 'عرض سعر مخصص',
    selectPackageLabel: 'اختر الباقة',
    eventDateLabel: 'تاريخ الحفل',
    estimatedHoursLabel: 'عدد الساعات التقديري',
    eventScopeLabel: 'نطاق المناسبة',
    receptionIncludedOption: 'يشمل حفل الاستقبال / السهرة',
    katbAlKitabOnlyOption: 'عقد قران فقط (كتب كتاب)',
    locationsLabel: 'أماكن التصوير',
    locationsHint: 'افصل المواقع بفاصلة (مثل: بيت العريس، بيت العروس، القاعة)',
    servicesLabel: 'الخدمات المطلوبة',
    notesLabel: 'ملاحظات للاستوديو',
    noPaymentNote: 'لا يوجد دفع إلكتروني أو دردشة داخل المنصة؛ يتم الاتفاق على العربون مباشرة مع المصور.',
    sendRequest: 'إرسال الطلب',
    sending: 'جاري الإرسال…',
    signInToBook: 'يرجى تسجيل الدخول بحساب زوجين لإرسال طلب حجز منظم.',
    bookingError: 'تعذر إرسال الطلب. تأكد من أن التاريخ متاح ومن صحة جميع الحقول.',

    authSignInTitle: 'تسجيل الدخول',
    authSignUpTitle: 'إنشاء حساب جديد',
    authSignInSub: 'أكمل التخطيط ليومكما من حيث توقفت.',
    authSignUpSub: 'ابدأ حساباً كزوجين أو كمصور.',
    fullName: 'الاسم الكامل',
    joiningAs: 'أنضم بصفتي',
    roleCouple: 'زوجين',
    rolePhotographer: 'مصوراً',
    coupleNames: 'أسماء العروسين (اختياري)',
    phone: 'رقم الهاتف (اختياري)',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    forgotPassword: 'نسيت كلمة المرور؟',
    consentText: 'أوافق على حفظ ومعالجة بياناتي الشخصية لتشغيل الحساب والحجوزات وتسليم الصور وفق قانون حماية البيانات الشخصية الأردني رقم 24 لسنة 2023.',
    shareDataText: 'السماح بمشاركة البيانات اللازمة مع جهات خارجية عند الضرورة فقط.',
    reviewDataRights: 'مراجعة سياسة الخصوصية وحقوق البيانات',
    protectedSession: 'حسابك محمي بكلمة مرور مشفرة وجلسة خاصة.',

    loadingLabel: 'جاري تحميل التفاصيل…',
    genericError: 'تعذر تحميل البيانات الآن.',
    tryAgain: 'حاول مجدداً',
    cancel: 'إلغاء',
    confirm: 'تأكيد',
    save: 'حفظ',
    deleteLabel: 'حذف',
    close: 'إغلاق',
  },
} as const;

type Dict = typeof translations.en;
export type TranslationKey = keyof Dict;

interface I18nContextValue {
  lang: Lang;
  isRtl: boolean;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
  bi: (en: string, ar: string) => string;
  statusLabel: (status: string) => string;
  cancelReasonLabel: (reason: string) => string;
  serviceLabel: (service: string) => string;
  styleLabel: (style: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STATUS_AR: Record<string, string> = {
  Pending: 'قيد الانتظار',
  Quoted: 'تم إرسال عرض سعر',
  Confirmed: 'مؤكد',
  Declined: 'مرفوض',
  Cancelled: 'ملغي',
  Completed: 'مكتمل',
  Approved: 'معتمد',
  Rejected: 'مرفوض',
  Requested: 'مطلوب',
  Accepted: 'مقبول',
  'Sent to print': 'أُرسل للطباعة',
  Ready: 'جاهز للاستلام',
  Delivered: 'تم التسليم',
};

const CANCEL_REASON_AR: Record<string, string> = {
  'Schedule changed': 'تغير الجدول',
  'Event postponed': 'تأجيل الحفل',
  'Event cancelled': 'إلغاء الحفل',
  'Budget changed': 'تغير الميزانية',
  'Photographer unavailable': 'المصور غير متاح',
  'Personal reason': 'سبب شخصي',
  Other: 'سبب آخر',
  Withdrawn: 'تم سحب الطلب',
};

const SERVICE_AR: Record<string, string> = {
  Photography: 'تصوير فوتوغرافي',
  Videography: 'تصوير فيديو',
  'Cinematic filming': 'تصوير سينمائي',
};

const STYLE_AR: Record<string, string> = {
  Documentary: 'وثائقي',
  Editorial: 'تحريري (Editorial)',
  Classic: 'كلاسيكي',
  'Fine art': 'فني (Fine Art)',
};

export const PREDEFINED_CANCEL_REASONS = [
  'Schedule changed',
  'Event postponed',
  'Event cancelled',
  'Budget changed',
  'Photographer unavailable',
  'Personal reason',
  'Other',
] as const;

export const STANDARD_SERVICES = ['Photography', 'Videography', 'Cinematic filming'] as const;
export const STANDARD_STYLES = ['Documentary', 'Editorial', 'Classic', 'Fine art'] as const;
export const AMMAN_AREAS = ['Abdoun', 'Jabal Amman', 'Dabouq', 'Khalda', 'Sweifieh', 'Jabal Al-Weibdeh', 'Abdali', 'Shmeisani', 'Dead Sea'] as const;

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      return localStorage.getItem('wedpho_lang') === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('wedpho_lang', lang);
    } catch {
      // ignore storage quota errors
    }
  }, [lang]);

  const setLang = (next: Lang) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'ar' ? 'en' : 'ar'));
  const t = (key: TranslationKey) => translations[lang][key] ?? translations.en[key];
  const bi = (en: string, ar: string) => (lang === 'ar' ? ar : en);

  const value: I18nContextValue = {
    lang,
    isRtl: lang === 'ar',
    setLang,
    toggleLang,
    t,
    bi,
    statusLabel: (status) => (lang === 'ar' ? STATUS_AR[status] ?? status : status),
    cancelReasonLabel: (reason) => (lang === 'ar' ? CANCEL_REASON_AR[reason] ?? reason : reason),
    serviceLabel: (service) => (lang === 'ar' ? SERVICE_AR[service] ?? service : service),
    styleLabel: (style) => (lang === 'ar' ? STYLE_AR[style] ?? style : style),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
