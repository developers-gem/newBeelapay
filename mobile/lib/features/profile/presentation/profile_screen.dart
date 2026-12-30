import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/kit.dart';
import '../../../demo/demo_mode.dart';
import '../../auth/application/auth_providers.dart';

/// Screen 24: who you are, and the way into everything about the account.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(authControllerProvider).profile;
    final name = profile?['legalName'] as String? ?? 'Your account';
    final verified = profile?['kycStatus'] == 'approved';
    Widget group(List<(IconData, String, String?, String)> items) => Panel(children: [
          for (final (icon, title, note, to) in items) Line(leading: Glyph(icon, size: 44), title: title, note: note, chevron: true, onTap: () => context.push(to)),
        ]);

    return HeroPage(
      title: 'Me',
      hero: Row(children: [
        PersonDot(name, size: 62, onIndigo: true),
        const SizedBox(width: 16),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(name, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            Text(profile?['phone'] as String? ?? ''),
            Text(verified ? 'Identity verified' : 'Not verified yet', style: const TextStyle(color: BeelapayColors.mint, fontWeight: FontWeight.w700)),
          ]),
        ),
      ]),
      children: [
        if (demoMode) ...[
          const Heading('Use BeelaPay as', top: 0),
          Panel(children: [
            Line(leading: const Glyph(Icons.storefront_outlined, size: 44, dark: true), title: 'Deng General Trading', note: 'Your shop', chevron: true, onTap: () => context.go('/business')),
            Line(leading: const Glyph(Icons.support_agent_rounded, size: 44, dark: true), title: 'Mama Sarah Shop', note: 'Agent 3318', chevron: true, onTap: () => context.go('/agent')),
          ]),
        ],
        Heading('My account', top: demoMode ? 26 : 0),
        group([
          (Icons.badge_outlined, 'Identity and limits', verified ? 'Verified' : 'Verify to do more', '/kyc'),
          (Icons.account_balance_wallet_outlined, 'Wallets', null, '/wallet'),
          (Icons.people_outline_rounded, 'People I send to', null, '/beneficiaries'),
          (Icons.child_care_rounded, 'Anaya', null, '/savings'),
          if (demoMode) (Icons.event_repeat_rounded, 'Scheduled payments', '3 on', '/more/scheduled'),
          if (demoMode) (Icons.description_outlined, 'Statements', null, '/more/statements'),
          if (demoMode) (Icons.card_membership_rounded, 'Rewards', '2,460 points', '/more/rewards'),
        ]),
        const Heading('Safety and help'),
        group([
          (Icons.lock_outline_rounded, 'Security', 'PIN, fingerprint, phones', '/security'),
          if (demoMode) (Icons.report_outlined, 'Problems and refunds', '1 open', '/more/disputes'),
          if (demoMode) (Icons.translate_rounded, 'Language and display', 'English', '/more/language'),
          (Icons.help_outline_rounded, 'Help', null, '/help'),
        ]),
        const SizedBox(height: 20),
        OutlinedButton.icon(onPressed: () => ref.read(authControllerProvider.notifier).logout(), icon: const Icon(Icons.logout_rounded), label: const Text('Sign out')),
      ],
    );
  }
}
