import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { Form } from '@/components/ui/form';
import { ArrowRight, Check } from 'lucide-react';
import {
  useRegisterAccount,
  useLoginAccount,
  useVerifyAccountEmail,
  useResendVerificationEmail,
  useRequestPasswordReset,
  useResetAccountPassword,
  getGetMyAccountQueryKey,
} from '@workspace/api-client-react';
import { useI18n } from '@/lib/i18n';
import { Button, Card, ErrorState, PageTitle } from '@/components/shared';

export function AuthPage({ mode }: { mode: 'signin' | 'signup' }) {
  const isSignUp = mode === 'signup';
  const { t, bi } = useI18n();
  const qc = useQueryClient();
  const emailPattern =
    /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;
  const form = useForm({
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      role: 'Couple',
      phone: '',
      coupleNames: '',
      consent: true,
      share: false,
    },
  });
  const register = useRegisterAccount();
  const login = useLoginAccount();
  const [, setLocation] = useLocation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submit = form.handleSubmit((v) => {
    setErrorMsg(null);
    if (isSignUp) {
      register.mutate(
        {
          data: {
            fullName: v.fullName,
            email: v.email.trim(),
            password: v.password,
            role: v.role as 'Couple' | 'Photographer',
            phone: v.phone || null,
            coupleNames: v.coupleNames || null,
            consentGiven: true,
            shareWithThirdParties: v.share,
          },
        },
        {
          onSuccess: () => setLocation(`/verify-email?email=${encodeURIComponent(v.email.trim())}`),
          onError: (err: unknown) => {
            const msg = (err as { data?: { error?: string } })?.data?.error;
            const code = (err as { data?: { code?: string } })?.data?.code;
            setErrorMsg(
              code === 'invalid_email'
                ? bi('Enter a valid email address, such as name@example.com.', 'أدخل بريداً إلكترونياً صحيحاً، مثل name@example.com.')
                : msg ?? bi('Could not create account. Check your details.', 'تعذر إنشاء الحساب. تحقق من البيانات.'),
            );
          },
        },
      );
    } else {
      login.mutate(
        { data: { email: v.email.trim(), password: v.password } },
        {
          onSuccess: (acc) => {
            void qc.invalidateQueries({ queryKey: getGetMyAccountQueryKey() });
            setLocation(acc.role === 'Admin' ? '/admin' : '/dashboard');
          },
          onError: (err: unknown) => {
            const code = (err as { data?: { code?: string; error?: string } })?.data?.code;
            if (code === 'invalid_email') {
              setErrorMsg(bi('Enter a valid email address, such as name@example.com.', 'أدخل بريداً إلكترونياً صحيحاً، مثل name@example.com.'));
            } else if (code === 'account_locked') {
              setErrorMsg(bi('Too many failed attempts. Account temporarily locked for 15 minutes.', 'محاولات دخول فاشلة متكررة. تم قفل الحساب مؤقتاً لمدة 15 دقيقة.'));
            } else if (code === 'email_not_verified') {
              setErrorMsg(bi('Verify your email before signing in.', 'يرجى تأكيد بريدك الإلكتروني قبل تسجيل الدخول.'));
            } else if (code === 'account_blocked') {
              setErrorMsg(bi('This account is blocked by platform administration.', 'هذا الحساب محظور من قبل إدارة المنصة.'));
            } else {
              setErrorMsg(bi('Email or password is incorrect.', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'));
            }
          },
        },
      );
    }
  });

  return (
    <div className="mx-auto grid min-h-[78dvh] max-w-6xl items-center gap-10 px-5 py-10 md:grid-cols-[.9fr_1.1fr] md:px-10">
      <div className="relative hidden min-h-[600px] overflow-hidden rounded-[24px] md:block">
        <img
          src={`${import.meta.env.BASE_URL}images/auth-wedding.jpg`}
          alt={bi('Newlywed couple portrait in Amman', 'صورة عروسين في عمّان')}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-primary/80 via-primary/10 to-transparent" />
        <div className="absolute bottom-9 left-9 right-9 text-white">
          <p className="font-mono text-[9px] uppercase tracking-[.2em] text-white/70">
            {bi('The story starts here', 'هنا تبدأ الحكاية')}
          </p>
          <p className="mt-3 max-w-md font-editorial text-5xl leading-tight">
            {bi('Find someone who sees what matters.', 'اختر من يلتقط اللحظات التي تهمكما.')}
          </p>
        </div>
      </div>

      <div className="mx-auto w-full max-w-lg py-6">
        <p className="font-mono text-[10px] uppercase tracking-[.2em] text-accent">
          {isSignUp ? bi('A thoughtful beginning', 'بداية منظمة') : bi('Welcome back', 'أهلاً بعودتك')}
        </p>
        <h1 className="mt-3 font-editorial text-5xl">
          {isSignUp ? t('authSignUpTitle') : t('authSignInTitle')}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {isSignUp ? t('authSignUpSub') : t('authSignInSub')}
        </p>

        <div className="mt-6 flex gap-3 text-xs">
          <Link
            href="/sign-in"
            className={`rounded-full px-4 py-2 ${!isSignUp ? 'bg-secondary text-primary' : 'text-muted-foreground'}`}
            data-testid="link-auth-signin"
          >
            {t('authSignInTitle')}
          </Link>
          <Link
            href="/sign-up"
            className={`rounded-full px-4 py-2 ${isSignUp ? 'bg-secondary text-primary' : 'text-muted-foreground'}`}
            data-testid="link-auth-signup"
          >
            {t('authSignUpTitle')}
          </Link>
        </div>

        <Form {...form}>
          <form noValidate onSubmit={submit} className="mt-6 grid gap-4">
            {isSignUp && (
              <>
                <label className="grid gap-1.5 text-xs">
                  {t('fullName')}
                  <input
                    {...form.register('fullName', { required: true, minLength: 2 })}
                    className="rounded-lg border border-input bg-card px-3 py-3 text-sm"
                    data-testid="input-full-name"
                  />
                </label>
                <fieldset className="grid grid-cols-2 gap-2">
                  <legend className="mb-2 text-xs">{t('joiningAs')}</legend>
                  {[
                    ['Couple', t('roleCouple')],
                    ['Photographer', t('rolePhotographer')],
                  ].map(([v, label]) => (
                    <label key={v} className="flex cursor-pointer items-center gap-2 rounded-xl border border-border p-3 text-xs">
                      <input type="radio" value={v} {...form.register('role')} data-testid={`radio-role-${v.toLowerCase()}`} />
                      {label}
                    </label>
                  ))}
                </fieldset>
                {form.watch('role') === 'Couple' && (
                  <label className="grid gap-1.5 text-xs">
                    {t('coupleNames')}
                    <input
                      {...form.register('coupleNames')}
                      className="rounded-lg border border-input bg-card px-3 py-3 text-sm"
                      data-testid="input-couple-names"
                    />
                  </label>
                )}
                <label className="grid gap-1.5 text-xs">
                  {t('phone')}
                  <input
                    {...form.register('phone')}
                    className="rounded-lg border border-input bg-card px-3 py-3 text-sm"
                    data-testid="input-phone"
                  />
                </label>
              </>
            )}

            <label className="grid gap-1.5 text-xs">
              {t('email')}
              <input
                type="email"
                autoComplete="email"
                aria-invalid={!!form.formState.errors.email}
                aria-describedby={form.formState.errors.email ? 'auth-email-error' : undefined}
                {...form.register('email', {
                  required: bi('Enter your email address.', 'أدخل بريدك الإلكتروني.'),
                  validate: (value) =>
                    (emailPattern.test(value.trim()) &&
                      !value.trim().split('@')[0].startsWith('.') &&
                      !value.trim().split('@')[0].endsWith('.') &&
                      !value.trim().split('@')[0].includes('..') &&
                      value.trim().length <= 254) ||
                    bi('Enter a valid email address, such as name@example.com.', 'أدخل بريداً إلكترونياً صحيحاً، مثل name@example.com.'),
                })}
                className={`rounded-lg border bg-card px-3 py-3 text-sm ${form.formState.errors.email ? 'border-destructive focus-visible:outline-destructive' : 'border-input'}`}
                data-testid="input-email"
              />
              {form.formState.errors.email && (
                <span id="auth-email-error" className="text-xs text-destructive" role="alert" data-testid="error-email">
                  {form.formState.errors.email.message}
                </span>
              )}
            </label>

            <label className="grid gap-1.5 text-xs">
              {t('password')}
              <input
                type="password"
                minLength={8}
                {...form.register('password', { required: true, minLength: 8 })}
                className="rounded-lg border border-input bg-card px-3 py-3 text-sm"
                data-testid="input-password"
              />
              {!isSignUp && (
                <Link href="/forgot-password" className="justify-self-end text-[11px] text-accent" data-testid="link-forgot-password">
                  {t('forgotPassword')}
                </Link>
              )}
            </label>

            {isSignUp && (
              <div className="grid gap-3 rounded-xl bg-secondary/55 p-4 text-xs leading-5">
                <label className="flex items-start gap-2">
                  <input type="checkbox" required {...form.register('consent', { required: true })} data-testid="checkbox-consent" />
                  <span>{t('consentText')}</span>
                </label>
                <label className="flex items-start gap-2">
                  <input type="checkbox" {...form.register('share')} data-testid="checkbox-share-data" />
                  <span>{t('shareDataText')}</span>
                </label>
                <Link href="/privacy" className="text-accent underline" data-testid="link-consent-details">
                  {t('reviewDataRights')}
                </Link>
              </div>
            )}

            {errorMsg && (
              <p className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive" role="alert" data-testid="status-auth-error">
                {errorMsg}
              </p>
            )}

            <Button type="submit" testId="button-auth-submit" disabled={register.isPending || login.isPending}>
              {register.isPending || login.isPending
                ? bi('One moment…', 'لحظة…')
                : isSignUp
                  ? t('authSignUpTitle')
                  : t('authSignInTitle')}{' '}
              <ArrowRight size={14} className="rtl:rotate-180" />
            </Button>
          </form>
        </Form>
      </div>
    </div>
  );
}

export function VerifyPage() {
  const { bi } = useI18n();
  const verificationParams = new URLSearchParams(window.location.search);
  const form = useForm({
    defaultValues: {
      userId: verificationParams.get('userId') || '',
      token: verificationParams.get('token') || '',
      email: verificationParams.get('email') || '',
    },
  });
  const verify = useVerifyAccountEmail();
  const resend = useResendVerificationEmail();
  const [outboxHint, setOutboxHint] = useState<string | null>(null);

  const loadFromPrototypeOutbox = async () => {
    setOutboxHint(null);
    try {
      const res = await fetch('/api/auth/dev-outbox');
      if (!res.ok) {
        setOutboxHint(bi('Prototype outbox is only available in Development mode.', 'صندوق الرسائل التجريبي متاح في وضع التطوير فقط.'));
        return;
      }
      const items = (await res.json()) as Array<{ recipient: string; subject: string; htmlBody: string }>;
      const targetEmail = form.getValues('email')?.trim().toLowerCase();
      const match = items.find(
        (m) =>
          m.subject.toLowerCase().includes('verify') &&
          (!targetEmail || m.recipient.toLowerCase() === targetEmail),
      );
      if (!match) {
        setOutboxHint(bi('No verification email found in prototype outbox yet.', 'لا توجد رسالة تحقق في الصندوق التجريبي بعد.'));
        return;
      }
      const decoded = match.htmlBody.replaceAll('&amp;', '&');
      const urlMatch = decoded.match(/userId=([^&"']+)&token=([^"'\s<>]+)/);
      if (urlMatch) {
        form.setValue('userId', decodeURIComponent(urlMatch[1]));
        form.setValue('token', decodeURIComponent(urlMatch[2]));
        setOutboxHint(bi(`Loaded verification token for ${match.recipient}.`, `تم تعبئة رمز التحقق لحساب ${match.recipient}.`));
      }
    } catch {
      setOutboxHint(bi('Could not read prototype outbox.', 'تعذر قراءة الصندوق التجريبي.'));
    }
  };

  return (
    <div className="mx-auto max-w-xl px-5 py-16">
      <Card>
        <span className="grid h-12 w-12 place-items-center rounded-full bg-secondary text-primary">
          <Check />
        </span>
        <PageTitle
          eyebrow={bi('One small check', 'تحقق سريع')}
          title={bi('Verify your email', 'تأكيد البريد الإلكتروني')}
          sub={bi('Enter the user ID and token from your verification email, or request a new link.', 'أدخل رقم المستخدم ورمز التحقق من بريدك الإلكتروني أو اطلب رابطاً جديداً.')}
        />
        <div className="mb-4 rounded-xl border border-dashed border-border bg-secondary/40 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">
              {bi('Running locally without SMTP?', 'تشغّل النسخة التجريبية بدون خادم بريد؟')}
            </span>
            <button
              type="button"
              onClick={() => void loadFromPrototypeOutbox()}
              className="font-semibold text-accent underline"
              data-testid="button-load-dev-verification"
            >
              {bi('Auto-fill from prototype outbox', 'تعبئة تلقائية من الصندوق التجريبي')}
            </button>
          </div>
          {outboxHint && <p className="mt-2 text-primary">{outboxHint}</p>}
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => verify.mutate({ data: { userId: v.userId, token: v.token } }))} className="grid gap-4">
            <label className="grid gap-1 text-xs">
              {bi('User ID', 'رقم المستخدم')}
              <input {...form.register('userId', { required: true })} className="rounded-lg border border-input bg-background p-3 text-sm" data-testid="input-verification-user-id" />
            </label>
            <label className="grid gap-1 text-xs">
              {bi('Verification token', 'رمز التحقق')}
              <input {...form.register('token', { required: true })} className="rounded-lg border border-input bg-background p-3 text-sm" data-testid="input-verification-token" />
            </label>
            <Button type="submit" testId="button-verify-email" disabled={verify.isPending}>
              {verify.isPending ? bi('Checking…', 'جاري التحقق…') : bi('Verify email', 'تأكيد البريد')}
            </Button>
          </form>
        </Form>

        {(verify.data || resend.data) && (
          <p className="mt-4 rounded-lg bg-primary/10 p-3 text-sm text-primary" data-testid="status-verification-success">
            {verify.data?.message || resend.data?.message}{' '}
            {verify.data && <Link href="/sign-in" className="underline">{bi('Sign in', 'تسجيل الدخول')}</Link>}
          </p>
        )}
        {(verify.isError || resend.isError) && (
          <div className="mt-4">
            <ErrorState message={bi('That link could not be verified. Request a fresh email.', 'تعذر التحقق من الرابط. اطلب رابطاً جديداً.')} />
          </div>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => resend.mutate({ data: { email: v.email } }))} className="mt-6 flex gap-2">
            <input type="email" placeholder={bi('Email address', 'البريد الإلكتروني')} {...form.register('email')} className="min-w-0 flex-1 rounded-full border border-input bg-background px-4 text-sm" data-testid="input-resend-email" />
            <Button type="submit" variant="outline" testId="button-resend-verification" disabled={resend.isPending}>
              {bi('Resend link', 'إعادة الإرسال')}
            </Button>
          </form>
        </Form>
      </Card>
    </div>
  );
}

export function ForgotPage() {
  const { bi } = useI18n();
  const form = useForm({ defaultValues: { email: '' } });
  const reset = useRequestPasswordReset();
  return (
    <div className="mx-auto max-w-lg px-5 py-20">
      <Card>
        <PageTitle
          eyebrow={bi('Account recovery', 'استعادة الحساب')}
          title={bi('A fresh start', 'إعادة تعيين كلمة المرور')}
          sub={bi('We’ll send a password reset link to your email.', 'سنرسل رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.')}
        />
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => reset.mutate({ data: { email: v.email } }))} className="grid gap-4">
            <label className="grid gap-2 text-xs">
              {bi('Email', 'البريد الإلكتروني')}
              <input type="email" {...form.register('email', { required: true })} className="rounded-lg border border-input bg-background px-3 py-3 text-sm" data-testid="input-reset-email" />
            </label>
            <Button type="submit" testId="button-request-reset" disabled={reset.isPending}>
              {reset.isPending ? bi('Sending…', 'جاري الإرسال…') : bi('Send reset link', 'إرسال الرابط')}
            </Button>
          </form>
        </Form>
        {reset.data && <p className="mt-4 rounded-xl bg-primary/10 p-4 text-sm text-primary" data-testid="status-reset-request-success">{reset.data.message}</p>}
        {reset.isError && <ErrorState message={bi('Could not send reset email.', 'تعذر إرسال رابط الاستعادة.')} />}
        <Link href="/sign-in" className="mt-5 inline-block text-xs text-accent" data-testid="link-back-signin">
          {bi('Back to sign in', 'العودة لتسجيل الدخول')}
        </Link>
      </Card>
    </div>
  );
}

export function ResetPage() {
  const { bi } = useI18n();
  const params = new URLSearchParams(window.location.search);
  const form = useForm({
    defaultValues: { email: params.get('email') || '', token: params.get('token') || '', newPassword: '' },
  });
  const reset = useResetAccountPassword();
  return (
    <div className="mx-auto max-w-lg px-5 py-20">
      <Card>
        <PageTitle
          eyebrow={bi('Account recovery', 'استعادة الحساب')}
          title={bi('Choose a new password', 'كلمة مرور جديدة')}
          sub={bi('Passwords must be at least 8 characters.', 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.')}
        />
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => reset.mutate({ data: v }))} className="grid gap-4">
            <label className="grid gap-2 text-xs">
              {bi('Email', 'البريد الإلكتروني')}
              <input type="email" {...form.register('email', { required: true })} className="rounded-lg border border-input bg-background px-3 py-3 text-sm" data-testid="input-reset-new-email" />
            </label>
            <label className="grid gap-2 text-xs">
              {bi('Reset token', 'رمز الاستعادة')}
              <input {...form.register('token', { required: true })} className="rounded-lg border border-input bg-background px-3 py-3 text-sm" data-testid="input-reset-token" />
            </label>
            <label className="grid gap-2 text-xs">
              {bi('New password', 'كلمة المرور الجديدة')}
              <input type="password" minLength={8} {...form.register('newPassword', { required: true, minLength: 8 })} className="rounded-lg border border-input bg-background px-3 py-3 text-sm" data-testid="input-new-password" />
            </label>
            <Button type="submit" testId="button-reset-password" disabled={reset.isPending}>
              {reset.isPending ? bi('Updating…', 'جاري التحديث…') : bi('Save new password', 'حفظ كلمة المرور')}
            </Button>
          </form>
        </Form>
        {reset.data && (
          <p className="mt-4 rounded-xl bg-primary/10 p-4 text-sm text-primary" data-testid="status-password-reset-success">
            {reset.data.message} <Link href="/sign-in" className="underline">{bi('Sign in', 'تسجيل الدخول')}</Link>
          </p>
        )}
        {reset.isError && <ErrorState message={bi('This reset token may have expired.', 'انتهت صلاحية رمز الاستعادة.')} />}
      </Card>
    </div>
  );
}

export function PrivacyPage() {
  const { bi } = useI18n();
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Jordan PDPL No. 24 of 2023', 'قانون حماية البيانات الشخصية رقم 24 لسنة 2023')}
        title={bi('Privacy Policy & Data Protection', 'سياسة الخصوصية وحماية البيانات')}
        sub={bi('How Wedpho collects, stores, and protects personal data and private wedding photographs.', 'كيف تجمع منصة ويدفو وتحفظ وتحمي البيانات الشخصية وصور الزفاف الخاصة.')}
      />
      <div className="grid gap-4 text-sm leading-7 text-muted-foreground">
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('1. Consent & Purpose', '1. الموافقة المسبقة والغرض')}</h2>
          <p className="mt-2">{bi('Personal information (name, email, phone, and event booking details) is collected only after explicit user consent and used strictly to operate wedding bookings, photo delivery, and print orders.', 'تُجمع البيانات الشخصية فقط بعد موافقة المستخدم الصريحة وتُستخدم حصرياً لإدارة حجوزات الزفاف وتسليم الصور وطلبات الطباعة.')}</p>
        </Card>
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('2. Security & Private Photo Storage', '2. الأمان وتخزين الصور الخاص')}</h2>
          <p className="mt-2">{bi('Delivered wedding photos are stored in private storage with no public URLs. Access is restricted exclusively to the booking couple and assigned photographer via expiring token-based links, in compliance with the 2025 Security, Technical and Organizational Measures Instructions.', 'تُحفظ صور الزفاف المسلمة في تخزين خاص دون روابط عامة، ويقتصر الوصول إليها على العروسين والمصور المعني فقط عبر روابط مؤقتة ومشفرة.')}</p>
        </Card>
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('3. Your Data Rights & Breach Notification', '3. حقوقك والإبلاغ عن الاختراقات')}</h2>
          <p className="mt-2">{bi('You may view, export, withdraw consent, or permanently delete your account at any time in Settings. Under Article 17 of PDPL, affected users are notified within 24 hours of any security incident.', 'يمكنك عرض بياناتك أو تصديرها أو سحب الموافقة أو حذف حسابك في أي وقت من الإعدادات، مع إخطار المتأثرين خلال 24 ساعة في حال أي حادث أمني.')}</p>
        </Card>
      </div>
    </div>
  );
}

export function TermsPage() {
  const { bi } = useI18n();
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Platform rules', 'قواعد المنصة')}
        title={bi('Terms of Use', 'شروط الاستخدام')}
        sub={bi('Clear rules for couples and photographers using Wedpho in Amman, Jordan.', 'شروط واضحة للأزواج والمصورين في عمّان، الأردن.')}
      />
      <div className="grid gap-4 text-sm leading-7 text-muted-foreground">
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('Direct Payment Settlement', 'التسوية المالية المباشرة')}</h2>
          <p className="mt-2">{bi('Wedpho does not process payments or hold deposits in V1.0. Deposits and final balances are settled directly between the couple and photographer outside the platform.', 'لا تعالج المنصة المدفوعات الإلكترونية؛ تُسدد الدفعات مباشرة بين العروسين والمصور خارج المنصة.')}</p>
        </Card>
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('Verified Reviews & Moderation', 'التقييمات الموثوقة والإشراف')}</h2>
          <p className="mt-2">{bi('Only couples with a Completed booking may submit one verified review. Administrators may hide reported reviews that violate platform rules and block offending accounts with an audited reason.', 'يحق فقط للأزواج أصحاب الحجز المكتمل كتابة تقييم موثق واحد، وتحتفظ الإدارة بحق إخفاء التقييمات المخالفة أو حظر الحسابات المخالفة.')}</p>
        </Card>
      </div>
    </div>
  );
}

export function AgreementPage() {
  const { bi } = useI18n();
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Studio obligations', 'التزامات الاستوديو')}
        title={bi('Photographer Agreement', 'اتفاقية المصور')}
        sub={bi('Standards for verification, original-quality delivery, retention, and print packages.', 'معايير الاعتماد وجودة التسليم الأصلية ومدة الاحتفاظ بالصور وحزم الطباعة.')}
      />
      <div className="grid gap-4 text-sm leading-7 text-muted-foreground">
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('Original Quality & Retention', 'الجودة الأصلية ومدة الاحتفاظ')}</h2>
          <p className="mt-2">{bi('Approved studios commit to uploading genuine portfolio work, honoring published JOD rates, delivering final wedding images in original print-ready quality, and keeping delivered galleries accessible for the 12-month retention period.', 'تلتزم الاستوديوهات المعتمدة بنشر أعمال حقيقية وأسعار واضحة بالدينار الأردني وتسليم الصور النهائية بجودتها الأصلية وإبقائها متاحة طوال فترة الاحتفاظ (12 شهراً).')}</p>
        </Card>
        <Card>
          <h2 className="font-editorial text-2xl text-foreground">{bi('Ownership & Privacy', 'الملكية والخصوصية')}</h2>
          <p className="mt-2">{bi('Photographers retain copyright to their work while granting the booking couple personal download and printing rights. Private wedding photos may never be published without explicit consent.', 'يحتفظ المصور بحقوق الملكية مع منح العروسين حق التحميل والطباعة الشخصية، ولا يجوز نشر صور الزفاف الخاصة دون موافقة صريحة.')}</p>
        </Card>
      </div>
    </div>
  );
}
