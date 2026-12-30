import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:uuid/uuid.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/utils/money_format.dart';
import '../../../core/widgets/action_sheet.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../wallet/application/wallet_providers.dart';
import '../application/savings_providers.dart';

String? _required(String value) => value.isEmpty ? 'Please fill this in.' : null;

String? _amount(String value) {
  final minor = majorToMinor(value);
  return minor == null || minor == '0' ? 'Enter an amount, such as 500 or 500.50.' : null;
}

/// Savings an adult keeps for a child, which the Anaya Card goes with.
/// Mirrors web/client/src/features/savings/SavingsPage.jsx.
class SavingsScreen extends ConsumerWidget {
  const SavingsScreen({super.key});

  Future<void> _start(BuildContext context, WidgetRef ref) async {
    final currency = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Save in'),
        children: [
          for (final (code, label) in const [('SSP', 'South Sudanese pounds (SSP)'), ('USD', 'US dollars (USD)')])
            SimpleDialogOption(onPressed: () => Navigator.pop(context, code), child: Text(label)),
        ],
      ),
    );
    if (currency == null || !context.mounted) return;
    final ok = await showActionSheet(
      context,
      title: 'Open Anaya',
      message: 'We only need a first name. The money belongs to your account. Interest is added at the start of each month. The rate can change, from the start of a month.',
      action: 'Open Anaya',
      fields: [
        const SheetField('Child’s first name', maxLength: 40, validate: _required),
        const SheetField('What is it for?', maxLength: 40, validate: _required),
        SheetField('Target in $currency (optional)', amount: true, validate: (v) => v.isEmpty ? null : _amount(v)),
      ],
      onSubmit: (v) => ref
          .read(savingsApiProvider)
          .create(childName: v[0], goalName: v[1], currency: currency, targetMinor: v[2].isEmpty ? null : majorToMinor(v[2])),
    );
    if (ok) ref.invalidate(savingsProvider);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final savings = ref.watch(savingsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Anaya')),
      body: SafeArea(
        child: savings.when(
          loading: () => const Padding(padding: EdgeInsets.all(20), child: SkeletonCardList()),
          error: (error, _) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(savingsProvider)),
          data: (goals) => RefreshIndicator(
            onRefresh: () => ref.refresh(savingsProvider.future),
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const Text('Put money aside for a child’s future. It earns interest, stays apart from your spending, and can only go back to your own wallet.'),
                for (final goal in goals) ...[const SizedBox(height: 16), _Goal(goal: goal)],
                const SizedBox(height: 24),
                PrimaryButton(label: 'Start saving', icon: Icons.add_rounded, onPressed: () => _start(context, ref)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Goal extends ConsumerWidget {
  const _Goal({required this.goal});
  final Map<String, dynamic> goal;

  Future<void> _move(BuildContext context, WidgetRef ref, {required bool adding}) async {
    final messenger = ScaffoldMessenger.of(context);
    final currency = goal['currency'] as String;
    final api = ref.read(savingsApiProvider);

    Map<String, dynamic>? source;
    if (adding) {
      final List<Map<String, dynamic>> wallets;
      try {
        wallets = await ref.read(walletApiProvider).listWallets();
      } catch (_) {
        messenger.showSnackBar(const SnackBar(content: Text('Could not load your wallets. Please try again.')));
        return;
      }
      final usable = wallets.where((w) => w['currency'] == currency && w['status'] == 'active').toList();
      if (usable.isEmpty) {
        messenger.showSnackBar(SnackBar(content: Text('You need an active $currency wallet first.')));
        return;
      }
      // The customer's own wallet comes before a shared family one.
      source = usable.firstWhere((w) => w['visibility'] != 'shared', orElse: () => usable.first);
    }
    if (!context.mounted) return;

    // A retry of the same amount keeps its key, so a lost reply can't move the money twice.
    var key = const Uuid().v4();
    String? lastAmount;
    final ok = await showActionSheet(
      context,
      title: adding ? 'Add to ${goal['childName']}’s Anaya' : 'Take money out',
      message: adding
          ? 'This comes from your ${source!['visibility'] == 'shared' ? 'family' : 'own'} $currency wallet.'
          : 'This goes to your own $currency wallet.',
      action: adding ? 'Add money' : 'Take out',
      fields: [SheetField('Amount ($currency)', amount: true, validate: _amount), const SheetField.pin()],
      onSubmit: (v) {
        final amountMinor = majorToMinor(v[0])!;
        if (lastAmount != null && lastAmount != amountMinor) key = const Uuid().v4();
        lastAmount = amountMinor;
        final id = goal['id'] as String;
        return adding
            ? api.addMoney(id, sourceWalletId: source!['id'] as String, amountMinor: amountMinor, pin: v[1], idempotencyKey: key)
            : api.takeOut(id, amountMinor: amountMinor, pin: v[1], idempotencyKey: key);
      },
    );
    if (ok) ref.invalidate(savingsProvider);
  }

  Future<void> _automatic(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    final currency = goal['currency'] as String;
    final plan = goal['automatic'] as Map<String, dynamic>?;
    final List<Map<String, dynamic>> own;
    try {
      // Only their own wallet: family money should not leave every month unnoticed.
      own = (await ref.read(walletApiProvider).listWallets())
          .where((w) => w['currency'] == currency && w['status'] == 'active' && w['visibility'] != 'shared')
          .toList();
    } catch (_) {
      messenger.showSnackBar(const SnackBar(content: Text('Could not load your wallets. Please try again.')));
      return;
    }
    if (own.isEmpty) {
      messenger.showSnackBar(SnackBar(content: Text('You need an active $currency wallet of your own first.')));
      return;
    }
    if (!context.mounted) return;
    final ok = await showActionSheet(
      context,
      title: 'Save every month',
      message: 'This comes from your own $currency wallet. If there isn’t enough money that day, we skip the month and tell you. '
          'In a shorter month we use its last day.',
      action: 'Save every month',
      fields: [
        SheetField('Amount each month ($currency)',
            amount: true, initial: plan == null ? '' : minorToDisplay(plan['amountMinor'] as String), validate: _amount),
        SheetField('Day of the month (1 to 31)', digits: true, maxLength: 2, initial: '${plan?['dayOfMonth'] ?? 1}', validate: (v) {
          final day = int.tryParse(v) ?? 0;
          return day < 1 || day > 31 ? 'Enter a day from 1 to 31.' : null;
        }),
        const SheetField.pin(),
      ],
      onSubmit: (v) => ref.read(savingsApiProvider).setAutomatic(
            goal['id'] as String,
            sourceWalletId: own.first['id'] as String,
            amountMinor: majorToMinor(v[0])!,
            dayOfMonth: int.parse(v[1]),
            pin: v[2],
          ),
    );
    if (ok) ref.invalidate(savingsProvider);
  }

  Future<void> _stopAutomatic(BuildContext context, WidgetRef ref) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(savingsApiProvider).stopAutomatic(goal['id'] as String);
      messenger.showSnackBar(const SnackBar(content: Text('Automatic saving stopped. The money already saved stays where it is.')));
    } catch (_) {
      messenger.showSnackBar(const SnackBar(content: Text('Could not stop automatic saving. Please try again.')));
    }
    ref.invalidate(savingsProvider);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currency = goal['currency'] as String;
    final plan = goal['automatic'] as Map<String, dynamic>?;
    final interestBps = goal['interestBps'] as int? ?? 0;
    final interestMinor = goal['interestMinor'] as String? ?? '0';
    final saved = BigInt.parse(goal['savedMinor'] as String);
    final target = goal['targetMinor'] == null ? null : BigInt.parse(goal['targetMinor'] as String);
    final percent = target == null ? null : (saved * BigInt.from(100) ~/ target).toInt().clamp(0, 100);
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(goal['childName'] as String),
          Text(goal['goalName'] as String, style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 10),
          AmountText(minorToText(goal['savedMinor'] as String), currency: currency, style: Theme.of(context).textTheme.headlineSmall),
          if (percent != null) ...[
            const SizedBox(height: 10),
            LinearProgressIndicator(value: percent / 100, minHeight: 8, borderRadius: BorderRadius.circular(4)),
            const SizedBox(height: 6),
            Text('$percent% of ${minorToText(goal['targetMinor'] as String)} $currency'),
          ],
          if (interestBps > 0) ...[
            const SizedBox(height: 8),
            Text('Earns ${(interestBps / 100).toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '')}% a year.'
                '${interestMinor == '0' ? '' : ' ${minorToText(interestMinor)} $currency interest so far.'}'),
          ],
          if (plan != null) ...[
            const SizedBox(height: 8),
            Text('${minorToText(plan['amountMinor'] as String)} $currency every month. Next on ${plan['nextRunOn']}.',
                style: const TextStyle(fontWeight: FontWeight.w600)),
            if (plan['lastProblem'] != null)
              Text('Missed on ${plan['lastRunOn']}: ${plan['lastProblem']}', style: const TextStyle(color: BeelapayColors.danger)),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 4,
            children: [
              TextButton(onPressed: () => _move(context, ref, adding: true), child: const Text('Add money')),
              TextButton(onPressed: saved == BigInt.zero ? null : () => _move(context, ref, adding: false), child: const Text('Take out')),
              TextButton(onPressed: () => _automatic(context, ref), child: Text(plan == null ? 'Save automatically' : 'Change automatic saving')),
              if (plan != null) TextButton(onPressed: () => _stopAutomatic(context, ref), child: const Text('Stop automatic saving')),
              TextButton(
                onPressed: () => context.push('/cards'),
                child: Text(goal['cardId'] == null ? 'Get an Anaya Card' : 'Anaya Card'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
