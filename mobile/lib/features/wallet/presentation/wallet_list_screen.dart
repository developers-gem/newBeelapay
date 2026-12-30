import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../demo/demo_mode.dart';
import '../application/wallet_providers.dart';

const _activeCurrencies = ['SSP', 'USD'];

/// Wallet dashboard (Module M04). Mirrors
/// web/client/src/features/wallet/WalletListPage.jsx.
class WalletListScreen extends ConsumerStatefulWidget {
  const WalletListScreen({super.key});

  @override
  ConsumerState<WalletListScreen> createState() => _WalletListScreenState();
}

class _WalletListScreenState extends ConsumerState<WalletListScreen> {
  List<Map<String, dynamic>> _wallets = [];
  final Map<String, Map<String, dynamic>> _balances = {};
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final api = ref.read(walletApiProvider);
      final wallets = await api.listWallets();
      final balances = <String, Map<String, dynamic>>{};
      for (final wallet in wallets) {
        balances[wallet['id'] as String] = await api.getBalance(wallet['id'] as String);
      }
      if (mounted) {
        setState(() {
          _wallets = wallets;
          _balances
            ..clear()
            ..addAll(balances);
          _error = null;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _error = 'Could not load your wallets.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createWallet(String currency) async {
    try {
      await ref.read(walletApiProvider).createWallet(currency: currency);
      await _load();
    } catch (_) {
      if (mounted) setState(() => _error = 'Could not create that wallet (it may already exist).');
    }
  }

  Future<void> _activate(String id) async {
    await ref.read(walletApiProvider).activateWallet(id);
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final missing = _activeCurrencies.where((c) => !_wallets.any((w) => w['currency'] == c && w['visibility'] != 'shared')).toList();
    return HeroPage(
      title: 'Wallets',
      children: [
        if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(_error!, style: const TextStyle(color: BeelapayColors.danger))),
        if (_loading && _wallets.isEmpty) const SkeletonCardList(),
        for (final (i, wallet) in _wallets.indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              WalletGradientCard(
                currencyLabel: '${wallet['label'] ?? '${wallet['currency']} wallet'}${wallet['visibility'] == 'shared' ? ', shared' : ''}',
                amountDisplay: groupedMinor(num.tryParse('${_balances[wallet['id']]?['availableMinor']}') ?? 0),
                currency: '${wallet['currency']}',
                statusLabel: wallet['status'] == 'active' ? null : '${wallet['status']}',
                statusTone: toneForStatus('${wallet['status']}'),
                gradient: walletGradientForIndex(i),
                onTap: () => context.push('/wallet/${wallet['id']}'),
              ),
              if (wallet['status'] == 'pending') TextButton(onPressed: () => _activate(wallet['id'] as String), child: const Text('Activate this wallet')),
            ]),
          ),
        if (!_loading && missing.isNotEmpty) ...[
          const Heading('Open another wallet'),
          Panel(children: [
            for (final c in missing) Line(leading: const Glyph(Icons.add_rounded, size: 44), title: c == 'USD' ? 'US dollars' : 'South Sudanese pounds', note: c, chevron: true, onTap: () => _createWallet(c)),
          ]),
        ],
        if (demoMode) ...[
          const Heading('More currencies'),
          Panel(children: [
            for (final (name, code) in const [('Euro', 'EUR'), ('Ugandan shillings', 'UGX'), ('Kenyan shillings', 'KES')]) Line(leading: const Glyph(Icons.public_rounded, size: 44), title: name, note: code, value: 'Planned', valueColor: BeelapayColors.ink500),
          ]),
        ],
      ],
    );
  }
}
