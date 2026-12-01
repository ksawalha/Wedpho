import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { I18nProvider } from '@/lib/i18n';
import NotFound from '@/pages/not-found';
import {
  Shell,
  HomePage,
  PhotographerPage,
  AuthPage,
  VerifyPage,
  ForgotPage,
  ResetPage,
  PrivacyPage,
  TermsPage,
  AgreementPage,
  HelpPage,
  DashboardPage,
  BookingsPage,
  BookingDetailPage,
  ProfilePage,
  PackagesPage,
  AvailabilityPage,
  PrintOrdersPage,
  PrintOrderPage,
  SettingsPage,
  AdminPage,
} from '@/pages/wedpho';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

function Router() {
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={HomePage} />
          <Route path="/photographers/:photographerId" component={PhotographerPage} />
          <Route path="/sign-in"><AuthPage mode="signin" /></Route>
          <Route path="/sign-up"><AuthPage mode="signup" /></Route>
          <Route path="/verify-email" component={VerifyPage} />
          <Route path="/forgot-password" component={ForgotPage} />
          <Route path="/reset-password" component={ResetPage} />
          <Route path="/privacy" component={PrivacyPage} />
          <Route path="/terms" component={TermsPage} />
          <Route path="/photographer-agreement" component={AgreementPage} />
          <Route path="/help" component={HelpPage} />
          <Route path="/dashboard" component={DashboardPage} />
          <Route path="/bookings" component={BookingsPage} />
          <Route path="/bookings/:bookingId" component={BookingDetailPage} />
          <Route path="/photographer/profile" component={ProfilePage} />
          <Route path="/photographer/packages" component={PackagesPage} />
          <Route path="/photographer/availability" component={AvailabilityPage} />
          <Route path="/print-orders" component={PrintOrdersPage} />
          <Route path="/print-orders/:printOrderId" component={PrintOrderPage} />
          <Route path="/account/settings" component={SettingsPage} />
          <Route path="/admin" component={AdminPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

export default App;
