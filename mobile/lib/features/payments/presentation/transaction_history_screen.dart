import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../core/widgets/payment_line.dart';
import '../application/payments_providers.dart';

/// Screen 15 — Transaction history. Every payment the signed-in user has
/// initiated or received, from the real `/payments` list (Module M07).
class TransactionHistoryScreen extends ConsumerStatefulWidget {
  const TransactionHistoryScreen({super.key});

  @override
  ConsumerState<TransactionHistoryScreen> createState() => _TransactionHistoryScreenState();
}

class _TransactionHistoryScreenState extends ConsumerState<TransactionHistoryScreen> {
  List<Map<String, dynamic>> _payments = [];
  bool _loading = true;
  Object? _error;
  String _find = '';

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
      final payments = await ref.read(paymentsApiProvider).listPayments();
      payments.sort((a, b) => (b['createdAt'] as String? ?? '').compareTo(a['createdAt'] as String? ?? ''));
      if (mounted) setState(() => _payments = payments);
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Payments')),
      body: _loading
          ? const LoadingView()
          : _error != null
              ? ErrorRetryView(error: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: _payments.isEmpty
                      ? ListView(
                          children: const [
                            EmptyState(icon: Icons.receipt_long_outlined, title: 'No transactions yet'),
                          ],
                        )
                      : ListView(padding: const EdgeInsets.all(16), children: [
                          TextField(onChanged: (v) => setState(() => _find = v.toLowerCase()), decoration: const InputDecoration(prefixIcon: Icon(Icons.search_rounded), hintText: 'Search a name or type')),
                          const SizedBox(height: 14),
                          Panel(children: [
                            for (final p in _payments)
                              if (paymentName(p).toLowerCase().contains(_find)) PaymentLine(p, onTap: () => context.push('/transactions/${p['id']}')),
                          ]),
                        ]),
                ),
    );
  }
}
