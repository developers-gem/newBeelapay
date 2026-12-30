import 'package:flutter/material.dart' hide Flow;
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme/beelapay_theme.dart';
import '../../core/widgets/beelapay_widgets.dart';
import '../../core/widgets/kit.dart';
import '../../core/widgets/pin_dots_input.dart';
import '../../demo/demo_store.dart';
import 'flows.dart';

/// Runs one [Flow]: fill in, check, PIN, receipt.
class FlowScreen extends ConsumerStatefulWidget {
  const FlowScreen(this.flow, {super.key});
  final Flow flow;

  @override
  ConsumerState<FlowScreen> createState() => _FlowScreenState();
}

class _FlowScreenState extends ConsumerState<FlowScreen> {
  Flow get f => widget.flow;
  int _step = 0;
  int _provider = 0;
  late int _offer = f.offers.length > 1 ? 1 : 0;
  late final _values = [for (final a in f.fields) TextEditingController(text: a.options.isEmpty ? a.initial : a.options.first)];
  late final _amount = TextEditingController(text: f.amounts.isEmpty ? '' : '${f.amounts[f.amounts.length > 1 ? 1 : 0]}');
  String? _error;
  Json? _receipt;

  @override
  void dispose() {
    for (final c in [..._values, _amount]) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _hasPrice => f.offers.isNotEmpty || f.amounts.isNotEmpty;
  int get _minor => (f.offers.isNotEmpty ? f.offers[_offer].price : int.tryParse(_amount.text) ?? 0) * 100;
  String get _wallet => f.currency == 'USD' ? 'w-usd' : 'w-ssp';
  String get _subject => [if (f.providers.isNotEmpty) f.providers[_provider], if (f.offers.isNotEmpty) f.offers[_offer].name].join(', ');

  void _check() {
    final store = ref.read(demoStoreProvider);
    final problem = _values.any((v) => v.text.trim().isEmpty)
        ? 'Fill in every box.'
        : _hasPrice && _minor <= 0
            ? 'Enter an amount.'
            : f.pays && _minor > store.balances[_wallet]!
                ? 'You have ${money(store.balances[_wallet]!, f.currency)} in this wallet. Add money or choose less.'
                : null;
    setState(() => _error = problem);
    if (problem == null) setState(() => _step = 1);
  }

  void _finish() {
    final store = ref.read(demoStoreProvider);
    if (f.pays) {
      _receipt = store.pay(type: f.type, title: _subject.isEmpty ? f.title : '${f.title}, $_subject', amountMinor: _minor, walletId: _wallet, inward: f.inward);
    } else {
      store.note(f.title);
    }
    setState(() => _step = 2);
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: _step != 1,
        onPopInvokedWithResult: (didPop, _) => didPop ? null : setState(() => _step = 0),
        child: switch (_step) { 0 => _form(), 1 => _review(), _ => _finished() },
      );

  Widget _form() => HeroPage(
        title: f.title,
        bottom: PrimaryButton(label: 'Continue', onPressed: _check),
        children: [
          Row(children: [
            Glyph(f.icon, size: 56),
            const SizedBox(width: 14),
            Expanded(child: Text(f.intro ?? 'From your ${f.currency == 'USD' ? 'dollar' : 'pound'} wallet, with no BeelaPay fee.', style: const TextStyle(height: 1.4, color: BeelapayColors.ink700))),
          ]),
          if (f.providers.isNotEmpty) ...[
            Heading(f.providersLabel),
            Pills(items: f.providers, index: _provider, onPick: (i) => setState(() => _provider = i)),
          ],
          if (f.fields.isNotEmpty) const SizedBox(height: 18),
          for (final (i, ask) in f.fields.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: ask.options.isEmpty
                  ? TextField(controller: _values[i], decoration: InputDecoration(labelText: ask.label))
                  : DropdownButtonFormField<String>(
                      value: _values[i].text,
                      decoration: InputDecoration(labelText: ask.label),
                      items: [for (final o in ask.options) DropdownMenuItem(value: o, child: Text(o))],
                      onChanged: (v) => setState(() => _values[i].text = v!),
                    ),
            ),
          if (f.found case (final who, final what))
            Panel(color: BeelapayColors.mint100, children: [Line(leading: const Icon(Icons.verified_rounded, color: BeelapayColors.mintInk), title: who, note: what)]),
          if (f.offers.isNotEmpty) ...[
            Heading(f.offersLabel),
            Panel(children: [
              for (final (i, o) in f.offers.indexed)
                Line(
                  onTap: () => setState(() => _offer = i),
                  leading: Icon(i == _offer ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: indigo),
                  title: o.name,
                  note: o.note,
                  value: money(o.price * 100, f.currency),
                ),
            ]),
          ],
          if (f.amounts.isNotEmpty) ...[
            Heading(f.amountLabel),
            TextField(
              controller: _amount,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              onChanged: (_) => setState(() {}),
              style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
              decoration: InputDecoration(suffixText: f.currency),
            ),
            const SizedBox(height: 10),
            Pills(items: [for (final a in f.amounts) groupedMinor(a * 100, decimals: false)], index: f.amounts.indexOf(int.tryParse(_amount.text) ?? -1), onPick: (i) => setState(() => _amount.text = '${f.amounts[i]}')),
          ],
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 14), child: Text(_error!, style: const TextStyle(color: BeelapayColors.danger, fontWeight: FontWeight.w600))),
        ],
      );

  Widget _review() => HeroPage(
        title: 'Check and confirm',
        hero: HeroFigure(label: f.title, figure: _hasPrice ? money(_minor, f.currency) : 'Ready to send', note: _subject.isEmpty ? null : _subject),
        children: [
          Panel(children: [
            if (f.providers.isNotEmpty) Line(title: f.providersLabel.replaceFirst('Choose a provider', 'Provider'), value: f.providers[_provider].split(',').first),
            for (final (i, ask) in f.fields.indexed) Line(title: ask.label, trailing: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 190), child: Text(_values[i].text, textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w700)))),
            if (f.pays) ...[
              Line(title: 'From', value: f.currency == 'USD' ? 'Dollar wallet' : 'Pound wallet'),
              const Line(title: 'BeelaPay fee', value: 'None', valueColor: BeelapayColors.mintInk),
            ],
          ]),
          const SizedBox(height: 26),
          const Text('Enter your PIN', textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
          const SizedBox(height: 4),
          const Text('In this demo, any four numbers work.', textAlign: TextAlign.center, style: TextStyle(color: BeelapayColors.ink500)),
          const SizedBox(height: 16),
          PinDotsInput(length: 4, onCompleted: (_) => _finish()),
        ],
      );

  Widget _finished() => Scaffold(
        backgroundColor: indigo,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Column(children: [
                const CircleAvatar(radius: 40, backgroundColor: BeelapayColors.mint, child: Icon(Icons.check_rounded, size: 48, color: BeelapayColors.indigo900)),
                const SizedBox(height: 18),
                Text(f.done, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 28, height: 1.15, fontWeight: FontWeight.w800, letterSpacing: -.5)),
                if (_hasPrice) Padding(padding: const EdgeInsets.only(top: 6), child: Text(money(_minor, f.currency), style: const TextStyle(color: BeelapayColors.mint, fontSize: 20, fontWeight: FontWeight.w700))),
                if (f.doneNote != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(f.doneNote!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, height: 1.4))),
                const SizedBox(height: 22),
                Panel(children: [
                  if (f.code case (final label, final code))
                    InkWell(
                      onTap: () {
                        Clipboard.setData(ClipboardData(text: code)).ignore();
                        say(context, 'Copied');
                      },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        child: Column(children: [
                          Text(label, style: const TextStyle(color: BeelapayColors.ink500)),
                          const SizedBox(height: 4),
                          Text(code, textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: .5, color: indigo)),
                        ]),
                      ),
                    ),
                  if (_subject.isNotEmpty) Line(title: 'For', trailing: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 210), child: Text(_subject, textAlign: TextAlign.end, style: const TextStyle(fontWeight: FontWeight.w700)))),
                  Line(title: 'When', value: 'Just now'),
                  Line(title: 'Receipt', value: '${_receipt?['receiptNumber'] ?? 'BP-240918'}'),
                ]),
                const SizedBox(height: 20),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: BeelapayColors.mint, foregroundColor: BeelapayColors.indigo900, minimumSize: const Size.fromHeight(52)),
                  onPressed: () => Navigator.of(context).maybePop(),
                  child: const Text('Done'),
                ),
                TextButton(onPressed: () => say(context, 'The receipt would open your share menu here.'), child: const Text('Share receipt', style: TextStyle(color: Colors.white))),
              ]),
            ),
          ),
        ),
      );
}
