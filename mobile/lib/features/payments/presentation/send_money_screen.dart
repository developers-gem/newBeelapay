import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../core/widgets/pin_dots_input.dart';
import '../../../core/utils/money_format.dart';
import '../../../core/network/network_exception.dart';
import '../../../core/utils/submission_guard.dart';
import '../../wallet/application/wallet_providers.dart';
import '../application/payments_providers.dart';

enum _Destination { ownWallet, beneficiary, external }

/// Screen 12 — Send money. A single, dedicated flow for every payment
/// type Module M07 supports (own-wallet transfer, saved-beneficiary
/// transfer, external payout), replacing the generic type dropdown that
/// used to live inside one long payments page. Never shows the payment as
/// succeeded until the backend has actually settled it — a `validated`
/// payment still requires the PIN-confirm step below before it is final.
class SendMoneyScreen extends ConsumerStatefulWidget {
  const SendMoneyScreen({super.key, this.initialSourceWalletId, this.prefillDestinationWalletId});
  final String? initialSourceWalletId;

  /// Pre-fills the "my wallet" destination field — set when this screen is
  /// reached from the QR scanner (screen 21) after scanning another
  /// user's `beelapay://wallet/<id>` receive-money code.
  final String? prefillDestinationWalletId;

  @override
  ConsumerState<SendMoneyScreen> createState() => _SendMoneyScreenState();
}

class _SendMoneyScreenState extends ConsumerState<SendMoneyScreen> {
  List<Map<String, dynamic>> _wallets = [];
  List<Map<String, dynamic>> _beneficiaries = [];
  bool _loading = true;
  String? _error;
  bool _submitting = false;

  String? _sourceWalletId;
  _Destination _destination = _Destination.beneficiary;
  final _ownWalletIdController = TextEditingController();
  String? _beneficiaryId;
  final _amountController = TextEditingController();
  final _memoController = TextEditingController();
  final _guard = SubmissionGuardNotifier();

  Map<String, dynamic>? _pendingPayment; // 'validated' — awaiting PIN confirm
  Map<String, dynamic>? _settledPayment;

  @override
  void initState() {
    super.initState();
    _sourceWalletId = widget.initialSourceWalletId;
    if (widget.prefillDestinationWalletId != null) {
      _destination = _Destination.ownWallet;
      _ownWalletIdController.text = widget.prefillDestinationWalletId!;
    }
    _load();
  }

  @override
  void dispose() {
    _ownWalletIdController.dispose();
    _amountController.dispose();
    _memoController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final results = await Future.wait([
        ref.read(walletApiProvider).listWallets(),
        ref.read(paymentsApiProvider).listBeneficiaries(),
      ]);
      if (!mounted) return;
      setState(() {
        _wallets = results[0];
        _beneficiaries = results[1];
        _sourceWalletId ??= _wallets.isNotEmpty ? _wallets.first['id'] as String : null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  List<Map<String, dynamic>> get _people => _beneficiaries.where((b) => (b['type'] == 'internal') == (_destination == _Destination.beneficiary)).toList();

  String get _paymentType => switch (_destination) {
        _Destination.ownWallet => 'wallet_transfer',
        _Destination.beneficiary => 'p2p_transfer',
        _Destination.external => 'external_payout',
      };

  Future<void> _submit() async {
    final amountMajor = double.tryParse(_amountController.text);
    if (amountMajor == null || amountMajor <= 0 || _sourceWalletId == null) {
      setState(() => _error = 'Enter a valid amount.');
      return;
    }
    if (_destination == _Destination.ownWallet && _ownWalletIdController.text.trim().isEmpty) {
      setState(() => _error = 'Choose or enter a wallet.');
      return;
    }
    if (_destination != _Destination.ownWallet && _beneficiaryId == null) {
      setState(() => _error = 'Choose who to send to.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final source = _wallets.firstWhere((w) => w['id'] == _sourceWalletId);
      final payment = await _guard.run(() => ref.read(paymentsApiProvider).initiatePayment(
            type: _paymentType,
            sourceWalletId: _sourceWalletId!,
            destinationWalletId: _destination == _Destination.ownWallet ? _ownWalletIdController.text.trim() : null,
            beneficiaryId: _destination != _Destination.ownWallet ? _beneficiaryId : null,
            amountMinor: (amountMajor * 100).round().toString(),
            currency: source['currency'] as String,
            memo: _memoController.text,
            idempotencyKey: _guard.idempotencyKey,
          ));
      if (mounted && payment != null) setState(() => _pendingPayment = payment);
    } catch (error) {
      setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _confirmWithPin(String pin) async {
    final paymentId = _pendingPayment!['id'] as String;
    setState(() => _error = null);
    try {
      final result = await ref.read(paymentsApiProvider).confirmPayment(paymentId, pin);
      if (mounted) {
        setState(() {
          _settledPayment = result;
          _pendingPayment = null;
        });
      }
    } catch (error) {
      setState(() => _error = describeNetworkError(error).message);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: LoadingView());

    if (_settledPayment != null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Send money')),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.check_circle_rounded, color: BeelapayColors.success, size: 56),
                const SizedBox(height: 16),
                Text(_settledPayment!['status'] == 'settled' ? 'Sent' : 'Payment ${'${_settledPayment!['status']}'.replaceAll('_', ' ')}', style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 24),
                PrimaryButton(label: 'Done', onPressed: () => context.go('/')),
              ],
            ),
          ),
        ),
      );
    }

    if (_pendingPayment != null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Confirm payment'),
          leading: IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => _pendingPayment = null)),
        ),
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const SizedBox(height: 16),
                Center(child: AmountText(
                  minorToText(_pendingPayment!['amountMinor'] as String?),
                  currency: _pendingPayment!['currency'] as String? ?? '',
                  style: Theme.of(context).textTheme.headlineMedium,
                )),
                if (paymentCostNote(_pendingPayment!) case final note?) ...[
                  const SizedBox(height: 8),
                  Text(note, textAlign: TextAlign.center),
                ],
                const SizedBox(height: 8),
                const Text('Enter your transaction PIN to send this payment.', textAlign: TextAlign.center),
                const SizedBox(height: 32),
                PinDotsInput(length: 4, onCompleted: _confirmWithPin),
                if (_error != null) ...[
                  const SizedBox(height: 16),
                  Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: BeelapayColors.danger)),
                ],
              ],
            ),
          ),
        ),
      );
    }

    final source = _wallets.where((w) => w['id'] == _sourceWalletId).firstOrNull;
    final ownWallets = _wallets.where((w) => w['id'] != _sourceWalletId && w['currency'] == source?['currency']).toList();
    return HeroPage(
      title: 'Send money',
      bottom: PrimaryButton(label: 'Continue', loading: _submitting, onPressed: _sourceWalletId == null ? null : _submit),
      children: [
        Pills(
          items: const ['BeelaPay', 'Bank or mobile money', 'My wallets'],
          index: const [_Destination.beneficiary, _Destination.external, _Destination.ownWallet].indexOf(_destination),
          onPick: (i) => setState(() {
            _destination = const [_Destination.beneficiary, _Destination.external, _Destination.ownWallet][i];
            _beneficiaryId = null;
          }),
        ),
        Heading('To', action: _destination == _Destination.ownWallet ? null : 'Add someone', onAction: () => context.push('/beneficiaries').then((_) => _load())),
        if (_destination == _Destination.ownWallet)
          Panel(children: [
            for (final w in ownWallets)
              Line(
                leading: const Glyph(Icons.account_balance_wallet_outlined, size: 44),
                title: '${w['label'] ?? '${w['currency']} wallet'}',
                note: w['visibility'] == 'shared' ? 'Shared family wallet' : 'Yours',
                trailing: Icon(_ownWalletIdController.text == w['id'] ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: indigo),
                onTap: () => setState(() => _ownWalletIdController.text = w['id'] as String),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: TextField(controller: _ownWalletIdController, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Or a wallet number')),
            ),
          ])
        else
          Panel(children: [
            if (_people.isEmpty) const Line(title: 'Nobody here yet', note: 'Add someone, and they stay in this list'),
            for (final b in _people)
              Line(
                leading: PersonDot('${b['label']}'),
                title: '${b['label'] ?? ''}',
                note: '${b['bankName'] ?? b['phone'] ?? b['accountRef'] ?? ''}',
                trailing: Icon(_beneficiaryId == b['id'] ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: indigo),
                onTap: () => setState(() => _beneficiaryId = b['id'] as String),
              ),
          ]),
        const Heading('Amount'),
        TextField(
          controller: _amountController,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
          decoration: InputDecoration(hintText: '0', suffixText: '${source?['currency'] ?? ''}'),
        ),
        const SizedBox(height: 14),
        DropdownButtonFormField<String>(
          value: _sourceWalletId,
          decoration: const InputDecoration(labelText: 'From'),
          items: [for (final w in _wallets) DropdownMenuItem(value: w['id'] as String, child: Text('${w['label'] ?? 'Wallet'}, ${w['currency']}'))],
          onChanged: (value) => setState(() => _sourceWalletId = value),
        ),
        const SizedBox(height: 14),
        TextField(controller: _memoController, decoration: const InputDecoration(labelText: 'What is it for? (optional)')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 14), child: Text(_error!, style: const TextStyle(color: BeelapayColors.danger, fontWeight: FontWeight.w600))),
      ],
    );
  }
}
