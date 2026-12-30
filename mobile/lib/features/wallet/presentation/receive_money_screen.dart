import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../application/wallet_providers.dart';

/// Screen 14 — Receive money. Shows a real, scannable identifier for one
/// of the signed-in user's own wallets — `beelapay://wallet/<id>` — which
/// another Beelapay user can scan with the QR scanner (screen 21) or paste
/// into Send Money's "destination wallet ID" field (screen 12) to send a
/// real `wallet_transfer` payment. Not a decorative QR code: it is the
/// same deep link the router already resolves to `/wallet/:id`.
class ReceiveMoneyScreen extends ConsumerStatefulWidget {
  const ReceiveMoneyScreen({super.key});

  @override
  ConsumerState<ReceiveMoneyScreen> createState() => _ReceiveMoneyScreenState();
}

class _ReceiveMoneyScreenState extends ConsumerState<ReceiveMoneyScreen> {
  List<Map<String, dynamic>> _wallets = [];
  String? _selectedWalletId;
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final wallets = await ref.read(walletApiProvider).listWallets();
      if (mounted) {
        setState(() {
          _wallets = wallets;
          _selectedWalletId = wallets.isNotEmpty ? wallets.first['id'] as String : null;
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
    if (_wallets.isEmpty) {
      return Scaffold(
        appBar: AppBar(title: const Text('Receive money')),
        body: const EmptyState(icon: Icons.wallet_outlined, title: 'No wallets yet'),
      );
    }

    final wallet = _wallets.firstWhere((w) => w['id'] == _selectedWalletId, orElse: () => _wallets.first);
    final link = 'beelapay://wallet/${wallet['id']}';

    return Scaffold(
      appBar: AppBar(title: const Text('Receive money')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            children: [
              DropdownButtonFormField<String>(
                value: _selectedWalletId,
                decoration: const InputDecoration(labelText: 'Receive into'),
                items: _wallets
                    .map((w) => DropdownMenuItem(value: w['id'] as String, child: Text('${w['label'] ?? 'Wallet'}, ${w['currency']}')))
                    .toList(),
                onChanged: (value) => setState(() => _selectedWalletId = value),
              ),
              const SizedBox(height: 24),
              Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(BeelapayRadii.lg),
                  border: Border.all(color: BeelapayColors.ink300),
                ),
                child: QrImageView(data: link, size: 220, backgroundColor: Colors.white),
              ),
              const SizedBox(height: 20),
              Text('${wallet['currency']} wallet', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 4),
              const Text(
                'Ask the sender to scan this code, or share your wallet ID below.',
                textAlign: TextAlign.center,
                style: TextStyle(color: BeelapayColors.ink500),
              ),
              const SizedBox(height: 16),
              SectionCard(
                child: Row(
                  children: [
                    Expanded(
                      child: SelectableText(wallet['id'] as String, style: const TextStyle(fontFeatures: [FontFeature.tabularFigures()])),
                    ),
                    IconButton(
                      icon: const Icon(Icons.copy_rounded),
                      onPressed: () {
                        Clipboard.setData(ClipboardData(text: wallet['id'] as String));
                        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Wallet ID copied')));
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
