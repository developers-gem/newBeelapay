import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/network_exception.dart';
import '../../../core/utils/money_format.dart';
import '../../../core/widgets/action_sheet.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../application/cards_providers.dart';
import 'bank_card_view.dart';

String? _amount(String value) => majorToMinor(value) == null ? 'Enter an amount, such as 500 or 500.50.' : null;

/// The four BeelaPay Cards. Mirrors web/client/src/features/cards/CardsPage.jsx.
class CardsScreen extends ConsumerWidget {
  const CardsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cards = ref.watch(cardsProvider);
    final products = ref.watch(cardProductsProvider);
    void reload() {
      ref.invalidate(cardsProvider);
      ref.invalidate(cardProductsProvider);
    }

    final Widget body;
    if (cards.hasError || products.hasError) {
      body = ErrorRetryView(error: cards.error ?? products.error!, onRetry: reload);
    } else if (!cards.hasValue || !products.hasValue) {
      body = const Padding(padding: EdgeInsets.all(20), child: SkeletonCardList());
    } else {
      final open = cards.requireValue.where((c) => c['status'] != 'closed').toList();
      final data = products.requireValue;
      final headings = Theme.of(context).textTheme.titleMedium;
      body = RefreshIndicator(
        onRefresh: () async => reload(),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (data['sandbox'] == true)
              const Text('Test cards only. They work inside BeelaPay’s sandbox and can’t be used in shops until a card issuer is connected.'),
            if (open.isNotEmpty) ...[
              const SizedBox(height: 20),
              Text('Your cards', style: headings),
              for (final card in open) ...[const SizedBox(height: 12), _CardPanel(card: card, onChanged: reload)],
            ],
            const SizedBox(height: 28),
            Text('Order a card', style: headings),
            if (data['identityVerified'] != true)
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(onPressed: () => context.push('/kyc'), child: const Text('Verify your identity first')),
              ),
            for (final product in List<Map<String, dynamic>>.from(data['products'] as List)) ...[
              const SizedBox(height: 16),
              _ProductTile(
                product: product,
                identityVerified: data['identityVerified'] == true,
                oneTimeFeeMinor: Map<String, dynamic>.from(data['oneTimeFeeMinor'] as Map),
                priceMinor: Map<String, dynamic>.from(data['priceMinor'] as Map),
                onChanged: reload,
              ),
            ],
          ],
        ),
      );
    }
    return Scaffold(appBar: AppBar(title: const Text('Cards')), body: SafeArea(child: body));
  }
}

class _CardPanel extends ConsumerWidget {
  const _CardPanel({required this.card, required this.onChanged});
  final Map<String, dynamic> card;
  final VoidCallback onChanged;

  String get _id => card['id'] as String;

  Future<void> _run(BuildContext context, Future<void> Function() action, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await action();
      messenger.showSnackBar(SnackBar(content: Text(done)));
    } catch (error) {
      messenger.showSnackBar(SnackBar(content: Text(describeNetworkError(error).message)));
    }
    onChanged();
  }

  Future<void> _activate(BuildContext context, WidgetRef ref) async {
    final ok = await showActionSheet(
      context,
      title: 'Turn this card on',
      action: 'Activate card',
      fields: const [SheetField.pin()],
      onSubmit: (v) => ref.read(cardsApiProvider).activate(_id, v[0]),
    );
    if (ok) onChanged();
  }

  Future<void> _limits(BuildContext context, WidgetRef ref) async {
    final ok = await showActionSheet(
      context,
      title: 'Card limits (${card['currency']})',
      message: card['type'] == 'entrepreneurs' ? null : 'The limits on the wallet itself still apply as well.',
      action: 'Save limits',
      fields: [
        SheetField('Each day', initial: minorToDisplay(card['dailyLimitMinor'] as String), amount: true, validate: _amount),
        SheetField('Each month', initial: minorToDisplay(card['monthlyLimitMinor'] as String), amount: true, validate: _amount),
        const SheetField.pin(),
      ],
      onSubmit: (v) => ref
          .read(cardsApiProvider)
          .setLimits(_id, dailyLimitMinor: majorToMinor(v[0])!, monthlyLimitMinor: majorToMinor(v[1])!, pin: v[2]),
    );
    if (ok) onChanged();
  }

  Future<void> _close(BuildContext context, WidgetRef ref) async {
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Close this card?'),
        children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(24, 0, 24, 8),
            child: Text('A closed card can’t be opened again. If you might find it, freeze it instead.'),
          ),
          for (final (value, label) in const [('lost', 'It is lost'), ('stolen', 'It was stolen'), ('not_needed', 'I don’t need it')])
            SimpleDialogOption(onPressed: () => Navigator.pop(context, value), child: Text(label)),
          SimpleDialogOption(onPressed: () => Navigator.pop(context), child: const Text('Keep the card')),
        ],
      ),
    );
    if (reason != null && context.mounted) await _run(context, () => ref.read(cardsApiProvider).close(_id, reason), 'The card is closed.');
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final api = ref.read(cardsApiProvider);
    final status = card['status'] as String;
    final isHolder = card['isHolder'] == true;
    final frozenBy = card['frozenBy'];
    final frozenByOther = status == 'frozen' && isHolder && (frozenBy == 'admin' || frozenBy == 'family_master');
    final currency = card['currency'];
    final spendingOff = card['monthlyLimitMinor'] == '0';

    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Opacity(
            opacity: status == 'active' ? 1 : 0.6,
            child: BankCardView(
              type: card['type'] as String,
              holder: card['nameOnCard'] as String,
              businessName: card['businessName'] as String?,
              last4: card['last4'] as String,
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(child: Text(card['productName'] as String, style: Theme.of(context).textTheme.titleMedium)),
              StatusChip(
                label: status == 'issued' ? 'Not activated' : status,
                tone: status == 'active' ? StatusTone.success : StatusTone.warning,
              ),
            ],
          ),
          const SizedBox(height: 6),
          if (!isHolder) Text('Held by ${card['nameOnCard']}'),
          if (spendingOff)
            Text(isHolder ? 'Spending is off. Set limits to turn it on.' : 'Spending is off.')
          else
            Text(
              'Up to ${minorToText(card['dailyLimitMinor'] as String)} $currency a day and '
              '${minorToText(card['monthlyLimitMinor'] as String)} $currency a month',
            ),
          if (frozenByOther)
            Text(frozenBy == 'admin' ? 'Frozen by BeelaPay. Please contact support.' : 'Frozen by your family’s master account holder.'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 4,
            children: [
              if (status == 'issued' && isHolder) TextButton(onPressed: () => _activate(context, ref), child: const Text('Activate')),
              if (status == 'active')
                TextButton(onPressed: () => _run(context, () => api.freeze(_id), 'The card is frozen.'), child: const Text('Freeze')),
              if (status == 'frozen' && !frozenByOther)
                TextButton(onPressed: () => _run(context, () => api.unfreeze(_id), 'The card can be used again.'), child: const Text('Unfreeze')),
              if (isHolder) TextButton(onPressed: () => _limits(context, ref), child: const Text('Limits')),
              TextButton(
                onPressed: () => showModalBottomSheet<void>(context: context, builder: (_) => _CardPayments(cardId: _id)),
                child: const Text('Payments'),
              ),
              TextButton(onPressed: () => _close(context, ref), child: const Text('Lost or close')),
            ],
          ),
        ],
      ),
    );
  }
}

class _CardPayments extends ConsumerWidget {
  const _CardPayments({required this.cardId});
  final String cardId;

  @override
  Widget build(BuildContext context, WidgetRef ref) => SafeArea(
        child: ref.watch(cardPaymentsProvider(cardId)).when(
              loading: () => const LoadingView(),
              error: (error, _) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(cardPaymentsProvider(cardId))),
              data: (payments) => payments.isEmpty
                  ? const EmptyState(icon: Icons.credit_card_rounded, title: 'This card has not been used yet.')
                  : ListView(
                      children: [
                        for (final p in payments)
                          ListTile(
                            title: Text(p['memo'] as String? ?? 'Card payment'),
                            subtitle: Text(p['status'] == 'failed' ? 'Declined: ${p['failureReason']}' : (p['status'] as String).replaceAll('_', ' ')),
                            trailing: Text('${minorToText(p['amountMinor'] as String)} ${p['currency']}'),
                          ),
                      ],
                    ),
            ),
      );
}

/// What to do when there is nothing this kind of card could spend from yet.
const _missing = {
  'anaya': ('Open Anaya first', '/savings'),
  'personal': ('Open a wallet first', '/wallet'),
  'entrepreneurs': ('You need an approved business account. Apply on the BeelaPay website.', null),
  'family': ('You need a family wallet you can spend from', '/family'),
};

class _ProductTile extends ConsumerWidget {
  const _ProductTile({required this.product, required this.identityVerified, required this.oneTimeFeeMinor, required this.priceMinor, required this.onChanged});
  final Map<String, dynamic> product;
  final bool identityVerified;
  final Map<String, dynamic> oneTimeFeeMinor;
  final Map<String, dynamic> priceMinor;
  final VoidCallback onChanged;

  Future<void> _order(BuildContext context, WidgetRef ref, List<Map<String, dynamic>> sources) async {
    final messenger = ScaffoldMessenger.of(context);
    final source = sources.length == 1
        ? sources.first
        : await showDialog<Map<String, dynamic>>(
            context: context,
            builder: (context) => SimpleDialog(
              title: const Text('Spend from'),
              children: [
                for (final s in sources) SimpleDialogOption(onPressed: () => Navigator.pop(context, s), child: Text(s['label'] as String)),
              ],
            ),
          );
    if (source == null || !context.mounted) return;
    final currency = source['currency'] as String;
    final fee = oneTimeFeeMinor[currency] as String? ?? '0';
    final price = priceMinor[currency] as String? ?? '0';
    final ok = await showActionSheet(
      context,
      title: 'Order ${product['name']}',
      message: [
        'It will spend from: ${source['label']}.',
        if (price != '0')
          'The card costs ${minorToText(price)} $currency, paid once from your '
              '${product['type'] == 'entrepreneurs' ? 'business balance' : 'own $currency wallet'}.',
        if (fee != '0')
          'If the card makes your first BeelaPay payment, the one-time fee of ${minorToText(fee)} $currency is added to that purchase. '
              'You won’t pay it again.',
      ].join('\n\n'),
      action: 'Order card',
      fields: const [SheetField.pin()],
      onSubmit: (v) => ref
          .read(cardsApiProvider)
          .order(type: product['type'] as String, sourceId: source['sourceId'] as String, currency: currency, priceMinor: price, pin: v[0]),
    );
    if (!ok) {
      onChanged(); // the price may have changed since the screen was opened
      return;
    }
    messenger.showSnackBar(SnackBar(content: Text('${product['name']} ordered. Activate it when you are ready.')));
    onChanged();
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final type = product['type'] as String;
    final sources = List<Map<String, dynamic>>.from(product['sources'] as List);
    final (missing, route) = _missing[type] ?? ('Not available yet', null);
    return SectionCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 116, child: BankCardView(type: type)),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(product['name'] as String, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 4),
                Text(product['description'] as String),
                const SizedBox(height: 8),
                if (sources.isNotEmpty)
                  FilledButton(onPressed: identityVerified ? () => _order(context, ref, sources) : null, child: const Text('Order'))
                else if (route != null)
                  // go for the bottom tabs, push for a page of its own.
                  TextButton(
                    style: TextButton.styleFrom(padding: EdgeInsets.zero, alignment: Alignment.centerLeft),
                    onPressed: () => route == '/savings' ? context.push(route) : context.go(route),
                    child: Text(missing),
                  )
                else
                  Text(missing),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
