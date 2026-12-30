import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/network/network_exception.dart';
import '../../../core/utils/submission_guard.dart';
import '../application/wallet_providers.dart';

const _rails = [
  {'value': 'bank_ssipss', 'label': 'Bank account'},
  {'value': 'mobile_money_momo', 'label': 'Mobile money, MoMo'},
  {'value': 'mobile_money_mgurush', 'label': 'Mobile money, M-Gurush'},
];

/// Screen 11 — Add/Fund money. Calls the real `/wallets/:id/deposits`
/// endpoint (web/api/src/modules/payments/deposit.service.js) added this
/// phase specifically so this screen is never decorative. A deposit
/// resolves synchronously, so the result shown here (settled or failed) is
/// the backend's real, final answer — never an optimistic guess.
class AddMoneyScreen extends ConsumerStatefulWidget {
  const AddMoneyScreen({super.key, this.walletId});
  final String? walletId;

  @override
  ConsumerState<AddMoneyScreen> createState() => _AddMoneyScreenState();
}

class _AddMoneyScreenState extends ConsumerState<AddMoneyScreen> {
  List<Map<String, dynamic>> _wallets = [];
  String? _selectedWalletId;
  String _rail = _rails.first['value']!;
  final _amountController = TextEditingController();
  bool _loading = true;
  bool _submitting = false;
  String? _error;
  Map<String, dynamic>? _result;
  final _guard = SubmissionGuardNotifier();

  @override
  void initState() {
    super.initState();
    _selectedWalletId = widget.walletId;
    _load();
  }

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final wallets = await ref.read(walletApiProvider).listWallets();
      if (!mounted) return;
      setState(() {
        _wallets = wallets;
        _selectedWalletId ??= wallets.isNotEmpty ? wallets.first['id'] as String : null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _submit() async {
    final amountMajor = double.tryParse(_amountController.text);
    if (amountMajor == null || amountMajor <= 0 || _selectedWalletId == null) {
      setState(() => _error = 'Enter a valid amount.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
      _result = null;
    });
    try {
      await _guard.run(() async {
        final deposit = await ref.read(walletApiProvider).deposit(
              walletId: _selectedWalletId!,
              amountMinor: (amountMajor * 100).round().toString(),
              rail: _rail,
              idempotencyKey: _guard.idempotencyKey,
            );
        if (mounted) setState(() => _result = deposit);
      });
    } catch (error) {
      if (mounted) setState(() => _error = describeNetworkError(error).message);
    }
    if (mounted) setState(() => _submitting = false);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: LoadingView());

    final wallet = _wallets.where((w) => w['id'] == _selectedWalletId).cast<Map<String, dynamic>?>().firstOrNull;
    final settled = _result != null && _result!['status'] == 'settled';
    final failed = _result != null && _result!['status'] == 'failed';

    return Scaffold(
      appBar: AppBar(title: const Text('Add money')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_result != null) ...[
                SectionCard(
                  child: Column(
                    children: [
                      Icon(
                        settled ? Icons.check_circle_rounded : Icons.error_rounded,
                        color: settled ? BeelapayColors.success : BeelapayColors.danger,
                        size: 44,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        settled ? 'Funds added' : 'Deposit failed',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 6),
                      if (settled)
                        Text('Your ${wallet?['currency'] ?? ''} wallet has been credited.', textAlign: TextAlign.center)
                      else
                        Text(
                          (_result!['failureReason'] as String?) ?? 'Please try again.',
                          textAlign: TextAlign.center,
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
                PrimaryButton(label: 'Done', onPressed: () => context.pop()),
                if (failed) ...[
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: () => setState(() {
                      _result = null;
                      _guard.resetForNewAttempt();
                    }),
                    child: const Text('Try again'),
                  ),
                ],
              ] else ...[
                Text('Where from, and how much?', style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 6),
                const Text('It is in your wallet as soon as they confirm it.', style: TextStyle(color: BeelapayColors.ink500)),
                const SizedBox(height: 24),
                DropdownButtonFormField<String>(
                  value: _selectedWalletId,
                  decoration: const InputDecoration(labelText: 'To'),
                  items: _wallets
                      .map((w) => DropdownMenuItem(value: w['id'] as String, child: Text('${w['label'] ?? 'Wallet'}, ${w['currency']}')))
                      .toList(),
                  onChanged: (value) => setState(() => _selectedWalletId = value),
                ),
                const SizedBox(height: 16),
                DropdownButtonFormField<String>(
                  value: _rail,
                  decoration: const InputDecoration(labelText: 'From'),
                  items: _rails
                      .map((r) => DropdownMenuItem(value: r['value'], child: Text(r['label']!)))
                      .toList(),
                  onChanged: (value) => setState(() => _rail = value ?? _rail),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _amountController,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(labelText: 'Amount${wallet != null ? ' (${wallet['currency']})' : ''}'),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: const TextStyle(color: BeelapayColors.danger)),
                ],
                const SizedBox(height: 20),
                PrimaryButton(
                  label: 'Add money',
                  loading: _submitting,
                  onPressed: _selectedWalletId == null ? null : _submit,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

extension _FirstOrNull<T> on Iterable<T> {
  T? get firstOrNull => isEmpty ? null : first;
}
