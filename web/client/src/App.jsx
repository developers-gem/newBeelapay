import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './features/auth/LoginPage.jsx';
import { RegisterPage } from './features/auth/RegisterPage.jsx';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage.jsx';
import { DashboardPage } from './features/dashboard/DashboardPage.jsx';
import { ProfilePage } from './features/profile/ProfilePage.jsx';
import { KycPage } from './features/kyc/KycPage.jsx';
import { WalletListPage } from './features/wallet/WalletListPage.jsx';
import { WalletDetailPage } from './features/wallet/WalletDetailPage.jsx';
import { FamilyPage } from './features/family/FamilyPage.jsx';
import { FxPage } from './features/fx/FxPage.jsx';
import { AdminLedgerPage } from './features/admin/AdminLedgerPage.jsx';
import { PaymentsPage } from './features/payments/PaymentsPage.jsx';
import { BeneficiariesPage } from './features/payments/BeneficiariesPage.jsx';
import { TransactionHistoryPage } from './features/payments/TransactionHistoryPage.jsx';
import { NotificationsPage } from './features/payments/NotificationsPage.jsx';
import { QrPaymentsPage } from './features/payments/QrPaymentsPage.jsx';
import { AdminPaymentsPage } from './features/payments/AdminPaymentsPage.jsx';
import { MerchantDashboardPage } from './features/merchants/MerchantDashboardPage.jsx';
import { MerchantProfilePage } from './features/merchants/MerchantProfilePage.jsx';
import { MerchantPaymentRequestsPage } from './features/merchants/MerchantPaymentRequestsPage.jsx';
import { MerchantTransactionsPage } from './features/merchants/MerchantTransactionsPage.jsx';
import { MerchantSettlementPage } from './features/merchants/MerchantSettlementPage.jsx';
import { MerchantReportsPage } from './features/merchants/MerchantReportsPage.jsx';
import { MerchantSettingsPage } from './features/merchants/MerchantSettingsPage.jsx';
import { AdminMerchantsPage } from './features/merchants/AdminMerchantsPage.jsx';
import { AdminDashboardPage } from './features/admin/AdminDashboardPage.jsx';
import { AdminStaffPage } from './features/admin/AdminStaffPage.jsx';
import { homeFor, isStaffOnly } from './features/admin/staffRoles.js';
import { useAuth } from './features/auth/AuthContext.jsx';
import { AdminCustomersPage } from './features/admin/AdminCustomersPage.jsx';
import { AdminKycPage } from './features/admin/AdminKycPage.jsx';
import { AdminRiskAlertsPage } from './features/admin/AdminRiskAlertsPage.jsx';
import { AdminAuditLogsPage } from './features/admin/AdminAuditLogsPage.jsx';
import { AdminSystemConfigPage } from './features/admin/AdminSystemConfigPage.jsx';
import { ApprovalsQueuePage } from './features/admin/ApprovalsQueuePage.jsx';
import { AdminReconciliationPage } from './features/admin/AdminReconciliationPage.jsx';
import { AdminEnquiriesPage } from './features/admin/AdminEnquiriesPage.jsx';
import { AdminCardsPage } from './features/admin/AdminCardsPage.jsx';
import { CardsPage } from './features/cards/CardsPage.jsx';
import { SavingsPage } from './features/savings/SavingsPage.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { DEMO } from './demo/demoMode.js';

// Screens with no server behind them yet. Only a demo build contains them.
const DemoScreen = DEMO ? lazy(() => import('./demo/DemoScreen.jsx')) : null;
const DEMO_ROUTES = DEMO
  ? [['/home', 'home'], ['/services', 'services'], ['/services/:flow', 'service'], ['/more/:page', 'customer'], ['/merchant/more/:page', 'merchant'], ['/admin/more/:page', 'admin'], ['/admin/website', 'website']]
  : [];

function Protected({ children }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}

/** Staff without an account of their own start in the administration area. */
function Home() {
  const { user } = useAuth();
  return isStaffOnly(user) ? <Navigate to={homeFor(user)} replace /> : <DashboardPage />;
}

function AdminHome() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user)} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      <Route path="/" element={<Protected><Home /></Protected>} />
      <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
      <Route path="/kyc" element={<Protected><KycPage /></Protected>} />
      <Route path="/wallet" element={<Protected><WalletListPage /></Protected>} />
      <Route path="/wallet/:id" element={<Protected><WalletDetailPage /></Protected>} />
      <Route path="/cards" element={<Protected><CardsPage /></Protected>} />
      <Route path="/anaya" element={<Protected><SavingsPage /></Protected>} />
      <Route path="/savings" element={<Navigate to="/anaya" replace />} />
      <Route path="/family" element={<Protected><FamilyPage /></Protected>} />
      <Route path="/fx" element={<Protected><FxPage /></Protected>} />

      <Route path="/payments" element={<Protected><PaymentsPage /></Protected>} />
      <Route path="/beneficiaries" element={<Protected><BeneficiariesPage /></Protected>} />
      <Route path="/transactions" element={<Protected><TransactionHistoryPage /></Protected>} />
      <Route path="/notifications" element={<Protected><NotificationsPage /></Protected>} />
      <Route path="/pay" element={<Protected><QrPaymentsPage /></Protected>} />

      <Route path="/merchant" element={<Protected><MerchantDashboardPage /></Protected>} />
      <Route path="/merchant/profile" element={<Protected><MerchantProfilePage /></Protected>} />
      <Route path="/merchant/payment-requests" element={<Protected><MerchantPaymentRequestsPage /></Protected>} />
      <Route path="/merchant/transactions" element={<Protected><MerchantTransactionsPage /></Protected>} />
      <Route path="/merchant/settlement" element={<Protected><MerchantSettlementPage /></Protected>} />
      <Route path="/merchant/reports" element={<Protected><MerchantReportsPage /></Protected>} />
      <Route path="/merchant/settings" element={<Protected><MerchantSettingsPage /></Protected>} />

      <Route path="/admin" element={<Protected><AdminHome /></Protected>} />
      <Route path="/admin/staff" element={<Protected><AdminStaffPage /></Protected>} />
      <Route path="/admin/ledger" element={<Protected><AdminLedgerPage /></Protected>} />
      <Route path="/admin/cards" element={<Protected><AdminCardsPage /></Protected>} />
      <Route path="/admin/payments" element={<Protected><AdminPaymentsPage /></Protected>} />
      <Route path="/admin/merchants" element={<Protected><AdminMerchantsPage /></Protected>} />
      <Route path="/admin/dashboard" element={<Protected><AdminDashboardPage /></Protected>} />
      <Route path="/admin/customers" element={<Protected><AdminCustomersPage /></Protected>} />
      <Route path="/admin/kyc" element={<Protected><AdminKycPage /></Protected>} />
      <Route path="/admin/risk-alerts" element={<Protected><AdminRiskAlertsPage /></Protected>} />
      <Route path="/admin/enquiries" element={<Protected><AdminEnquiriesPage /></Protected>} />
      <Route path="/admin/audit-logs" element={<Protected><AdminAuditLogsPage /></Protected>} />
      <Route path="/admin/system-config" element={<Protected><AdminSystemConfigPage /></Protected>} />
      <Route path="/admin/approvals" element={<Protected><ApprovalsQueuePage /></Protected>} />
      <Route path="/admin/reconciliation" element={<Protected><AdminReconciliationPage /></Protected>} />
      {DEMO_ROUTES.map(([path, kind]) => (
        <Route key={path} path={path} element={<Protected><Suspense fallback={null}><DemoScreen kind={kind} /></Suspense></Protected>} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
