import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/utils/money_format.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../wallet/application/wallet_providers.dart';
import '../application/fx_providers.dart';

/// Currency conversion (Module M06): quote to lock to convert. Mirrors
/// web/client/src/features/fx/FxPage.jsx.
class FxScreen extends ConsumerStatefulWidget {
  const FxScreen({super.key});

  @override
  ConsumerState<FxScreen> createState() => _FxScreenState();
}

class _FxScreenState extends ConsumerState<FxScreen> {
  String _sourceCurrency = 'SSP';
  String _targetCurrency = 'USD';
  final _amountController = TextEditingController();
  Map<String, dynamic>? _quote;
  List<Map<String, dynamic>> _wallets = [];
  String? _sourceWalletId;
  String? _targetWalletId;
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _loadWallets();
  }

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  Future<void> _loadWallets() async {
    final wallets = await ref.read(walletApiProvider).listWallets();
    if (mounted) setState(() => _wallets = wallets);
  }

  List<Map<String, dynamic>> _walletsFor(String currency) =>
      _wallets.where((w) => w['currency'] == currency).toList();

  Future<void> _getQuote() async {
    final amountMajor = double.tryParse(_amountController.text);
    if (amountMajor == null) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final quote = await ref.read(fxApiProvider).createQuote(
            sourceCurrency: _sourceCurrency,
            targetCurrency: _targetCurrency,
            sourceAmountMinor: (amountMajor * 100).round().toString(),
          );
      setState(() {
        _quote = quote;
        // Most people have one wallet in each currency.
        _sourceWalletId = _walletsFor(_sourceCurrency).firstOrNull?['id'] as String?;
        _targetWalletId = _walletsFor(_targetCurrency).firstOrNull?['id'] as String?;
      });
    } catch (_) {
      setState(() => _message = 'Could not get a rate. Check the amount and try again.');
    } finally {
      setState(() => _busy = false);
    }
  }

  Future<void> _lock() async {
    if (_quote == null) return;
    try {
      final quote = await ref.read(fxApiProvider).lockQuote(_quote!['id'] as String);
      setState(() => _quote = quote);
    } catch (_) {
      setState(() => _message = 'Could not lock this quote (it may have expired).');
    }
  }

  Future<void> _convert() async {
    if (_quote == null || _sourceWalletId == null || _targetWalletId == null) return;
    setState(() => _busy = true);
    try {
      final result = await ref.read(fxApiProvider).convertQuote(
            _quote!['id'] as String,
            sourceWalletId: _sourceWalletId!,
            targetWalletId: _targetWalletId!,
            idempotencyKey: const Uuid().v4(),
          );
      setState(() {
        _quote = result['quote'] as Map<String, dynamic>;
        _message = 'Conversion complete.';
      });
    } catch (_) {
      setState(() => _message = 'Conversion failed.');
    } finally {
      setState(() => _busy = false);
    }
  }

  Widget _walletPicker(String label, String currency, String? value, ValueChanged<String?> onChanged) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: DropdownButtonFormField<String>(
          value: value,
          decoration: InputDecoration(labelText: label),
          items: [for (final w in _walletsFor(currency)) DropdownMenuItem(value: w['id'] as String, child: Text('${w['label'] ?? '$currency wallet'}'))],
          onChanged: onChanged,
        ),
      );

  @override
  Widget build(BuildContext context) {
    final quote = _quote;
    return HeroPage(
      title: 'Exchange',
      children: [
        TextField(
          controller: _amountController,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
          decoration: InputDecoration(labelText: 'You give', hintText: '0', suffixText: _sourceCurrency),
        ),
        const SizedBox(height: 10),
        Center(
          child: IconButton.filled(
            tooltip: 'Swap the currencies',
            style: IconButton.styleFrom(backgroundColor: BeelapayColors.mint, foregroundColor: BeelapayColors.indigo900),
            icon: const Icon(Icons.swap_vert_rounded),
            onPressed: () => setState(() {
              final from = _sourceCurrency;
              _sourceCurrency = _targetCurrency;
              _targetCurrency = from;
              _quote = null;
              _sourceWalletId = _targetWalletId = null;
            }),
          ),
        ),
        const SizedBox(height: 10),
        InputDecorator(
          decoration: const InputDecoration(labelText: 'You get'),
          child: Text(quote == null ? _targetCurrency : '${minorToText(quote['targetAmountMinor'] as String?)} ${quote['targetCurrency']}', style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
        ),
        const SizedBox(height: 16),
        if (_message != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: Text(_message!, style: const TextStyle(fontWeight: FontWeight.w600))),
        if (quote == null)
          PrimaryButton(label: 'See the rate', loading: _busy, onPressed: _getQuote)
        else ...[
          Panel(children: [
            Line(title: 'Rate, all included', value: '${quote['effectiveRate']}'),
            Line(title: 'Fee', value: quote['feeMinor'] == '0' ? 'None' : '${minorToText(quote['feeMinor'] as String?)} ${quote['sourceCurrency']}'),
            _walletPicker('From', quote['sourceCurrency'] as String, _sourceWalletId, (v) => setState(() => _sourceWalletId = v)),
            _walletPicker('To', quote['targetCurrency'] as String, _targetWalletId, (v) => setState(() => _targetWalletId = v)),
          ]),
          const SizedBox(height: 14),
          PrimaryButton(label: 'Exchange now', loading: _busy, onPressed: _sourceWalletId == null || _targetWalletId == null || quote['status'] == 'consumed' ? null : _convert),
          if (quote['status'] == 'active') TextButton(onPressed: _lock, child: const Text('Hold this rate while I decide')),
          TextButton(onPressed: () => setState(() => _quote = null), child: const Text('Change the amount')),
        ],
      ],
    );
  }
}
