import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/kit.dart';
import '../../../core/widgets/payment_line.dart';
import '../../../demo/demo_mode.dart';
import '../../../demo/demo_store.dart';
import '../../auth/application/auth_providers.dart';
import '../../family/application/family_providers.dart';
import '../../wallet/application/wallet_providers.dart';
import '../../payments/application/payments_providers.dart';
import '../../fx/application/fx_providers.dart';
import '../../services/services_screen.dart';

const _referenceCurrency = 'SSP'; // Home-market reference currency for the aggregated total below.

/// Screen 8 — Home dashboard. Implements every element the brief names
/// explicitly: total wallet balance, currency breakdown, quick actions,
/// recent transactions, family wallet information, account verification
/// status. The "total" is computed from real FX rates (`FxApi.fetchRate`),
/// never a naive sum of different currencies' minor units.
class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  List<Map<String, dynamic>> _wallets = [];
  final Map<String, Map<String, dynamic>> _balances = {};
  Map<String, dynamic>? _myFamily;
  List<Map<String, dynamic>> _recentPayments = [];
  BigInt? _totalMinorInReference;
  bool _loading = true;
  bool _hidden = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool quiet = false}) async {
    if (!quiet) setState(() => _loading = true);
    try {
      final walletApi = ref.read(walletApiProvider);
      final wallets = await walletApi.listWallets();
      final balances = <String, Map<String, dynamic>>{};
      for (final wallet in wallets) {
        balances[wallet['id'] as String] = await walletApi.getBalance(wallet['id'] as String);
      }

      // Real-rate aggregation into one reference-currency total (never a
      // naive cross-currency sum of minor units).
      BigInt total = BigInt.zero;
      for (final wallet in wallets) {
        final currency = wallet['currency'] as String;
        final availableMinor = BigInt.tryParse(balances[wallet['id']]?['availableMinor'] as String? ?? '0') ?? BigInt.zero;
        if (currency == _referenceCurrency) {
          total += availableMinor;
          continue;
        }
        try {
          final rateResult = await ref.read(fxApiProvider).fetchRate(currency, _referenceCurrency);
          final rate = double.tryParse(rateResult['rate'].toString()) ?? 0;
          total += BigInt.from((availableMinor.toDouble()) * rate);
        } catch (_) {
          // Rate unavailable for this currency pair right now — leave it
          // out of the aggregate rather than guessing; its own balance is
          // still shown in the currency breakdown below.
        }
      }

      final family = await ref.read(familyApiProvider).myFamily();
      List<Map<String, dynamic>> recentPayments = [];
      try {
        recentPayments = await ref.read(paymentsApiProvider).listPayments();
        recentPayments.sort((a, b) => (b['createdAt'] as String? ?? '').compareTo(a['createdAt'] as String? ?? ''));
        recentPayments = recentPayments.take(5).toList();
      } catch (_) {
        // Recent transactions are best-effort on the dashboard.
      }

      if (mounted) {
        setState(() {
          _wallets = wallets;
          _balances
            ..clear()
            ..addAll(balances);
          _myFamily = family;
          _recentPayments = recentPayments;
          _totalMinorInReference = total;
        });
      }
    } catch (_) {
      // Dashboard degrades gracefully to whatever loaded; per-page errors
      // surface in detail on Wallet/Family screens themselves.
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  /// The first page of an account that is new shows what is missing.
  Widget? _verifyBanner(String status) => status == 'approved'
      ? null
      : Banner2(
          icon: Icons.badge_outlined,
          title: status == 'not_submitted' ? 'Verify your identity' : 'We are checking your documents',
          text: 'It opens higher limits, cards and Anaya.',
          action: 'Open',
          onTap: () => context.push('/kyc'),
        );

  @override
  Widget build(BuildContext context) {
    if (demoMode) {
      ref.listen(demoStoreProvider, (_, __) => _load(quiet: true));
    }
    final profile = ref.watch(authControllerProvider).profile;
    final name = profile?['legalName'] as String? ?? 'there';
    final verify = _verifyBanner(profile?['kycStatus'] as String? ?? 'not_submitted');
    final unread = demoMode && ref.watch(demoStoreProvider).notifications.any((n) => n['readAt'] == null);

    return Scaffold(
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: EdgeInsets.zero,
          children: [
            Container(
              decoration: const BoxDecoration(color: indigo, borderRadius: BorderRadius.vertical(bottom: Radius.circular(28))),
              padding: EdgeInsets.fromLTRB(20, MediaQuery.paddingOf(context).top + 12, 20, 22),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    GestureDetector(onTap: () => context.go('/profile'), child: PersonDot(name, size: 42, onIndigo: true)),
                    const SizedBox(width: 12),
                    Expanded(child: Text('Hello, ${name.split(' ').first}', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700))),
                    if (demoMode) IconButton(tooltip: 'Ask BeelaPay', icon: const Icon(Icons.auto_awesome_outlined, color: Colors.white), onPressed: () => context.push('/more/assistant')),
                    IconButton(
                      tooltip: 'Notifications',
                      icon: Badge(isLabelVisible: unread, backgroundColor: BeelapayColors.mint, smallSize: 9, child: const Icon(Icons.notifications_none_rounded, color: Colors.white)),
                      onPressed: () => context.push('/notifications'),
                    ),
                  ]),
                  const SizedBox(height: 14),
                  Row(children: [
                    const Text('All your money', style: TextStyle(color: Color(0xFFD9D4F7))),
                    IconButton(
                      tooltip: _hidden ? 'Show amounts' : 'Hide amounts',
                      visualDensity: VisualDensity.compact,
                      icon: Icon(_hidden ? Icons.visibility_off_outlined : Icons.visibility_outlined, size: 19, color: const Color(0xFFD9D4F7)),
                      onPressed: () => setState(() => _hidden = !_hidden),
                    ),
                  ]),
                  FittedBox(
                    child: Text(
                      _loading && _wallets.isEmpty ? '…' : _shown(_totalMinorInReference, _referenceCurrency),
                      style: const TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w800, letterSpacing: -.8),
                    ),
                  ),
                  const SizedBox(height: 14),
                  SizedBox(
                    height: 74,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        for (final w in _wallets)
                          _WalletTile(
                            name: w['visibility'] == 'shared' ? 'Family' : w['label'] as String? ?? '${w['currency']} wallet',
                            amount: _shown(BigInt.tryParse(_balances[w['id']]?['availableMinor'] as String? ?? '0'), w['currency'] as String),
                            frozen: w['status'] == 'frozen',
                            onTap: () => context.push('/wallet/${w['id']}'),
                          ),
                        _WalletTile(name: 'Wallets', amount: 'See all', onTap: () => context.push('/wallet')),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  RoundActions([
                    (Icons.north_east_rounded, 'Send', () => context.push('/send-money')),
                    (Icons.south_west_rounded, 'Receive', () => context.push('/receive-money')),
                    (Icons.add_rounded, 'Add money', () => context.push('/add-money')),
                    (Icons.currency_exchange_rounded, 'Exchange', () => context.push('/fx')),
                  ]),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 18, 16, 28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (verify != null) ...[verify, const SizedBox(height: 18)],
                  Panel(padding: const EdgeInsets.fromLTRB(8, 18, 8, 16), children: [
                    ServiceGrid([
                      ...(demoMode
                          ? topServices
                          : const <Service>[
                              (Icons.credit_card_rounded, 'Cards', '/cards'),
                              (Icons.child_care_rounded, 'Anaya', '/savings'),
                              (Icons.family_restroom_rounded, 'Family', '/family'),
                              (Icons.people_outline_rounded, 'People', '/beneficiaries'),
                            ]),
                      if (demoMode) (Icons.grid_view_rounded, 'All services', '/services'),
                    ]),
                  ]),
                  if (demoMode) ...[
                    const Heading('Safe to spend this week'),
                    Panel(padding: const EdgeInsets.all(16), divided: false, children: [
                      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Expanded(child: Text(_hidden ? '•••••' : '62,000 SSP', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -.5))),
                        GestureDetector(onTap: () => context.push('/more/insights'), child: const Text('Money health', style: TextStyle(color: indigo, fontWeight: FontWeight.w700))),
                      ]),
                      const SizedBox(height: 10),
                      const Meter(.56),
                      const SizedBox(height: 8),
                      const Text('School fees, the water bill and Anaya’s savings are already set aside.', style: TextStyle(color: BeelapayColors.ink500, height: 1.4)),
                    ]),
                    const Heading('Coming up'),
                    Panel(children: [
                      Line(leading: const Glyph(Icons.school_outlined, size: 44), title: 'School fees, Anaya', note: 'Friday, 45,000 SSP', trailing: _PayPill(() => context.push('/do/school'))),
                      Line(leading: const Glyph(Icons.water_drop_outlined, size: 44), title: 'Water bill', note: '5 January, 18,400 SSP', trailing: _PayPill(() => context.push('/do/water'))),
                    ]),
                    const SizedBox(height: 18),
                    Banner2(icon: Icons.child_care_rounded, title: 'Anaya’s school fees are 40% saved', text: 'You have put away 180,000 of 450,000 SSP.', action: 'Add a little more', onTap: () => context.push('/savings')),
                    Heading('Send again', action: 'Everyone', onAction: () => context.push('/beneficiaries')),
                    SizedBox(
                      height: 84,
                      child: ListView(scrollDirection: Axis.horizontal, children: [
                        for (final b in ref.watch(demoStoreProvider).beneficiaries)
                          InkWell(
                            onTap: () => context.push('/send-money'),
                            child: SizedBox(width: 78, child: Column(children: [PersonDot('${b['label']}', size: 52), const SizedBox(height: 6), Text('${b['label']}'.split(' ').first, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))])),
                          ),
                      ]),
                    ),
                  ],
                  Heading('Family', action: 'Open', onAction: () => context.go('/family')),
                  Panel(children: [
                    if (_myFamily == null)
                      Line(leading: const Glyph(Icons.family_restroom_rounded, size: 44), title: 'Share a wallet with your family', note: 'You set the limits', chevron: true, onTap: () => context.go('/family'))
                    else
                      Line(leading: const Glyph(Icons.family_restroom_rounded, size: 44), title: '${(_myFamily!['family'] as Map?)?['name'] ?? 'Your family'}', note: (_myFamily!['myMembership'] as Map)['role'] == 'master' ? 'You look after this wallet' : 'You are a member', chevron: true, onTap: () => context.go('/family')),
                  ]),
                  Heading('Latest', action: 'See all', onAction: () => context.push('/transactions')),
                  Panel(children: [
                    if (_recentPayments.isEmpty) const Line(title: 'Nothing yet', note: 'Your payments will show here'),
                    for (final p in _recentPayments) PaymentLine(p, onTap: () => context.push('/transactions/${p['id']}')),
                  ]),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _shown(BigInt? minor, String currency) => _hidden ? '••••• $currency' : '${groupedMinor((minor ?? BigInt.zero).toInt())} $currency';
}

class _WalletTile extends StatelessWidget {
  const _WalletTile({required this.name, required this.amount, required this.onTap, this.frozen = false});
  final String name;
  final String amount;
  final VoidCallback onTap;
  final bool frozen;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(right: 10),
        child: Material(
          color: const Color(0xFF433895),
          borderRadius: BorderRadius.circular(16),
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                Text(frozen ? '$name, frozen' : name, style: const TextStyle(color: Color(0xFFD9D4F7), fontSize: 13)),
                const SizedBox(height: 2),
                Text(amount, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w800)),
              ]),
            ),
          ),
        ),
      );
}

class _PayPill extends StatelessWidget {
  const _PayPill(this.onTap);
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 18)), onPressed: onTap, child: const Text('Pay'));
}
