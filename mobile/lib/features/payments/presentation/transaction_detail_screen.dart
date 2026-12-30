import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/utils/money_format.dart';
import '../application/payments_providers.dart';

/// Screen 16 — Transaction details. Reads the real `/payments/:id` record
/// and, once settled, its receipt — never fabricated from the list view's
/// summary row.
class TransactionDetailScreen extends ConsumerStatefulWidget {
  const TransactionDetailScreen({super.key, required this.paymentId});
  final String paymentId;

  @override
  ConsumerState<TransactionDetailScreen> createState() => _TransactionDetailScreenState();
}

class _TransactionDetailScreenState extends ConsumerState<TransactionDetailScreen> {
  Map<String, dynamic>? _payment;
  Map<String, dynamic>? _receipt;
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = ref.read(paymentsApiProvider);
      final payment = await api.getPayment(widget.paymentId);
      Map<String, dynamic>? receipt;
      if (payment['status'] == 'settled') {
        try {
          receipt = await api.getReceipt(widget.paymentId);
        } catch (_) {
          // Receipt not available yet — the payment details still render.
        }
      }
      if (mounted) {
        setState(() {
          _payment = payment;
          _receipt = receipt;
        });
      }
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: LoadingView());
    if (_error != null) return Scaffold(body: ErrorRetryView(error: _error!, onRetry: _load));

    final p = _payment!;
    return Scaffold(
      appBar: AppBar(title: const Text('Transaction details')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Center(
              child: Column(
                children: [
                  AmountText(
                    minorToText(p['amountMinor'] as String?),
                    currency: p['currency'] as String? ?? '',
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 8),
                  StatusChip(label: p['status'] as String? ?? '', tone: toneForStatus(p['status'] as String? ?? '')),
                ],
              ),
            ),
            const SizedBox(height: 24),
            SectionCard(
              child: Column(
                children: [
                  _DetailRow('Type', (p['type'] as String? ?? '').replaceAll('_', ' ')),
                  _DetailRow('Sent through', {'internal': 'BeelaPay', 'bank_ssipss': 'Bank'}[p['rail']] ?? 'Mobile money'),
                  _DetailRow('Reference', p['reference'] as String? ?? p['id'] as String? ?? ''),
                  _DetailRow('Date', (p['createdAt'] as String? ?? '').replaceFirst('T', ' ').split('.').first),
                  if (p['memo'] != null && (p['memo'] as String).isNotEmpty) _DetailRow('Memo', p['memo'] as String),
                  if (_receipt != null) ...[
                    _DetailRow('Receipt number', _receipt!['receiptNumber'] as String? ?? ''),
                    _DetailRow('Fee', '${minorToText(receiptFeeMinor(_receipt!))} ${p['currency']}'),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow(this.label, this.value);
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 120, child: Text(label, style: const TextStyle(color: BeelapayColors.ink500))),
          Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w600))),
        ],
      ),
    );
  }
}
