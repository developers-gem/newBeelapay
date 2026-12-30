import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../core/widgets/payment_line.dart';
import '../application/wallet_providers.dart';

/// Wallet details & transaction history (Modules M04/M05). Mirrors
/// web/client/src/features/wallet/WalletDetailPage.jsx.
class WalletDetailScreen extends ConsumerStatefulWidget {
  const WalletDetailScreen({super.key, required this.walletId});

  final String walletId;

  @override
  ConsumerState<WalletDetailScreen> createState() => _WalletDetailScreenState();
}

class _WalletDetailScreenState extends ConsumerState<WalletDetailScreen> {
  Map<String, dynamic>? _wallet;
  Map<String, dynamic>? _balance;
  List<Map<String, dynamic>> _history = [];
  bool _loading = true;
  String? _message;

  final _freezeReasonController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _freezeReasonController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final api = ref.read(walletApiProvider);
      final results = await Future.wait([
        api.getWallet(widget.walletId),
        api.getBalance(widget.walletId),
        api.getHistory(widget.walletId),
      ]);
      if (mounted) {
        setState(() {
          _wallet = results[0] as Map<String, dynamic>;
          _balance = results[1] as Map<String, dynamic>;
          _history = results[2] as List<Map<String, dynamic>>;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _message = 'Could not load this wallet.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _freeze() async {
    try {
      await ref.read(walletApiProvider).freezeWallet(widget.walletId, reason: _freezeReasonController.text);
      _freezeReasonController.clear();
      await _load();
    } catch (_) {
      setState(() => _message = 'Could not freeze this wallet.');
    }
  }

  Future<void> _unfreeze() async {
    try {
      await ref.read(walletApiProvider).unfreezeWallet(widget.walletId);
      await _load();
    } catch (_) {
      setState(() => _message = 'Could not unfreeze this wallet.');
    }
  }

  Future<void> _askFreeze() async {
    final go = await openSheet<bool>(context, 'Freeze this wallet?', [
      const Text('No money can leave it until you turn it back on.', style: TextStyle(height: 1.4)),
      const SizedBox(height: 14),
      TextField(controller: _freezeReasonController, decoration: const InputDecoration(labelText: 'Why?')),
      const SizedBox(height: 16),
      Builder(builder: (context) => PrimaryButton(label: 'Freeze', onPressed: () => Navigator.pop(context, true))),
    ]);
    if (go == true) await _freeze();
  }

  @override
  Widget build(BuildContext context) {
    if (_wallet == null) {
      return Scaffold(appBar: AppBar(), body: Center(child: _loading ? const CircularProgressIndicator() : Text(_message ?? '')));
    }
    final wallet = _wallet!;
    final active = wallet['status'] == 'active';
    final held = num.tryParse('${_balance?['heldMinor']}') ?? 0;
    final pending = num.tryParse('${_balance?['pendingMinor']}') ?? 0;
    return HeroPage(
      title: '${wallet['label'] ?? '${wallet['currency']} wallet'}',
      hero: Column(children: [
        HeroFigure(label: 'Ready to use', figure: '${groupedMinor(num.tryParse('${_balance?['availableMinor']}') ?? 0)} ${wallet['currency']}', note: active ? null : 'This wallet is ${wallet['status']}'),
        const SizedBox(height: 16),
        RoundActions([
          (Icons.add_rounded, 'Add money', () => context.push('/add-money?walletId=${widget.walletId}').then((_) => _load())),
          (Icons.north_east_rounded, 'Send', () => context.push('/send-money?from=${widget.walletId}').then((_) => _load())),
          (Icons.currency_exchange_rounded, 'Exchange', () => context.push('/fx').then((_) => _load())),
        ]),
      ]),
      children: [
        if (_message != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: Text(_message!, style: const TextStyle(color: BeelapayColors.danger, fontWeight: FontWeight.w600))),
        if (held > 0 || pending > 0)
          Panel(children: [
            if (held > 0) Line(title: 'Held for a payment', value: money(held, '${wallet['currency']}')),
            if (pending > 0) Line(title: 'On its way in', value: money(pending, '${wallet['currency']}')),
          ]),
        const Heading('What happened', top: 0),
        Panel(children: [
          if (_history.isEmpty) const Line(title: 'Nothing yet', note: 'Money in and out of this wallet will show here'),
          for (final entry in _history) PaymentLine({...entry, 'currency': entry['currency'] ?? wallet['currency']}),
        ]),
        const Heading('Safety'),
        Panel(children: [
          if (active) Line(leading: const Glyph(Icons.ac_unit_rounded, size: 44), title: 'Freeze this wallet', note: 'If your phone is lost or something looks wrong', chevron: true, onTap: _askFreeze),
          if (wallet['status'] == 'frozen' && wallet['frozenBy'] == 'customer') Line(leading: const Glyph(Icons.lock_open_rounded, size: 44), title: 'Unfreeze this wallet', chevron: true, onTap: _unfreeze),
          if (wallet['status'] == 'frozen' && wallet['frozenBy'] != 'customer') const Line(title: 'Frozen by BeelaPay', note: 'Please contact support.'),
          if (wallet['status'] == 'pending') const Line(title: 'Not active yet', note: 'Activate it from the list of wallets.'),
        ]),
      ],
    );
  }
}
