import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/auth_page.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../demo/demo_mode.dart';
import '../application/auth_providers.dart';

/// The end of sign-up: the account works, and what to do first.
class AccountReadyScreen extends ConsumerWidget {
  const AccountReadyScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = (ref.watch(authControllerProvider).profile?['legalName'] as String?)?.split(' ').first;
    return AuthPage(
      title: name == null ? 'Your account is ready' : 'Welcome, $name',
      note: 'Your account is ready. Three things to do first:',
      children: [
        for (final (icon, title, note, to) in const [
          (Icons.badge_outlined, 'Confirm who you are', 'An ID and a selfie. It gives you higher limits and cards.', '/kyc'),
          (Icons.fingerprint_rounded, 'Open with fingerprint or face', 'Quicker than your PIN each time.', '/security'),
          (Icons.add_card_rounded, 'Add money', 'From a bank, mobile money or an agent.', '/add-money'),
        ])
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Material(
              color: Colors.white,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(BeelapayRadii.md), side: const BorderSide(color: BeelapayColors.surface200)),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () {
                  context.go('/');
                  context.push(to);
                },
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Row(children: [
                    Glyph(icon),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(title, style: const TextStyle(color: BeelapayColors.ink900, fontWeight: FontWeight.w700, fontSize: 15)),
                        Text(note, style: const TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
                      ]),
                    ),
                    const Icon(Icons.chevron_right_rounded, color: BeelapayColors.ink500),
                  ]),
                ),
              ),
            ),
          ),
        if (demoHelp) const DemoNote('Demo: the account already has sample money and payments in it, so you can look around.'),
        const SizedBox(height: 20),
        PrimaryButton(label: 'Go to my account', onPressed: () => context.go('/')),
      ],
    );
  }
}
