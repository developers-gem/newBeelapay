import 'dart:convert';

import 'package:flutter/material.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../demo/demo_mode.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:uuid/uuid.dart';

import '../../../core/utils/money_format.dart';
import '../../payments/application/payments_providers.dart';
import '../../wallet/application/wallet_providers.dart';
import '../application/merchants_providers.dart';

/// Merchant QR scanning + payment confirmation (Module M08 brief: "MOBILE:
/// Implement merchant QR scanning and payment confirmation"). Three steps:
/// 1. Scan the merchant's QR (or type the reference printed under it, for
///    low-connectivity/low-light fallback — the same `reference` a USSD
///    customer would type).
/// 2. Resolve it (`/pay/resolve`) and show "Pay <business> <amount>" before
///    asking for anything sensitive.
/// 3. Confirm with the transaction PIN — the actual money movement goes
///    through the same `initiatePayment`/`confirmPayment` calls as every
///    other payment type (`type: 'merchant_payment'`), never a separate
///    QR-specific money-moving path.
class MerchantPayScreen extends ConsumerStatefulWidget {
  const MerchantPayScreen({super.key, this.initialReference});

  /// When set (reached via a `beelapay://pay?ref=...` deep link or the
  /// shared QR scanner screen), resolves straight to the confirm step
  /// instead of showing the in-screen scanner again.
  final String? initialReference;

  @override
  ConsumerState<MerchantPayScreen> createState() => _MerchantPayScreenState();
}

enum _Step { scan, confirm, done }

class _MerchantPayScreenState extends ConsumerState<MerchantPayScreen> {
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _referenceController = TextEditingController();
  final TextEditingController _amountController = TextEditingController();
  final TextEditingController _pinController = TextEditingController();

  _Step _step = _Step.scan;
  Map<String, dynamic>? _resolved;
  String _oneTimeFeeMinor = '0';
  bool _busy = false;
  String? _message;
  Map<String, dynamic>? _settledPayment;

  @override
  void initState() {
    super.initState();
    final reference = widget.initialReference;
    if (reference != null && reference.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _resolve(reference: reference));
    }
  }

  @override
  void dispose() {
    _scannerController.dispose();
    _referenceController.dispose();
    _amountController.dispose();
    _pinController.dispose();
    super.dispose();
  }

  /// A scanned QR encodes the JSON payload `qrPayment.service.js#getPaymentRequestQrImage`
  /// builds: `{v, type, merchantId, merchantName, reference, requestId, currency, amountMinor, exp}`.
  /// Only `requestId`/`reference` are actually needed here — everything
  /// else is re-fetched (and re-validated server-side) via `/pay/resolve`,
  /// so a tampered or stale QR image can never show a wrong amount.
  Future<void> _onDetect(BarcodeCapture capture) async {
    if (_busy || _step != _Step.scan) return;
    final raw = capture.barcodes.firstOrNull?.rawValue;
    if (raw == null) return;

    String? requestId;
    String? reference;
    try {
      final payload = jsonDecode(raw) as Map<String, dynamic>;
      requestId = payload['requestId'] as String?;
      reference = payload['reference'] as String?;
    } catch (_) {
      // Not JSON — treat the raw scanned text as a typed reference.
      reference = raw.trim();
    }
    if (requestId == null && (reference == null || reference.isEmpty)) return;
    await _resolve(requestId: requestId, reference: reference);
  }

  Future<void> _resolveTyped() async {
    final reference = _referenceController.text.trim();
    if (reference.isEmpty) return;
    await _resolve(reference: reference);
  }

  Future<void> _resolve({String? requestId, String? reference}) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final resolved = await ref.read(merchantsApiProvider).resolvePaymentRequest(requestId: requestId, reference: reference);
      if (resolved['payable'] != true) {
        setState(() => _message = 'This payment request is "${resolved['status']}" and can no longer be paid.');
        return;
      }
      final oneTimeFeeMinor = await ref.read(paymentsApiProvider).getOneTimeFeeMinor(resolved['currency'] as String);
      setState(() {
        _resolved = resolved;
        _oneTimeFeeMinor = oneTimeFeeMinor;
        _step = _Step.confirm;
      });
    } catch (_) {
      setState(() => _message = 'Could not open that payment request. Check the code and your connection, then try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmAndPay() async {
    final resolved = _resolved;
    if (resolved == null) return;
    final wallets = await ref.read(walletApiProvider).listWallets();
    final currency = resolved['currency'] as String;
    final sourceWallet = wallets.firstWhere(
      (w) => w['currency'] == currency && w['ownerType'] == 'user',
      orElse: () => <String, dynamic>{},
    );
    if (sourceWallet.isEmpty) {
      setState(() => _message = 'You have no $currency wallet to pay from.');
      return;
    }

    final fixedAmountMinor = resolved['amountMinor'] as String?;
    String? amountMinor = fixedAmountMinor;
    if (amountMinor == null) {
      final amountMajor = double.tryParse(_amountController.text);
      if (amountMajor == null) {
        setState(() => _message = 'Enter an amount to pay.');
        return;
      }
      amountMinor = (amountMajor * 100).round().toString();
    }
    final pin = _pinController.text;
    if (pin.isEmpty) {
      setState(() => _message = 'Enter your transaction PIN to confirm.');
      return;
    }

    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final payment = await ref.read(paymentsApiProvider).initiatePayment(
            type: 'merchant_payment',
            sourceWalletId: sourceWallet['id'] as String,
            merchantPaymentRequestId: resolved['id'] as String,
            amountMinor: amountMinor,
            currency: currency,
            idempotencyKey: const Uuid().v4(),
          );
      final confirmed = await ref.read(paymentsApiProvider).confirmPayment(payment['id'] as String, pin);
      setState(() {
        _settledPayment = confirmed;
        _step = _Step.done;
      });
    } catch (_) {
      setState(() => _message = 'The payment did not go through. Check your PIN and try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _reset() {
    setState(() {
      _step = _Step.scan;
      _resolved = null;
      _settledPayment = null;
      _message = null;
      _referenceController.clear();
      _amountController.clear();
      _pinController.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Pay a merchant')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_message != null) ...[
              Text(_message!, style: const TextStyle(color: Colors.redAccent)),
              const SizedBox(height: 12),
            ],
            Expanded(child: _buildStep(context)),
          ],
        ),
      ),
    );
  }

  Widget _buildStep(BuildContext context) {
    switch (_step) {
      case _Step.scan:
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: demoMode ? const ColoredBox(color: BeelapayColors.indigo950, child: Center(child: Icon(Icons.qr_code_scanner_rounded, size: 72, color: BeelapayColors.mint))) : MobileScanner(controller: _scannerController, onDetect: _onDetect),
              ),
            ),
            const SizedBox(height: 16),
            const Text('Or type the payment reference printed under the QR code:'),
            const SizedBox(height: 8),
            TextField(
              controller: _referenceController,
              textCapitalization: TextCapitalization.characters,
              decoration: const InputDecoration(labelText: 'Payment reference (e.g. BPQ-XXXXXXXXXXXX)'),
            ),
            const SizedBox(height: 8),
            FilledButton(onPressed: _busy ? null : _resolveTyped, child: const Text('Continue')),
          ],
        );

      case _Step.confirm:
        final resolved = _resolved!;
        final fixedAmountMinor = resolved['amountMinor'] as String?;
        return ListView(
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Pay ${resolved['merchantName']}', style: Theme.of(context).textTheme.titleLarge),
                    const SizedBox(height: 4),
                    Text('Reference ${resolved['reference']}', style: Theme.of(context).textTheme.bodySmall),
                    if (fixedAmountMinor != null) ...[
                      const SizedBox(height: 12),
                      Text(
                        '${minorToText(fixedAmountMinor)} ${resolved['currency']}',
                        style: Theme.of(context).textTheme.headlineMedium,
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),
            if (fixedAmountMinor == null)
              TextField(
                controller: _amountController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: 'Amount (${resolved['currency']})'),
              ),
            TextField(
              controller: _pinController,
              obscureText: true,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Transaction PIN'),
            ),
            const SizedBox(height: 16),
            if (_oneTimeFeeMinor != '0') ...[
              Text(
                'This is your first payment, so a one-time fee of ${minorToText(_oneTimeFeeMinor)} '
                '${resolved['currency']} is added to the amount. You won’t pay this fee again.',
              ),
              const SizedBox(height: 16),
            ],
            FilledButton(onPressed: _busy ? null : _confirmAndPay, child: const Text('Confirm and pay')),
            TextButton(onPressed: _busy ? null : _reset, child: const Text('Cancel')),
          ],
        );

      case _Step.done:
        final payment = _settledPayment!;
        final paid = payment['status'] == 'settled';
        return Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(paid ? Icons.check_circle : Icons.info, size: 64, color: paid ? Colors.green : Colors.amber),
            const SizedBox(height: 16),
            Text(
              paid ? 'Payment successful' : 'Payment ${payment['status']}',
              style: Theme.of(context).textTheme.titleLarge,
              textAlign: TextAlign.center,
            ),
            if (paid) ...[
              const SizedBox(height: 8),
              Text('Receipt ${payment['receiptNumber']}', textAlign: TextAlign.center),
            ],
            const SizedBox(height: 24),
            FilledButton(onPressed: _reset, child: const Text('Pay another merchant')),
          ],
        );
    }
  }
}

extension on List<Barcode> {
  Barcode? get firstOrNull => isEmpty ? null : first;
}
