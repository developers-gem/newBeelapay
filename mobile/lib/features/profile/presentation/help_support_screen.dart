import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';

const _faqs = [
  (
    'How long does a bank or mobile money deposit take?',
    "It is in your wallet as soon as the bank or mobile-money company confirms it. Mobile money usually takes a minute, a bank up to a day.",
  ),
  (
    'Why do I need to enter my PIN again to send money?',
    'Every payment requires your transaction PIN as a final confirmation step, even if the app is already unlocked — this protects you if someone else picks up an unlocked phone.',
  ),
  (
    "I didn't get my OTP code",
    'Check that your phone number is right and that you have signal, then ask for a new code. If it still does not come, contact us below.',
  ),
  (
    'How do I add a family member?',
    'Go to Family accounts and send an invitation by phone number. They accept it from their own app to join your shared wallet.',
  ),
];

/// Screen 26 — Help & support. Real, specific content about how this
/// app's actual flows behave (not generic placeholder copy), plus a
/// copyable support contact — kept to plain, honest static text rather
/// than wiring a "Chat with us" button with nothing behind it, since the
/// backend has no support-ticketing endpoint.
class HelpSupportScreen extends StatelessWidget {
  const HelpSupportScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Help & support')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('Frequently asked questions', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          for (final (question, answer) in _faqs)
            Card(
              child: ExpansionTile(
                title: Text(question, style: const TextStyle(fontWeight: FontWeight.w600)),
                childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: [Text(answer, style: const TextStyle(color: BeelapayColors.ink500))],
              ),
            ),
          const SizedBox(height: 24),
          Text('Contact support', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          SectionCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const _ContactRow(icon: Icons.call_outlined, label: 'Phone', value: '+211 912 000 000'),
                const SizedBox(height: 12),
                const _ContactRow(icon: Icons.email_outlined, label: 'Email', value: 'support@beelapay.africa'),
                const SizedBox(height: 12),
                const Text(
                  'Our team responds within one business day.',
                  style: TextStyle(color: BeelapayColors.ink500, fontSize: 12),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ContactRow extends StatelessWidget {
  const _ContactRow({required this.icon, required this.label, required this.value});
  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, color: BeelapayColors.indigo700, size: 20),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: const TextStyle(color: BeelapayColors.ink500, fontSize: 12)),
              Text(value, style: const TextStyle(fontWeight: FontWeight.w600)),
            ],
          ),
        ),
        IconButton(
          icon: const Icon(Icons.copy_rounded, size: 18),
          onPressed: () {
            Clipboard.setData(ClipboardData(text: value));
            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$label copied')));
          },
        ),
      ],
    );
  }
}
