import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ExternalLink, Search, ShieldAlert } from 'lucide-react';
import {
  useGetAdminDashboard,
  useListPhotographerRegistrations,
  useDecidePhotographerRegistration,
  useListAdminUsers,
  useBlockUser,
  useUnblockUser,
  useListReportedReviews,
  useHideReview,
  useListAuditLog,
  useListBreachAffectedUsers,
  useNotifyBreachAffectedUsers,
  getGetAdminDashboardQueryKey,
  getListPhotographerRegistrationsQueryKey,
  getListAdminUsersQueryKey,
  getListReportedReviewsQueryKey,
  getListAuditLogQueryKey,
} from '@workspace/api-client-react';
import { useI18n } from '@/lib/i18n';
import { FormSubmissionError } from '@/components/ui/form';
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

export function AdminPage() {
  const { bi, statusLabel } = useI18n();
  const dashboard = useGetAdminDashboard();
  const regs = useListPhotographerRegistrations();
  const reports = useListReportedReviews();
  const audit = useListAuditLog();
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const usersList = useListAdminUsers({
    ...(userSearch ? { search: userSearch } : {}),
    ...(userRoleFilter ? { role: userRoleFilter } : {}),
  });
  const breachUsers = useListBreachAffectedUsers();

  const decide = useDecidePhotographerRegistration();
  const block = useBlockUser();
  const unblock = useUnblockUser();
  const hide = useHideReview();
  const notifyBreach = useNotifyBreachAffectedUsers();
  const qc = useQueryClient();

  const [rejectReasons, setRejectReasons] = useState<Record<number, string>>({});
  const [rejectReasonErrors, setRejectReasonErrors] = useState<Record<number, string>>({});
  const [blockTarget, setBlockTarget] = useState<{ id: number; name: string } | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [blockReasonError, setBlockReasonError] = useState<string | null>(null);
  const [incidentSummary, setIncidentSummary] = useState('');
  const [recommendedAction, setRecommendedAction] = useState('');
  const [breachFormError, setBreachFormError] = useState<string | null>(null);
  const [breachConfirmOpen, setBreachConfirmOpen] = useState(false);
  const [breachMessage, setBreachMessage] = useState<string | null>(null);

  const reload = () => {
    void qc.invalidateQueries({ queryKey: getGetAdminDashboardQueryKey() });
    void qc.invalidateQueries({ queryKey: getListPhotographerRegistrationsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
    void qc.invalidateQueries({ queryKey: getListReportedReviewsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListAuditLogQueryKey() });
  };

  if (dashboard.isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <Loading />
      </div>
    );
  }
  if (dashboard.isError) {
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <PageTitle eyebrow={bi('Operations', 'العمليات')} title={bi('Admin desk', 'لوحة الإدارة')} />
        <ErrorState
          retry={() => dashboard.refetch()}
          message={bi('This workspace is available to Wedpho administrators.', 'لوحة الإدارة متاحة لمشرفي المنصة فقط.')}
        />
      </div>
    );
  }

  const d = dashboard.data!;
  const pendingRegs = (regs.data ?? []).filter((p) => p.approvalStatus === 'Pending');

  return (
    <div className="mx-auto max-w-7xl px-5 py-10 md:px-10">
      <PageTitle
        eyebrow={bi('Wedpho operations', 'إدارة المنصة')}
        title={bi('Admin desk', 'لوحة الإدارة')}
        sub={bi('Photographer approvals, user safety blocks, review moderation, PDPL breach notices, and audit log.', 'اعتماد المصورين، حظر المخالفين، الإشراف على التقييمات، إخطار الحوادث الأمنية، وسجل التدقيق.')}
      />

      {/* Summary Figures (3.6 Req.8) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [bi('Verified studios', 'استوديوهات معتمدة'), d.photographers, 'studios'],
          [bi('Awaiting approval', 'طلبات بانتظار الاعتماد'), d.pendingPhotographers, 'awaiting-approval'],
          [bi('Active couples', 'حسابات الأزواج'), d.couples ?? 0, 'couples'],
          [bi('Total requests', 'إجمالي الطلبات'), d.requests, 'requests'],
          [bi('Confirmed bookings', 'حجوزات مؤكدة'), d.confirmedBookings, 'confirmed-bookings'],
          [bi('Completed bookings', 'حجوزات مكتملة'), d.completedBookings, 'completed'],
          [bi('Reported reviews', 'تقييمات مُبلغ عنها'), d.reportedReviews, 'reported-reviews'],
          [bi('Blocked users', 'مستخدمون محظورون'), d.blockedUsers ?? 0, 'blocked-users'],
        ].map(([label, value, testKey]) => (
          <Card key={String(testKey)} className="p-5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-2 font-mono text-3xl" data-testid={`admin-metric-${testKey}`}>
              {value}
            </p>
          </Card>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        {/* Pending Photographer Queue (3.6 Req.2-4) */}
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('New studios', 'استوديوهات جديدة')}</p>
              <h2 className="mt-2 font-editorial text-3xl">{bi('Approval queue', 'طلبات الاعتماد')}</h2>
            </div>
            <span className="rounded-full bg-accent/10 px-3 py-1.5 text-xs">
              {pendingRegs.length} {bi('pending', 'قيد الانتظار')}
            </span>
          </div>

          {regs.isLoading ? (
            <div className="mt-4">
              <Loading />
            </div>
          ) : regs.isError ? (
            <div className="mt-4">
              <ErrorState retry={() => regs.refetch()} />
            </div>
          ) : !regs.data?.length ? (
            <div className="mt-5">
              <Empty title={bi('Queue is clear', 'لا توجد طلبات حالياً')} hint={bi('New photographer applications appear here.', 'ستظهر طلبات المصورين الجدد هنا.')} />
            </div>
          ) : (
            <div className="mt-5 grid gap-3">
              {regs.data.map((p) => (
                <div key={p.id} className="rounded-xl border border-border p-4" data-testid={`row-registration-${p.id}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-editorial text-2xl">{p.studioName}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {p.yearsExperience} {bi('years', 'سنوات')} · {p.areasCovered.join(' · ')}
                      </p>
                      {p.contactDetails && <p className="mt-1 text-[11px] text-muted-foreground">{p.contactDetails}</p>}
                    </div>
                    <StatusPill status={p.approvalStatus ?? 'Pending'} />
                  </div>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">{p.bio}</p>

                  {(p.existingWorkLinks?.length ?? 0) > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.existingWorkLinks!.map((link) => (
                        <a
                          key={link}
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-[10px] text-primary underline"
                        >
                          <ExternalLink size={11} /> {link}
                        </a>
                      ))}
                    </div>
                  )}

                  {(p.portfolioPhotos?.length ?? 0) > 0 && (
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {p.portfolioPhotos!.slice(0, 4).map((photo) => (
                        <img
                          key={photo.id}
                          src={photo.previewUrl || ''}
                          alt={photo.album}
                          className="aspect-square w-full rounded-lg object-cover"
                        />
                      ))}
                    </div>
                  )}

                  {p.approvalStatus === 'Pending' && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        testId={`button-approve-photographer-${p.id}`}
                        disabled={decide.isPending}
                        onClick={() => decide.mutate({ photographerId: p.id, data: { decision: 'approve' } }, { onSuccess: reload })}
                      >
                        <Check size={13} /> {bi('Approve', 'اعتماد')}
                      </Button>
                      <input
                        aria-label={bi('Reason for rejection', 'سبب الرفض')}
                        value={rejectReasons[p.id] || ''}
                        maxLength={1000}
                        aria-invalid={!!rejectReasonErrors[p.id]}
                        onChange={(e) => {
                          setRejectReasons((prev) => ({ ...prev, [p.id]: e.target.value }));
                          setRejectReasonErrors((prev) => ({ ...prev, [p.id]: '' }));
                          decide.reset();
                        }}
                        placeholder={bi('Reason for rejection', 'سبب الرفض')}
                        className="min-w-32 flex-1 rounded-full border border-input bg-background px-3 text-[11px]"
                        data-testid={`input-rejection-reason-${p.id}`}
                      />
                      <Button
                        variant="outline"
                        testId={`button-reject-photographer-${p.id}`}
                        disabled={decide.isPending}
                        onClick={() => {
                          const reason = (rejectReasons[p.id] || '').trim();
                          if (!reason) {
                            setRejectReasonErrors((prev) => ({ ...prev, [p.id]: bi('Enter a reason before rejecting.', 'أدخل سبباً قبل الرفض.') }));
                            return;
                          }
                          if (reason.length > 1000) {
                            setRejectReasonErrors((prev) => ({ ...prev, [p.id]: bi('Reason must be no more than 1,000 characters.', 'يجب ألا يتجاوز السبب 1000 حرف.') }));
                            return;
                          }
                          setRejectReasonErrors((prev) => ({ ...prev, [p.id]: '' }));
                          decide.mutate(
                            { photographerId: p.id, data: { decision: 'reject', reason } },
                            { onSuccess: reload },
                          );
                        }}
                      >
                        {bi('Reject', 'رفض')}
                      </Button>
                      {rejectReasonErrors[p.id] && <p className="basis-full text-xs text-destructive" role="alert">{rejectReasonErrors[p.id]}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          <FormSubmissionError error={decide.error} />
        </Card>

        {/* Reported Reviews Moderation (3.4 Req.5, 3.6 Req.6) */}
        <Card>
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('Community care', 'الإشراف')}</p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Reported reviews', 'التقييمات المُبلغ عنها')}</h2>
          </div>
          {reports.isLoading ? (
            <div className="mt-4">
              <Loading />
            </div>
          ) : reports.isError ? (
            <div className="mt-4">
              <ErrorState retry={() => reports.refetch()} />
            </div>
          ) : !reports.data?.length ? (
            <div className="mt-5">
              <Empty title={bi('No reports to review', 'لا توجد بلاغات حالياً')} hint={bi('Reported reviews appear here for moderation.', 'ستظهر التقييمات المُبلغ عنها هنا للمراجعة.')} />
            </div>
          ) : (
            <div className="mt-5 grid gap-3">
              {reports.data.map((r) => (
                <div key={r.id} className="rounded-xl border border-border p-4" data-testid={`row-reported-review-${r.id}`}>
                  <div className="flex justify-between">
                    <p className="text-xs font-semibold">
                      {r.coupleName} · {r.rating}/5
                    </p>
                    <span className="font-mono text-[9px] text-muted-foreground">#{r.id}</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">{r.comment}</p>
                  <div className="mt-4 flex gap-2">
                    <Button variant="outline" testId={`button-hide-review-${r.id}`} onClick={() => hide.mutate({ reviewId: r.id }, { onSuccess: reload })}>
                      {bi('Hide review', 'إخفاء التقييم')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* User Directory & Block/Unblock Controls (3.6 Req.5, 4.2.3) */}
      <Card className="mt-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('Account controls', 'إدارة الحسابات')}</p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Users & access restrictions', 'المستخدمون والحظر')}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="flex items-center gap-2 rounded-full border border-input bg-background px-3 py-2">
              <Search size={14} className="text-muted-foreground" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder={bi('Search user or studio…', 'ابحث بالاسم أو البريد…')}
                className="bg-transparent text-xs outline-none"
                data-testid="input-admin-user-search"
              />
            </label>
            <select
              value={userRoleFilter}
              onChange={(e) => setUserRoleFilter(e.target.value)}
              className="rounded-full border border-input bg-background px-3 py-2 text-xs"
              data-testid="select-admin-user-role"
            >
              <option value="">{bi('All roles', 'كل الأدوار')}</option>
              <option value="Couple">{bi('Couple', 'زوجين')}</option>
              <option value="Photographer">{bi('Photographer', 'مصور')}</option>
              <option value="Admin">{bi('Admin', 'مشرف')}</option>
            </select>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-start text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-3 text-start">ID</th>
                <th className="text-start">{bi('Name', 'الاسم')}</th>
                <th className="text-start">{bi('Email', 'البريد')}</th>
                <th className="text-start">{bi('Role', 'الدور')}</th>
                <th className="text-start">{bi('Status', 'الحالة')}</th>
                <th className="text-end">{bi('Action', 'إجراء')}</th>
              </tr>
            </thead>
            <tbody>
              {(usersList.data ?? []).map((u) => (
                <tr key={u.id} className="border-b border-border/70" data-testid={`row-admin-user-${u.id}`}>
                  <td className="py-3 font-mono">#{u.id}</td>
                  <td className="font-medium">{u.fullName}</td>
                  <td>{u.email}</td>
                  <td>
                    {u.role}
                    {u.photographerApprovalStatus ? ` (${statusLabel(u.photographerApprovalStatus)})` : ''}
                  </td>
                  <td>
                    {u.isBlocked ? (
                      <span className="rounded-full bg-destructive/10 px-2.5 py-1 text-[10px] font-semibold text-destructive">
                        {bi('Blocked', 'محظور')}: {u.blockReason}
                      </span>
                    ) : (
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary">
                        {bi('Active', 'نشط')}
                      </span>
                    )}
                  </td>
                  <td className="text-end">
                    {u.role !== 'Admin' &&
                      (u.isBlocked ? (
                        <Button
                          variant="outline"
                          testId={`button-unblock-user-${u.id}`}
                          onClick={() => unblock.mutate({ userId: u.id }, { onSuccess: reload })}
                        >
                          {bi('Unblock', 'رفع الحظر')}
                        </Button>
                      ) : (
                        <Button
                          variant="quiet"
                          testId={`button-block-user-${u.id}`}
                          onClick={() => {
                            setBlockTarget({ id: u.id, name: u.fullName });
                            setBlockReason('');
                          }}
                        >
                          {bi('Block', 'حظر')}
                        </Button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* PDPL Article 17 Data Breach Notification Tool (4.3.6) */}
      <Card className="mt-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">
              {bi('PDPL Article 17 · 24-hour notice', 'المادة 17 من قانون حماية البيانات · إخطار خلال 24 ساعة')}
            </p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Data breach affected users', 'إخطار المتأثرين بحوادث البيانات')}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {bi(
                `Currently ${breachUsers.data?.length ?? 0} active registered user(s) eligible for direct security incident notification.`,
                `يوجد حالياً ${breachUsers.data?.length ?? 0} مستخدماً نشطاً مؤهلاً لتلقي إخطار الحادث الأمني.`,
              )}
            </p>
          </div>
          <ShieldAlert className="text-accent" />
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <input
            value={incidentSummary}
            onChange={(e) => {
              setIncidentSummary(e.target.value);
              setBreachFormError(null);
              notifyBreach.reset();
            }}
            placeholder={bi('Incident summary (e.g., unauthorized access attempt detected)', 'ملخص الحادث الأمني')}
            className="rounded-lg border border-input bg-background p-3 text-xs"
            data-testid="input-breach-summary"
          />
          <input
            value={recommendedAction}
            onChange={(e) => {
              setRecommendedAction(e.target.value);
              setBreachFormError(null);
              notifyBreach.reset();
            }}
            placeholder={bi('Recommended action (e.g., reset password immediately)', 'الإجراء الموصى به للمستخدمين')}
            className="rounded-lg border border-input bg-background p-3 text-xs"
            data-testid="input-breach-action"
          />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button
            variant="outline"
            testId="button-open-breach-notify"
            onClick={() => {
              if (!incidentSummary.trim() || !recommendedAction.trim()) {
                setBreachFormError(bi('Enter both an incident summary and a recommended action.', 'أدخل ملخص الحادث والإجراء الموصى به.'));
                return;
              }
              setBreachFormError(null);
              setBreachConfirmOpen(true);
            }}
          >
            {bi('Queue 24-hour breach notification', 'إرسال إخطار الحادث الأمني')}
          </Button>
          {breachFormError && <p className="mt-2 text-xs text-destructive" role="alert">{breachFormError}</p>}
          {breachMessage && (
            <span className="text-xs text-primary" data-testid="status-breach-notified">
              {breachMessage}
            </span>
          )}
        </div>
      </Card>

      {/* Audit Log (3.6 Req.7) */}
      <Card className="mt-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[.2em] text-accent">{bi('Accountability', 'سجل الرقابة')}</p>
            <h2 className="mt-2 font-editorial text-3xl">{bi('Audit log', 'سجل تدقيق الإدارة')}</h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {audit.data?.length || 0} {bi('entries', 'سجلات')}
          </span>
        </div>
        {audit.isLoading ? (
          <div className="mt-4">
            <Loading />
          </div>
        ) : audit.isError ? (
          <div className="mt-4">
            <ErrorState retry={() => audit.refetch()} />
          </div>
        ) : !audit.data?.length ? (
          <div className="mt-4">
            <Empty title={bi('No recorded actions yet', 'لا توجد إجراءات مسجلة')} hint={bi('Admin decisions appear here.', 'تظهر قرارات الإدارة هنا.')} />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-3 text-start">{bi('Admin', 'المشرف')}</th>
                  <th className="text-start">{bi('Action', 'الإجراء')}</th>
                  <th className="text-start">{bi('Target', 'الهدف')}</th>
                  <th className="text-start">{bi('When', 'التوقيت')}</th>
                </tr>
              </thead>
              <tbody>
                {audit.data.map((entry) => (
                  <tr key={entry.id} className="border-b border-border/70" data-testid={`row-audit-${entry.id}`}>
                    <td className="py-3 font-medium">{entry.adminName}</td>
                    <td>{entry.action}</td>
                    <td>{entry.target}</td>
                    <td className="text-muted-foreground">{new Date(entry.actionTime).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Block User Confirmation Dialog (4.2.3) */}
      <ConfirmDialog
        open={blockTarget !== null}
        title={bi(`Block ${blockTarget?.name ?? 'user'}?`, `حظر ${blockTarget?.name ?? 'المستخدم'}؟`)}
        description={bi(
          'A blocked user cannot sign in and any associated photographer profile is immediately hidden.',
          'لن يتمكن المستخدم المحظور من تسجيل الدخول وسيتم إخفاء ملفه كمصور فوراً.',
        )}
        confirmLabel={bi('Confirm block', 'تأكيد الحظر')}
        danger
        busy={block.isPending}
        onCancel={() => {
          setBlockTarget(null);
          setBlockReasonError(null);
        }}
        onConfirm={() => {
          if (!blockTarget) return;
          if (!blockReason.trim()) {
            setBlockReasonError(bi('Enter a reason before blocking this user.', 'أدخل سبباً قبل حظر هذا المستخدم.'));
            return;
          }
          if (blockReason.trim().length > 1000) {
            setBlockReasonError(bi('Reason must be no more than 1,000 characters.', 'يجب ألا يتجاوز السبب 1000 حرف.'));
            return;
          }
          block.mutate(
            { userId: blockTarget.id, data: { reason: blockReason.trim(), confirm: true } },
            {
              onSuccess: () => {
                setBlockTarget(null);
                setBlockReason('');
                setBlockReasonError(null);
                reload();
              },
            },
          );
        }}
      >
        <input
          value={blockReason}
          maxLength={1000}
          aria-invalid={!!blockReasonError}
          onChange={(e) => {
            setBlockReason(e.target.value);
            setBlockReasonError(null);
            block.reset();
          }}
          placeholder={bi('Enter reason for blocking…', 'أدخل سبب الحظر…')}
          className="w-full rounded-lg border border-input bg-background p-3 text-xs"
          data-testid="input-block-reason"
        />
        {blockReasonError && <p className="mt-2 text-xs text-destructive" role="alert">{blockReasonError}</p>}
        <FormSubmissionError error={block.error} />
      </ConfirmDialog>

      {/* PDPL Breach Notify Confirmation */}
      <ConfirmDialog
        open={breachConfirmOpen}
        title={bi('Send security incident notice?', 'إرسال إخطار حادث أمني؟')}
        description={bi(
          `This will queue notifications for all ${breachUsers.data?.length ?? 0} affected user(s) and record an audit log entry.`,
          `سيتم إرسال إخطار لعدد ${breachUsers.data?.length ?? 0} مستخدمين وتسجيل الإجراء في سجل التدقيق.`,
        )}
        confirmLabel={bi('Send notice', 'إرسال الإخطار')}
        danger
        busy={notifyBreach.isPending}
        onCancel={() => setBreachConfirmOpen(false)}
        onConfirm={() => {
          notifyBreach.mutate(
            { data: { incidentSummary, recommendedAction, confirm: true } },
            {
              onSuccess: (res) => {
                setBreachConfirmOpen(false);
                setBreachMessage(res.message);
                setIncidentSummary('');
                setRecommendedAction('');
                reload();
              },
            },
          );
        }}
      >
        <FormSubmissionError error={notifyBreach.error} />
      </ConfirmDialog>
    </div>
  );
}
