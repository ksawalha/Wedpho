import { useState } from 'react';
import { Link } from 'wouter';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  HelpCircle,
  LockKeyhole,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { Button, Card, PageTitle, StatusPill } from '@/components/shared';

type GuideRole = 'couple' | 'photographer' | 'admin';

interface GuideStep {
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  bulletsEn: string[];
  bulletsAr: string[];
  href: string;
  ctaEn: string;
  ctaAr: string;
}

const ROLE_STEPS: Record<GuideRole, GuideStep[]> = {
  couple: [
    {
      titleEn: 'Discover & compare verified studios',
      titleAr: 'اكتشفا وقارنا الاستوديوهات المعتمدة',
      summaryEn: 'Filter approved Amman photographers in one place with transparent JOD pricing.',
      summaryAr: 'تصفحا مصوري عمّان المعتمدين في مكان واحد مع أسعار واضحة بالدينار الأردني.',
      bulletsEn: [
        'Filter by shooting style, service (Photography, Videography, Cinematic filming), Amman area, available date, JOD price range, and rating.',
        'Every listed studio carries a Verified badge after admin review and shows average response time.',
      ],
      bulletsAr: [
        'التصفية حسب أسلوب التصوير، الخدمة، المنطقة في عمّان، التاريخ المتاح، نطاق السعر بالدينار، والتقييم.',
        'كل استوديو معروض يحمل شارة التوثيق بعد مراجعة الإدارة ويعرض متوسط سرعة الرد.',
      ],
      href: '/',
      ctaEn: 'Browse studios',
      ctaAr: 'تصفح الاستوديوهات',
    },
    {
      titleEn: 'Send a structured booking request',
      titleAr: 'أرسلا طلب حجز منظماً',
      summaryEn: 'Skip messy DM threads by choosing a preset package or requesting a custom quote.',
      summaryAr: 'تجنبا فوضى الرسائل باختيار باقة جاهزة أو طلب عرض سعر مخصص.',
      bulletsEn: [
        'Package booking: pick a published JOD package, choose your event date and locations, and send immediately.',
        'Custom quote: specify estimated hours, whether a reception is included or Katb Al-Kitab only, and required services.',
      ],
      bulletsAr: [
        'حجز الباقة: اختر باقة منشورة بالدينار وحدد التاريخ والمواقع وأرسل الطلب فوراً.',
        'عرض سعر مخصص: حدد الساعات التقديرية، وما إذا كان يشمل الاستقبال أو كتب الكتاب فقط، والخدمات المطلوبة.',
      ],
      href: '/',
      ctaEn: 'Pick a studio to request',
      ctaAr: 'اختر استوديو للطلب',
    },
    {
      titleEn: 'Confirm quote & track your booking',
      titleAr: 'قبول العرض ومتابعة الحجز',
      summaryEn: 'Accept quotes in one click and settle deposits directly with your photographer.',
      summaryAr: 'اقبلا عرض السعر بنقرة واحدة مع تسوية العربون مباشرة مع المصور.',
      bulletsEn: [
        'Withdraw an unanswered Pending request anytime, or cancel a Quoted/Confirmed booking with a reason from the predefined list.',
        'Automatic reminders alert photographers if a request goes unanswered for 24 hours.',
      ],
      bulletsAr: [
        'يمكن سحب الطلب المعلق في أي وقت، أو إلغاء الحجز باختيار سبب من القائمة المحددة.',
        'تُرسل تذكيرات تلقائية للمصور إذا تأخر الرد عن 24 ساعة.',
      ],
      href: '/bookings',
      ctaEn: 'View your bookings',
      ctaAr: 'عرض حجوزاتكما',
    },
    {
      titleEn: 'Download private original-quality photos',
      titleAr: 'تحميل الصور الخاصة بالجودة الأصلية',
      summaryEn: 'Access your wedding gallery securely via expiring private links or one ZIP archive.',
      summaryAr: 'احصلا على معرض الزفاف بأمان عبر روابط مؤقتة أو ملف مضغوط واحد.',
      bulletsEn: [
        'Only you and your assigned photographer can open delivered photos.',
        'Download individual images or the entire gallery as a single original-quality ZIP.',
      ],
      bulletsAr: [
        'الوصول مقتصر عليكما وعلى المصور المعني فقط.',
        'إمكانية تحميل كل صورة على حدة أو تحميل المعرض كاملاً في ملف ZIP بالجودة الأصلية.',
      ],
      href: '/bookings',
      ctaEn: 'Open delivered galleries',
      ctaAr: 'فتح المعارض المسلمة',
    },
    {
      titleEn: 'Order prints & leave a verified review',
      titleAr: 'طلب الطباعة وإضافة تقييم موثق',
      summaryEn: 'Select photos, print sizes, and quantities in one organized form, then rate your experience.',
      summaryAr: 'اختارا الصور وأحجام الطباعة والكميات في نموذج واحد منظم، ثم أضيفا تقييمكما.',
      bulletsEn: [
        'Track your print order from Requested through Accepted, Sent to print, Ready, and Delivered.',
        'After the booking is marked Completed, submit one verified review (1–5 stars).',
      ],
      bulletsAr: [
        'تتبع حالة طلب الطباعة خطوة بخطوة حتى الاستلام.',
        'بعد اكتمال الحجز، يمكنكما نشر تقييم موثق واحد (1–5 نجوم).',
      ],
      href: '/print-orders',
      ctaEn: 'View print orders',
      ctaAr: 'عرض طلبات الطباعة',
    },
  ],
  photographer: [
    {
      titleEn: 'Create & verify your studio profile',
      titleAr: 'أنشئ ملف الاستوديو ووثّقه',
      summaryEn: 'Submit your bio, areas in Amman, existing work links, sample albums, JOD packages, and print sizes.',
      summaryAr: 'أضف النبذة والمناطق وروابط الأعمال والألبومات والباقات بالدينار وأحجام الطباعة.',
      bulletsEn: [
        'Group portfolio previews into albums and reorder photos cleanly.',
        'Profiles remain unlisted until approved by an admin, ensuring trust across the platform.',
      ],
      bulletsAr: [
        'رتّب صور المعرض في ألبومات وتحكم في ترتيبها.',
        'يبقى الملف مخفياً حتى تعتمده الإدارة لضمان المصداقية.',
      ],
      href: '/photographer/profile',
      ctaEn: 'Open studio profile',
      ctaAr: 'فتح ملف الاستوديو',
    },
    {
      titleEn: 'Publish clear JOD packages & availability',
      titleAr: 'انشر باقات واضحة وحدد التوفر',
      summaryEn: 'Set fixed or hourly packages in JOD and block unavailable calendar dates.',
      summaryAr: 'حدد باقات ثابتة أو بالساعة بالدينار الأردني وأغلق التواريخ غير المتاحة.',
      bulletsEn: [
        'Transparent pricing attracts serious inquiries and removes repetitive DM back-and-forth.',
        'Update unavailable dates anytime from your calendar manager.',
      ],
      bulletsAr: [
        'الأسعار الواضحة تجذب العملاء الجادين وتوفر وقت الرسائل المتكررة.',
        'حدّث التواريخ المغلقة في أي وقت من صفحة التوفر.',
      ],
      href: '/photographer/packages',
      ctaEn: 'Manage packages',
      ctaAr: 'إدارة الباقات',
    },
    {
      titleEn: 'Respond to requests & prevent double-booking',
      titleAr: 'أجب عن الطلبات وتجنب تعارض المواعيد',
      summaryEn: 'Accept package requests, send custom quotes, and search all customer records by name or date.',
      summaryAr: 'اقبل طلبات الباقات أو أرسل عروض أسعار مخصصة وابحث في سجلات العملاء بالاسم أو التاريخ.',
      bulletsEn: [
        'Wedpho checks whether you already have a Confirmed booking on the same wedding date before confirming a second one.',
        'Customer records keep couple contact details, locations, notes, and photos together.',
      ],
      bulletsAr: [
        'يتحقق النظام تلقائياً من وجود حجز مؤكد في نفس اليوم ويطلب تأكيدك قبل قبول حجز ثانٍ.',
        'يحفظ سجل العميل بيانات التواصل والمواقع والملاحظات والصور في مكان واحد.',
      ],
      href: '/bookings',
      ctaEn: 'Open customer records',
      ctaAr: 'فتح سجلات العملاء',
    },
    {
      titleEn: 'Deliver original photos in resumable batches',
      titleAr: 'سلّم الصور الأصلية بدفعات قابلة للاستكمال',
      summaryEn: 'Upload >=25 MB originals with per-file progress and retry if a connection drops.',
      summaryAr: 'ارفع الصور الأصلية الكبيرة مع شريط تقدم لكل ملف وإمكانية إعادة المحاولة دون إعادة الدفعة.',
      bulletsEn: [
        'Interrupted uploads resume from the last uploaded chunk.',
        'Click Deliver gallery & notify couple once your batch is ready, then mark the booking Completed on or after the event date.',
      ],
      bulletsAr: [
        'الرفع المتقطع يستكمل من آخر جزء تم رفعه.',
        'اضغط تسليم المعرض لإشعار العروسين فور الجاهزية، ثم حدد الحجز كمكتمل في تاريخ الحفل أو بعده.',
      ],
      href: '/bookings',
      ctaEn: 'Deliver photos',
      ctaAr: 'تسليم الصور',
    },
    {
      titleEn: 'Export print-shop ZIP packages & reply to reviews',
      titleAr: 'صدّر حزم المطبعة وردّ على التقييمات',
      summaryEn: 'Download one organized ZIP grouped by print size with an order-summary.csv for your print shop.',
      summaryAr: 'حمّل ملف ZIP منظماً حسب أحجام الطباعة مع ملخص CSV جاهز للمطبعة.',
      bulletsEn: [
        'Order contents automatically lock once status reaches Sent to print.',
        'Post one public reply to each verified couple review from your Studio profile.',
      ],
      bulletsAr: [
        'تُقفل محتويات الطلب تلقائياً عند الانتقال إلى حالة «أُرسل للطباعة».',
        'يمكنك كتابة رد عام واحد على كل تقييم موثق من ملف الاستوديو.',
      ],
      href: '/print-orders',
      ctaEn: 'Manage print orders',
      ctaAr: 'إدارة طلبات الطباعة',
    },
  ],
  admin: [
    {
      titleEn: 'Review & approve photographer applications',
      titleAr: 'مراجعة واعتماد طلبات المصورين',
      summaryEn: 'Inspect studio details, social links, and sample photos before granting the Verified badge.',
      summaryAr: 'راجع تفاصيل الاستوديو وروابط الأعمال وصور العينات قبل منح شارة التوثيق.',
      bulletsEn: [
        'Approve qualified studios to list them publicly, or reject with a clear reason sent by email.',
        'Every approval and rejection is recorded in the admin Audit Log.',
      ],
      bulletsAr: [
        'اعتمد الاستوديوهات المؤهلة لتظهر للجميع، أو ارفض الطلب مع ذكر السبب.',
        'يُسجل كل قرار في سجل التدقيق باسم المشرف والتوقيت.',
      ],
      href: '/admin',
      ctaEn: 'Open admin desk',
      ctaAr: 'فتح لوحة الإدارة',
    },
    {
      titleEn: 'Moderate reviews & enforce user safety',
      titleAr: 'الإشراف على التقييمات وحماية المنصة',
      summaryEn: 'Hide reported reviews that break rules and block/unblock violating accounts.',
      summaryAr: 'أخفِ التقييمات المخالفة المُبلغ عنها واحظر أو ارفع الحظر عن الحسابات المخالفة.',
      bulletsEn: [
        'Blocking a user immediately signs them out and hides any linked photographer profile.',
        'Monitor platform summary figures: studios, couples, requests, confirmed and completed bookings.',
      ],
      bulletsAr: [
        'حظر المستخدم يمنعه من تسجيل الدخول فوراً ويخفي ملفه كمصور.',
        'راقب إحصائيات المنصة من استوديوهات وأزواج وطلبات وحجوزات مؤكدة ومكتملة.',
      ],
      href: '/admin',
      ctaEn: 'Review moderation queue',
      ctaAr: 'مراجعة الإشراف',
    },
    {
      titleEn: 'PDPL Article 17 incident notifications',
      titleAr: 'إخطار حوادث البيانات (المادة 17)',
      summaryEn: 'List affected users and queue 24-hour security notifications in compliance with Jordan PDPL.',
      summaryAr: 'استعرض المستخدمين المتأثرين وأرسل إخطارات الأمان خلال 24 ساعة وفق القانون الأردني.',
      bulletsEn: [
        'View all active affected users and queue direct incident guidance in one audited action.',
      ],
      bulletsAr: [
        'استعرض قائمة المتأثرين وأرسل التوجيهات الأمنية بإجراء موثق في سجل التدقيق.',
      ],
      href: '/admin',
      ctaEn: 'Open compliance tools',
      ctaAr: 'فتح أدوات الامتثال',
    },
  ],
};

const BOOKING_STATES = [
  {
    status: 'Pending',
    whoEn: 'Photographer (or Couple to withdraw)',
    whoAr: 'المصور (أو الزوجان للسحب)',
    descEn: 'Request sent with event details. Reminder fires after 24h if unanswered. Photographer can accept a package, send a custom quote, or decline.',
    descAr: 'تم إرسال الطلب بتفاصيل الحفل. يُرسل تذكير بعد 24 ساعة إذا لم يُجب. يمكن للمصور قبول الباقة أو إرسال عرض مخصص أو الرفض.',
  },
  {
    status: 'Quoted',
    whoEn: 'Couple (or Photographer on 2nd booking)',
    whoAr: 'الزوجان (أو المصور للحجز الثاني)',
    descEn: 'Custom price & conditions sent in JOD. Couple accepts quote (triggering double-booking check if photographer already has that date) or cancels with a reason.',
    descAr: 'تم إرسال العرض بالدينار والشروط. يقبل الزوجان العرض (مع فحص تعارض التاريخ) أو يلغيان الطلب مع سبب محدد.',
  },
  {
    status: 'Confirmed',
    whoEn: 'Photographer delivers · Either can cancel',
    whoAr: 'المصور يسلّم الصور · الإلغاء متاح للطرفين',
    descEn: 'Date is locked in. Photographer uploads original-quality photos in resumable batches, delivers gallery, and completes booking on/after event date.',
    descAr: 'تم تأكيد الموعد. يرفع المصور الصور الأصلية ويسلم المعرض، ثم يحدد الحجز كمكتمل في يوم الحفل أو بعده.',
  },
  {
    status: 'Completed',
    whoEn: 'Couple reviews & orders prints',
    whoAr: 'الزوجان للتقييم وطلب الطباعة',
    descEn: 'Photos are delivered and event date has passed. Couple can submit one verified 1–5 star review and create organized print orders.',
    descAr: 'تم تسليم الصور وانقضى موعد الحفل. يمكن للزوجين كتابة تقييم موثق واحد وطلب الطباعة.',
  },
  {
    status: 'Declined',
    whoEn: 'Final state',
    whoAr: 'حالة نهائية',
    descEn: 'Photographer declined the initial Pending request. Couples are notified immediately and can choose another verified studio.',
    descAr: 'رفض المصور الطلب المبدئي. يتم إشعار الزوجين فوراً لاختيار استوديو آخر.',
  },
  {
    status: 'Cancelled',
    whoEn: 'Final state',
    whoAr: 'حالة نهائية',
    descEn: 'Withdrawn by couple while Pending, or cancelled from Quoted/Confirmed with a predefined reason and explicit confirmation.',
    descAr: 'تم سحب الطلب أو إلغاؤه من حالة عرض السعر أو التأكيد مع تسجيل السبب المحدد.',
  },
];

const FAQS = [
  {
    qEn: 'Does Wedpho charge online payments or deposits?',
    qAr: 'هل يتم دفع العربون أو المبالغ عبر منصة ويدفو؟',
    aEn: 'No. In V1.0, Wedpho does not process payments. Couples and photographers settle deposits and final balances directly (bank transfer or cash) outside the platform.',
    aAr: 'لا. لا تعالج المنصة المدفوعات الإلكترونية في الإصدار الأول؛ يتم تسوية العربون والرصيد مباشرة بين العروسين والمصور خارج المنصة.',
  },
  {
    qEn: 'What is the difference between a Package booking and a Custom quote?',
    qAr: 'ما الفرق بين حجز باقة جاهزة وطلب عرض سعر مخصص؟',
    aEn: 'A Package booking uses a studio’s preset JOD offer (inclusions and hours are already defined, so you only provide date and locations). A Custom quote lets you specify estimated hours, reception vs. Katb Al-Kitab only, and exact services so the studio can price your day.',
    aAr: 'حجز الباقة يعتمد على عرض جاهز بسعر ومواصفات محددة مسبقاً، لذا تدخل التاريخ والمواقع فقط. أما العرض المخصص فيتيح لك تحديد الساعات التقديرية ونطاق الحفل والخدمات ليقوم المصور بتسعير يومك.',
  },
  {
    qEn: 'Who can view our delivered wedding photographs?',
    qAr: 'من يستطيع مشاهدة صور زفافنا المسلمة؟',
    aEn: 'Only the couple who created the booking and the assigned photographer. Files are kept in private storage with expiring token-based links—not even platform admins can open delivered wedding galleries.',
    aAr: 'الزوجان صاحبا الحجز والمصور المعني فقط. تُحفظ الصور في تخزين خاص بروابط مؤقتة، ولا يمكن حتى لمشرفي المنصة فتح صور الزفاف المسلمة.',
  },
  {
    qEn: 'Why do print orders lock at "Sent to print"?',
    qAr: 'لماذا يُقفل طلب الطباعة عند حالة «أُرسل للطباعة»؟',
    aEn: 'Print shops reported delays when sizes or photos changed mid-print. Locking contents at Sent to print guarantees the print shop receives one complete, original-quality package; any later additions simply start a new print order.',
    aAr: 'لمنع تضارب الأحجام والكميات أثناء الطباعة في المطبعة؛ وبمجرد إرساله للطباعة يُقفل الطلب ويمكن إنشاء طلب جديد لأي إضافات.',
  },
];

export function HelpPage() {
  const { bi, lang } = useI18n();
  const [role, setRole] = useState<GuideRole>('couple');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [selectedState, setSelectedState] = useState(BOOKING_STATES[0].status);
  const [faqQuery, setFaqQuery] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const steps = ROLE_STEPS[role];
  const currentStep = steps[Math.min(activeStepIdx, steps.length - 1)];
  const activeStateInfo = BOOKING_STATES.find((s) => s.status === selectedState) ?? BOOKING_STATES[0];

  const filteredFaqs = FAQS.filter((item) => {
    if (!faqQuery.trim()) return true;
    const q = faqQuery.toLowerCase();
    return (
      item.qEn.toLowerCase().includes(q) ||
      item.aEn.toLowerCase().includes(q) ||
      item.qAr.includes(faqQuery) ||
      item.aAr.includes(faqQuery)
    );
  });

  const switchRole = (next: GuideRole) => {
    setRole(next);
    setActiveStepIdx(0);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Interactive platform guide', 'الدليل التفاعلي للمنصة')}
        title={bi('How Wedpho works', 'كيف تعمل منصة ويدفو')}
        sub={bi(
          'Choose your role to step through the workflow, inspect booking states, and explore common questions.',
          'اختر دورك لاستعراض خطوات العمل وتفاصيل حالات الحجز والإجابات الشائعة.',
        )}
      />

      {/* Role Switcher */}
      <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label={bi('Select guide role', 'اختر الدور')}>
        {[
          { id: 'couple' as const, icon: Heart, en: 'For Couples', ar: 'للأزواج' },
          { id: 'photographer' as const, icon: Camera, en: 'For Photographers', ar: 'للمصورين' },
          { id: 'admin' as const, icon: ShieldCheck, en: 'For Admins', ar: 'للإدارة' },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = role === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchRole(tab.id)}
              data-testid={`tab-guide-${tab.id}`}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-3 text-xs font-semibold transition ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'border border-border bg-card text-muted-foreground hover:bg-secondary'
              }`}
            >
              <Icon size={15} />
              {bi(tab.en, tab.ar)}
            </button>
          );
        })}
      </div>

      {/* Interactive Stepper */}
      <div className="grid gap-6 lg:grid-cols-[.95fr_1.05fr]">
        <div className="grid gap-2.5">
          {steps.map((step, idx) => {
            const active = idx === activeStepIdx;
            return (
              <button
                key={step.titleEn}
                type="button"
                onClick={() => setActiveStepIdx(idx)}
                data-testid={`button-guide-step-${idx + 1}`}
                className={`flex items-start gap-4 rounded-2xl border p-4 text-start transition ${
                  active
                    ? 'border-primary bg-primary/8 shadow-sm'
                    : 'border-border bg-card hover:bg-secondary/45'
                }`}
              >
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-mono text-xs font-semibold ${
                    active ? 'bg-primary text-primary-foreground' : 'bg-secondary text-primary'
                  }`}
                >
                  0{idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{bi(step.titleEn, step.titleAr)}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{bi(step.summaryEn, step.summaryAr)}</p>
                </div>
              </button>
            );
          })}
        </div>

        <Card className="flex flex-col justify-between bg-card">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-accent/10 px-3 py-1 font-mono text-[10px] font-semibold text-accent">
                {bi(`STEP 0${activeStepIdx + 1} OF 0${steps.length}`, `الخطوة 0${activeStepIdx + 1} من 0${steps.length}`)}
              </span>
              <Sparkles size={16} className="text-accent" />
            </div>

            <h2 className="mt-4 font-editorial text-3xl md:text-4xl">
              {bi(currentStep.titleEn, currentStep.titleAr)}
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {bi(currentStep.summaryEn, currentStep.summaryAr)}
            </p>

            <ul className="mt-5 grid gap-3 border-t border-border pt-5">
              {(lang === 'ar' ? currentStep.bulletsAr : currentStep.bulletsEn).map((bullet, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs leading-6 text-foreground/90">
                  <Check size={14} className="mt-1 shrink-0 text-primary" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <div className="flex gap-2">
              <Button
                variant="outline"
                testId="button-guide-prev"
                disabled={activeStepIdx === 0}
                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft size={13} className="rtl:rotate-180" /> {bi('Previous', 'السابق')}
              </Button>
              <Button
                variant="outline"
                testId="button-guide-next"
                disabled={activeStepIdx >= steps.length - 1}
                onClick={() => setActiveStepIdx((i) => Math.min(steps.length - 1, i + 1))}
              >
                {bi('Next', 'التالي')} <ArrowRight size={13} className="rtl:rotate-180" />
              </Button>
            </div>
            <Link
              href={currentStep.href}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
              data-testid="link-guide-cta"
            >
              {bi(currentStep.ctaEn, currentStep.ctaAr)}
              <ArrowRight size={14} className="rtl:rotate-180" />
            </Link>
          </div>
        </Card>
      </div>

      {/* Interactive Booking Lifecycle Explorer */}
      <Card className="mt-10">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
              {bi('Interactive lifecycle', 'دورة حياة الحجز')}
            </p>
            <h2 className="mt-2 font-editorial text-3xl">
              {bi('Explore booking statuses', 'تعرّف على حالات الحجز')}
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {bi('Click any status to see who acts next', 'انقر على أي حالة لمعرفة الخطوة التالية')}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {BOOKING_STATES.map((item) => {
            const active = item.status === selectedState;
            return (
              <button
                key={item.status}
                type="button"
                onClick={() => setSelectedState(item.status)}
                data-testid={`button-state-${item.status.toLowerCase()}`}
                className={`rounded-full border px-3.5 py-2 transition ${
                  active ? 'border-primary bg-primary/10 ring-1 ring-primary/30' : 'border-border bg-background hover:bg-secondary/50'
                }`}
              >
                <StatusPill status={item.status} />
              </button>
            );
          })}
        </div>

        <div className="mt-5 rounded-2xl bg-secondary/55 p-5" data-testid="card-state-detail">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusPill status={activeStateInfo.status} />
            <span className="font-mono text-[11px] text-muted-foreground">
              {bi('Next action:', 'الخطوة التالية:')} {bi(activeStateInfo.whoEn, activeStateInfo.whoAr)}
            </span>
          </div>
          <p className="mt-3 text-sm leading-6 text-foreground">
            {bi(activeStateInfo.descEn, activeStateInfo.descAr)}
          </p>
        </div>
      </Card>

      {/* Feature Highlights Strip */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: BadgeCheck, en: 'Admin-verified studios only', ar: 'استوديوهات معتمدة من الإدارة فقط' },
          { icon: LockKeyhole, en: 'Private expiring photo links', ar: 'روابط صور خاصة ومؤقتة' },
          { icon: Printer, en: 'Print-shop ZIP packages', ar: 'حزم طباعة منظمة للمطبعة' },
          { icon: Star, en: 'Verified-booking reviews', ar: 'تقييمات من حجوزات حقيقية فقط' },
        ].map((feat) => {
          const Icon = feat.icon;
          return (
            <Card key={feat.en} className="flex items-center gap-3 p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                <Icon size={17} />
              </span>
              <span className="text-xs font-semibold">{bi(feat.en, feat.ar)}</span>
            </Card>
          );
        })}
      </div>

      {/* Searchable FAQ Accordion */}
      <Card className="mt-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
              {bi('Questions & clarity', 'أسئلة شائعة')}
            </p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Frequently asked', 'الأسئلة المتكررة')}</h2>
          </div>
          <label className="flex items-center gap-2 rounded-full border border-input bg-background px-4 py-2.5 md:w-72">
            <Search size={14} className="text-muted-foreground" />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder={bi('Search questions…', 'ابحث في الأسئلة…')}
              className="w-full bg-transparent text-xs outline-none"
              data-testid="input-guide-faq-search"
            />
          </label>
        </div>

        <div className="mt-5 grid gap-2.5">
          {filteredFaqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.qEn} className="rounded-xl border border-border bg-background/60">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start text-xs font-semibold"
                  data-testid={`button-faq-${idx}`}
                >
                  <span className="flex items-center gap-2">
                    <HelpCircle size={14} className="shrink-0 text-accent" />
                    {bi(item.qEn, item.qAr)}
                  </span>
                  {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>
                {isOpen && (
                  <div className="border-t border-border/70 px-4 py-3 text-xs leading-6 text-muted-foreground">
                    {bi(item.aEn, item.aAr)}
                  </div>
                )}
              </div>
            );
          })}
          {filteredFaqs.length === 0 && (
            <p className="py-4 text-center text-xs text-muted-foreground">
              {bi('No matching questions found.', 'لا توجد أسئلة مطابقة.')}
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
