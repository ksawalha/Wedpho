import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { CircleHelp, LogOut, Menu, Sparkles, UserRound, X } from 'lucide-react';
import { useGetMyAccount, useLogoutAccount, getGetMyAccountQueryKey } from '@workspace/api-client-react';
import { useI18n } from '@/lib/i18n';

export const fallbackImages = [
  'https://images.pexels.com/photos/1024993/pexels-photo-1024993.jpeg?auto=compress&cs=tinysrgb&w=1100',
  `${import.meta.env.BASE_URL}images/ceremony-detail.jpg`,
  'https://images.pexels.com/photos/2959192/pexels-photo-2959192.jpeg?auto=compress&cs=tinysrgb&w=1100',
  `${import.meta.env.BASE_URL}images/auth-wedding.jpg`,
];

export function WedphoLogo({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="20" className="fill-primary" />
      {/* Minimalist viewfinder corner brackets */}
      <path
        d="M8.5 13V10.5C8.5 9.4 9.4 8.5 10.5 8.5H13M27 8.5H29.5C30.6 8.5 31.5 9.4 31.5 10.5V13M31.5 27V29.5C31.5 30.6 30.6 31.5 29.5 31.5H27M13 31.5H10.5C9.4 31.5 8.5 30.6 8.5 29.5V27"
        stroke="#FAF6F0"
        strokeOpacity="0.65"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Interlocking wedding rings forming a lens aperture */}
      <circle cx="16.4" cy="20.5" r="6.8" stroke="#FAF6F0" strokeWidth="1.9" />
      <circle cx="23.6" cy="20.5" r="6.8" stroke="#D89172" strokeWidth="1.9" />
      {/* Subtle lens glint */}
      <path
        d="M20 11.2L20.75 13.15L22.7 13.9L20.75 14.65L20 16.6L19.25 14.65L17.3 13.9L19.25 13.15L20 11.2Z"
        fill="#FAF6F0"
      />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const account = useGetMyAccount({ query: { retry: false } });
  const [, setLocation] = useLocation();
  const logout = useLogoutAccount();
  const qc = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const { lang, toggleLang, t, bi } = useI18n();

  const signed = !!account.data;
  const navCommon = [
    { href: '/', label: t('navDiscover') },
    { href: '/dashboard', label: t('navWorkspace') },
    { href: '/bookings', label: t('navBookings') },
    { href: '/print-orders', label: t('navPrints') },
    { href: '/account/settings', label: t('navSettings') },
  ];
  const navPhoto = [
    { href: '/photographer/profile', label: t('navProfile') },
    { href: '/photographer/packages', label: t('navPackages') },
    { href: '/photographer/availability', label: t('navAvailability') },
  ];

  const links = [
    ...navCommon,
    ...(account.data?.role === 'Photographer' ? navPhoto : []),
    ...(account.data?.role === 'Admin' ? [{ href: '/admin', label: t('navAdmin') }] : []),
  ];

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        qc.clear();
        void qc.invalidateQueries({ queryKey: getGetMyAccountQueryKey() });
        setLocation('/sign-in');
      },
    });
  };

  return (
    <div className="wedpho-shell min-h-[100dvh]">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 md:px-10">
          <Link href="/" className="flex items-center gap-3" data-testid="link-wedpho-home">
            <WedphoLogo className="h-10 w-10 shrink-0 transition-transform duration-300 hover:scale-105" />
            <span>
              <span className="block font-editorial text-[27px] leading-none tracking-tight">{bi('wedpho', 'ويدفو')}</span>
              <span className="mt-1 block font-mono text-[9px] uppercase tracking-[.22em] text-muted-foreground">
                {t('brandSub')}
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-5 lg:flex">
            {(signed ? links : [...links.slice(0, 1), { href: '/help', label: t('navHelp') }]).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                data-testid={`link-nav-${item.href.replaceAll('/', '-')}`}
                className="text-[12px] font-medium text-muted-foreground transition hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={toggleLang}
              className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-secondary"
              data-testid="button-language"
            >
              {lang === 'ar' ? 'English' : 'عربي'}
            </button>
            {signed ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/dashboard"
                  className="rounded-full border border-border px-4 py-2 text-xs font-semibold"
                  data-testid="link-dashboard"
                >
                  <UserRound size={14} className="inline ltr:mr-1.5 rtl:ml-1.5" />
                  {t('workspace')}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-full p-2 text-muted-foreground transition hover:bg-secondary hover:text-destructive"
                  title={t('signOut')}
                  data-testid="button-header-logout"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : (
              <Link
                href="/sign-in"
                className="rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
                data-testid="link-sign-in"
              >
                {t('signIn')}
              </Link>
            )}
          </nav>
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={toggleLang}
              className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-accent"
              data-testid="button-language-mobile"
            >
              {lang === 'ar' ? 'EN' : 'عربي'}
            </button>
            {!signed && (
              <Link
                href="/sign-in"
                className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                data-testid="link-mobile-signin"
              >
                {t('signIn')}
              </Link>
            )}
            <button
              type="button"
              aria-label={bi('Open navigation', 'فتح القائمة')}
              onClick={() => setMenuOpen(!menuOpen)}
              className="rounded-full border border-border p-2.5"
              data-testid="button-mobile-menu"
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="border-t border-border bg-background px-5 py-4 lg:hidden">
            <nav className="grid gap-1">
              {[...links, { href: '/help', label: t('navHelp') }].map((item) => (
                <Link
                  onClick={() => setMenuOpen(false)}
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3 py-2.5 text-sm hover:bg-muted"
                  data-testid={`link-mobile-${item.href.replaceAll('/', '-')}`}
                >
                  {item.label}
                </Link>
              ))}
              {account.data && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    handleLogout();
                  }}
                  className="px-3 py-2 text-start text-sm text-destructive"
                  data-testid="button-logout"
                >
                  <LogOut className="inline ltr:mr-2 rtl:ml-2" size={15} />
                  {t('signOut')}
                </button>
              )}
            </nav>
          </div>
        )}
      </header>
      <main>{children}</main>
      <footer className="mt-24 border-t border-border bg-secondary/45">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-5 px-5 py-8 text-xs text-muted-foreground md:flex-row md:items-center md:px-10">
          <span>{t('footerTagline')}</span>
          <span className="font-mono tracking-wide">{t('footerCopyright')}</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/help" data-testid="link-footer-help">{t('helpGuide')}</Link>
            <Link href="/sign-up" data-testid="link-footer-join">{t('joinPhotographer')}</Link>
            <Link href="/privacy" data-testid="link-footer-privacy">{t('privacyAndData')}</Link>
            <Link href="/terms" data-testid="link-footer-terms">{t('termsOfUse')}</Link>
            <Link href="/photographer-agreement" data-testid="link-footer-agreement">{t('photographerAgreement')}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function PageTitle({
  eyebrow,
  title,
  sub,
  actions,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div>
        {eyebrow && (
          <p className="mb-3 font-mono text-[10px] uppercase tracking-[.22em] text-accent">{eyebrow}</p>
        )}
        <h1 className="font-editorial text-4xl leading-[1.05] tracking-tight md:text-5xl rtl:leading-[1.18] rtl:tracking-normal" data-testid="text-page-title">
          {title}
        </h1>
        {sub && (
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground" data-testid="text-page-description">
            {sub}
          </p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="grid gap-3" role="status" data-testid="status-loading">
      <div className="h-28 animate-pulse rounded-2xl bg-secondary/70" />
      <div className="h-20 animate-pulse rounded-2xl bg-secondary/55" />
      <p className="text-xs text-muted-foreground">{label ?? t('loadingLabel')}</p>
    </div>
  );
}

export function ErrorState({ retry, message }: { retry?: () => void; message?: string }) {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl border border-dashed border-accent/50 bg-accent/5 p-8 text-center" data-testid="status-error">
      <CircleHelp className="mx-auto mb-3 text-accent" />
      <p className="font-medium">{message ?? t('genericError')}</p>
      {retry && (
        <button
          type="button"
          onClick={retry}
          className="mt-4 rounded-full border border-border px-4 py-2 text-xs font-semibold"
          data-testid="button-retry"
        >
          {t('tryAgain')}
        </button>
      )}
    </div>
  );
}

export function Empty({ title, hint, action }: { title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/70 px-6 py-12 text-center" data-testid="state-empty">
      <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-secondary text-primary">
        <Sparkles size={19} />
      </span>
      <h3 className="font-editorial text-2xl">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{hint}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  testId,
  variant = 'primary',
  type = 'button',
  disabled = false,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  testId: string;
  variant?: 'primary' | 'outline' | 'quiet' | 'danger';
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
}) {
  const style =
    variant === 'primary'
      ? 'bg-primary text-primary-foreground hover:opacity-90'
      : variant === 'outline'
        ? 'border border-border bg-card hover:bg-secondary'
        : variant === 'danger'
          ? 'bg-destructive text-destructive-foreground hover:opacity-90'
          : 'text-muted-foreground hover:bg-secondary';
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${style} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-border bg-card p-5 shadow-[0_8px_25px_rgba(54,65,56,.035)] md:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function StatusPill({ status }: { status: string }) {
  const { statusLabel } = useI18n();
  const tone =
    status === 'Confirmed' || status === 'Completed' || status === 'Ready' || status === 'Approved' || status === 'Delivered'
      ? 'bg-primary/10 text-primary'
      : status === 'Declined' || status === 'Cancelled' || status === 'Rejected'
        ? 'bg-destructive/10 text-destructive'
        : 'bg-accent/10 text-accent';
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1.5 text-[10px] font-semibold ${tone}`}
      data-testid={`status-${status.toLowerCase().replaceAll(' ', '-')}`}
    >
      {statusLabel(status)}
    </span>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-primary/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
        <h3 className="font-editorial text-2xl">{title}</h3>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" testId="button-dialog-cancel" onClick={onCancel} disabled={busy}>
            {t('cancel')}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            testId="button-dialog-confirm"
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel ?? t('confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Compresses portfolio photos in the browser to <=1400px JPEG (SRS 4.1.3)
 * while preserving delivered booking photos untouched at original quality.
 */
export async function compressImageForPreview(file: File, maxDimension = 1400, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size < 250_000) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => resolve(blob ?? file),
        'image/jpeg',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}
