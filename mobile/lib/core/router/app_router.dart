import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/auth/application/auth_providers.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/auth/presentation/register_screen.dart';
import '../../features/auth/presentation/forgot_password_screen.dart';
import '../../features/auth/presentation/pin_setup_screen.dart';
import '../../features/auth/presentation/app_lock_screen.dart';
import '../../features/auth/presentation/account_ready_screen.dart';
import '../../features/splash/presentation/splash_screen.dart';
import '../../features/onboarding/presentation/onboarding_screen.dart';
import '../../features/dashboard/presentation/dashboard_screen.dart';
import '../../features/profile/presentation/profile_screen.dart';
import '../../features/profile/presentation/security_settings_screen.dart';
import '../../features/profile/presentation/help_support_screen.dart';
import '../../features/kyc/presentation/kyc_screen.dart';
import '../../features/wallet/presentation/wallet_list_screen.dart';
import '../../features/wallet/presentation/wallet_detail_screen.dart';
import '../../features/wallet/presentation/add_money_screen.dart';
import '../../features/wallet/presentation/receive_money_screen.dart';
import '../../features/family/presentation/family_screen.dart';
import '../../features/family/presentation/spending_limits_screen.dart';
import '../../features/fx/presentation/fx_screen.dart';
import '../../features/payments/presentation/send_money_screen.dart';
import '../../features/payments/presentation/beneficiaries_screen.dart';
import '../../features/payments/presentation/transaction_history_screen.dart';
import '../../features/payments/presentation/transaction_detail_screen.dart';
import '../../features/payments/presentation/notifications_screen.dart';
import '../../features/merchants/presentation/merchant_pay_screen.dart';
import '../../features/merchants/presentation/qr_scanner_screen.dart';
import '../../features/cards/presentation/cards_screen.dart';
import '../../features/savings/presentation/savings_screen.dart';
import '../../features/services/flow_screen.dart';
import '../../features/services/flows.dart';
import '../../features/services/services_screen.dart';
import '../../features/money/money_screens.dart';
import '../../features/business/business_screens.dart';
import '../../features/agent/agent_screens.dart';
import '../../demo/demo_mode.dart';
import '../security/app_lock_controller.dart';
import '../theme/beelapay_theme.dart';
import '../widgets/beelapay_widgets.dart';
import '../widgets/kit.dart';

/// Routes reachable without an authenticated session.
const publicRoutes = {'/splash', '/onboarding', '/login', '/register', '/forgot-password'};

final _previews = {...moneyScreens, ...businessScreens};

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: _GoRouterRefreshNotifier(ref),
    redirect: (context, state) {
      final auth = ref.read(authControllerProvider);
      final lockState = ref.read(appLockControllerProvider);
      final path = state.matchedLocation;

      if (path == '/splash') return null; // splash itself decides where to go next

      if (auth.status != AuthStatus.authenticated) {
        return publicRoutes.contains(path) ? null : '/login';
      }
      // Authenticated from here on: never allow drifting back to a public
      // auth route, and never show app content while locked.
      // A new account gets its PIN before anything else opens.
      if (auth.profile?['hasPin'] != true) return path == '/pin-setup' ? null : '/pin-setup';
      if (publicRoutes.contains(path)) return '/';
      if (lockState == AppLockState.locked) return '/app-lock';
      if (path == '/app-lock' && lockState == AppLockState.unlocked) return '/';
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (context, state) => const SplashScreen()),
      GoRoute(path: '/onboarding', builder: (context, state) => const OnboardingScreen()),
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(path: '/register', builder: (context, state) => const RegisterScreen()),
      GoRoute(path: '/forgot-password', builder: (context, state) => const ForgotPasswordScreen()),
      GoRoute(path: '/app-lock', builder: (context, state) => const AppLockScreen()),
      GoRoute(path: '/account-ready', builder: (context, state) => const AccountReadyScreen()),
      GoRoute(
        path: '/pin-setup',
        builder: (context, state) => PinSetupScreen(isChange: state.uri.queryParameters['change'] == 'true'),
      ),

      ShellRoute(
        builder: (context, state, child) => _AppShell(child: child),
        routes: [
          GoRoute(path: '/', builder: (context, state) => const DashboardScreen()),
          GoRoute(path: '/family', builder: (context, state) => const FamilyScreen()),
          GoRoute(path: '/cards', builder: (context, state) => const CardsScreen()),
          GoRoute(path: '/profile', builder: (context, state) => const ProfileScreen()),
          if (demoMode) ...[
            GoRoute(path: '/business', builder: (context, state) => const BusinessHome()),
            GoRoute(path: '/business/sales', builder: (context, state) => const SalesScreen()),
            GoRoute(path: '/business/stock', builder: (context, state) => const StockScreen()),
            GoRoute(path: '/business/more', builder: (context, state) => const BusinessMore()),
            GoRoute(path: '/agent', builder: (context, state) => const AgentHome()),
            GoRoute(path: '/agent/history', builder: (context, state) => const AgentHistory()),
            GoRoute(path: '/agent/earnings', builder: (context, state) => const AgentEarnings()),
            GoRoute(path: '/agent/more', builder: (context, state) => const AgentMore()),
          ],
        ],
      ),
      // Planned services on sample data. The live app has none of these.
      if (demoMode) ...[
        GoRoute(path: '/services', builder: (context, state) => const ServicesScreen()),
        GoRoute(path: '/business/charge', builder: (context, state) => const ChargeScreen()),
        GoRoute(path: '/do/:flow', redirect: (context, state) => flows.containsKey(state.pathParameters['flow']) ? null : '/', builder: (context, state) => FlowScreen(key: ValueKey(state.uri.path), flows[state.pathParameters['flow']]!)),
        GoRoute(path: '/more/:page', redirect: (context, state) => _previews.containsKey(state.pathParameters['page']) ? null : '/', builder: (context, state) => _previews[state.pathParameters['page']]!(context)),
      ],

      GoRoute(path: '/wallet', builder: (context, state) => const WalletListScreen()),

      GoRoute(
        path: '/wallet/:id',
        builder: (context, state) => WalletDetailScreen(walletId: state.pathParameters['id']!),
      ),
      GoRoute(
        path: '/add-money',
        builder: (context, state) => AddMoneyScreen(walletId: state.uri.queryParameters['walletId']),
      ),
      GoRoute(path: '/receive-money', builder: (context, state) => const ReceiveMoneyScreen()),
      GoRoute(
        path: '/send-money',
        builder: (context, state) => SendMoneyScreen(
          initialSourceWalletId: state.uri.queryParameters['from'],
          prefillDestinationWalletId: state.uri.queryParameters['to'],
        ),
      ),
      GoRoute(path: '/beneficiaries', builder: (context, state) => const BeneficiariesScreen()),
      GoRoute(path: '/transactions', builder: (context, state) => const TransactionHistoryScreen()),
      GoRoute(
        path: '/transactions/:id',
        builder: (context, state) => TransactionDetailScreen(paymentId: state.pathParameters['id']!),
      ),
      GoRoute(path: '/notifications', builder: (context, state) => const NotificationsScreen()),
      GoRoute(path: '/savings', builder: (context, state) => const SavingsScreen()),
      GoRoute(path: '/fx', builder: (context, state) => const FxScreen()),
      GoRoute(path: '/kyc', builder: (context, state) => const KycScreen()),
      GoRoute(path: '/security', builder: (context, state) => const SecuritySettingsScreen()),
      GoRoute(path: '/help', builder: (context, state) => const HelpSupportScreen()),
      GoRoute(
        path: '/merchants/pay',
        builder: (context, state) => MerchantPayScreen(initialReference: state.uri.queryParameters['ref']),
      ),
      GoRoute(path: '/scan', builder: (context, state) => const QrScannerScreen()),
      GoRoute(
        path: '/family/:familyId/members/:userId/limits',
        builder: (context, state) {
          final extra = state.extra as Map<String, dynamic>? ?? {};
          return SpendingLimitsScreen(
            familyId: state.pathParameters['familyId']!,
            userId: state.pathParameters['userId']!,
            memberLabel: extra['memberLabel'] as String? ?? 'member',
            currentDailyLimitMinor: extra['dailyLimitMinor'] as String?,
            currentMonthlyLimitMinor: extra['monthlyLimitMinor'] as String?,
          );
        },
      ),
      GoRoute(
        path: '/family/invitations/accept',
        redirect: (context, state) => '/family', // FamilyScreen's own "Have an invitation?" field takes the token
      ),
    ],
  );
});

/// Bridges Riverpod state changes (auth status, app-lock state) into
/// GoRouter's `Listenable`-based refresh mechanism, so `redirect` re-runs
/// the moment either changes — e.g. the instant a 401 flips
/// `AuthController` to `unauthenticated`, the router immediately redirects
/// to `/login` rather than waiting for the next manual navigation.
class _GoRouterRefreshNotifier extends ChangeNotifier {
  _GoRouterRefreshNotifier(Ref ref) {
    ref.listen(authControllerProvider, (_, __) => notifyListeners());
    ref.listen(appLockControllerProvider, (_, __) => notifyListeners());
  }
}

/// The bottom bar. The demo build adds two more sides of the app, for a shop
/// and for an agent, each with its own bar.
class _AppShell extends StatelessWidget {
  const _AppShell({required this.child});
  final Widget child;

  static const _personal = [('/', Icons.home_outlined, Icons.home_rounded, 'Home'), ('/family', Icons.family_restroom_outlined, Icons.family_restroom_rounded, 'Family'), ('/scan', Icons.qr_code_scanner_rounded, Icons.qr_code_scanner_rounded, 'Scan'), ('/cards', Icons.credit_card_outlined, Icons.credit_card_rounded, 'Cards'), ('/profile', Icons.person_outline_rounded, Icons.person_rounded, 'Me')];
  static const _business = [('/business', Icons.home_outlined, Icons.home_rounded, 'Home'), ('/business/sales', Icons.receipt_long_outlined, Icons.receipt_long_rounded, 'Sales'), ('/business/charge', Icons.qr_code_2_rounded, Icons.qr_code_2_rounded, 'Charge'), ('/business/stock', Icons.inventory_2_outlined, Icons.inventory_2_rounded, 'Stock'), ('/business/more', Icons.menu_rounded, Icons.menu_rounded, 'More')];
  static const _agent = [('/agent', Icons.home_outlined, Icons.home_rounded, 'Home'), ('/agent/history', Icons.people_outline_rounded, Icons.people_rounded, 'Customers'), ('/do/agent-in', Icons.add_rounded, Icons.add_rounded, 'Cash in'), ('/agent/earnings', Icons.bar_chart_rounded, Icons.bar_chart_rounded, 'Earnings'), ('/agent/more', Icons.menu_rounded, Icons.menu_rounded, 'More')];

  @override
  Widget build(BuildContext context) {
    final path = GoRouterState.of(context).uri.path;
    final tabs = path.startsWith('/business') ? _business : path.startsWith('/agent') ? _agent : _personal;
    return Scaffold(
      body: Column(children: [const ConnectivityBanner(), Expanded(child: child)]),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: BeelapayColors.surface200))),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 68,
            child: Row(children: [
              for (final (i, (to, icon, selected, label)) in tabs.indexed)
                Expanded(
                  child: Semantics(
                    button: true,
                    selected: path == to,
                    child: InkWell(
                      onTap: () => i == 2 ? context.push(to) : context.go(to),
                      child: i == 2
                          ? Center(child: Container(width: 54, height: 54, decoration: const BoxDecoration(color: indigo, shape: BoxShape.circle), child: Icon(icon, color: BeelapayColors.mint, size: 28, semanticLabel: label)))
                          : Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                              Icon(path == to ? selected : icon, color: path == to ? indigo : BeelapayColors.ink500),
                              const SizedBox(height: 3),
                              Text(label, style: TextStyle(fontSize: 12, fontWeight: path == to ? FontWeight.w800 : FontWeight.w600, color: path == to ? indigo : BeelapayColors.ink500)),
                            ]),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}
