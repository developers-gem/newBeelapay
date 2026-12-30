import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/beelapay_theme.dart';
import '../../core/widgets/kit.dart';

/// The agent side of the app (demo build only), for one sample agent shop.
class AgentHome extends StatelessWidget {
  const AgentHome({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Mama Sarah Shop',
        actions: const [Padding(padding: EdgeInsets.only(right: 16), child: Center(child: Text('Agent 3318', style: TextStyle(color: BeelapayColors.mint, fontWeight: FontWeight.w700))))],
        hero: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Row(children: [
            Expanded(child: HeroFigure(label: 'Float on phone', figure: '640,000')),
            SizedBox(width: 16),
            Expanded(child: HeroFigure(label: 'Cash in the box', figure: '385,000')),
          ]),
          const SizedBox(height: 14),
          const Meter(.64, onIndigo: true),
          const SizedBox(height: 6),
          const Text('Enough float for about 25 more customers', style: TextStyle(fontSize: 13)),
          const SizedBox(height: 16),
          RoundActions([
            (Icons.south_west_rounded, 'Cash in', () => context.push('/do/agent-in')),
            (Icons.north_east_rounded, 'Cash out', () => context.push('/do/agent-out')),
            (Icons.person_add_alt_rounded, 'New person', () => context.push('/do/agent-new')),
            (Icons.receipt_long_outlined, 'Pay bill', () => context.push('/do/agent-bill')),
          ]),
        ]),
        children: [
          Panel(color: BeelapayColors.mint, children: [Line(title: 'You earned 14,250 SSP today', note: 'From 47 customers', chevron: true, onTap: () => context.go('/agent/earnings'))]),
          Heading('Last customers', action: 'See all', onAction: () => context.go('/agent/history')),
          Panel(children: [for (final h in _history.take(4)) Line(leading: PersonDot(h.$1, size: 42), title: h.$1, note: h.$2, value: h.$3, valueNote: h.$4)]),
          const Heading('Stay safe'),
          const Banner2(dark: true, icon: Icons.shield_outlined, title: 'Check the ID before a big cash-out', text: 'Above 100,000 SSP the customer must show an ID and enter the PIN on their own phone.'),
        ],
      );
}

const _history = [
  ('Achol Deng', '10:51, cash in', '+25,000', 'earned 250'),
  ('Nyandeng Deng', '10:38, cash out', '−25,000', 'earned 300'),
  ('Mary Achan', '10:20, electricity', '10,000', 'earned 150'),
  ('Abuk Garang', '10:02, new account', '', 'earned 1,000'),
  ('Garang Lual', '09:47, cash in', '+50,000', 'earned 400'),
  ('Peter Ladu', '09:31, cash out', '−80,000', 'earned 600'),
];

class AgentHistory extends StatelessWidget {
  const AgentHistory({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(title: 'Customers today', hero: const HeroFigure(label: 'Served', figure: '47 people', note: '31 cash in, 12 cash out, 4 other'), children: [
        Panel(children: [for (final h in _history) Line(leading: PersonDot(h.$1, size: 42), title: h.$1, note: h.$2, value: h.$3, valueNote: h.$4)]),
      ]);
}

class AgentEarnings extends StatelessWidget {
  const AgentEarnings({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Earnings',
        hero: Column(children: [
          const HeroFigure(label: 'Earned in December', figure: '318,400 SSP', note: 'Paid into your wallet on 1 January'),
          const SizedBox(height: 14),
          Columns(onIndigo: true, values: const [9.8, 11.2, 10.4, 12.9, 13.1, 15.6, 14.25], labels: const ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Today'], format: (_) => '14,250'),
        ]),
        children: [
          const Heading('What you earn from', top: 0),
          const Panel(children: [
            Line(leading: Glyph(Icons.south_west_rounded), title: 'Cash in', note: '612 times', value: '148,000 SSP'),
            Line(leading: Glyph(Icons.north_east_rounded), title: 'Cash out', note: '284 times', value: '96,900 SSP'),
            Line(leading: Glyph(Icons.person_add_alt_rounded), title: 'New accounts', note: '43 people', value: '43,000 SSP'),
            Line(leading: Glyph(Icons.receipt_long_outlined), title: 'Bills', note: '203 bills', value: '30,500 SSP'),
          ]),
          const Heading('Next goal'),
          const Panel(padding: EdgeInsets.all(16), divided: false, children: [Text('7 more new accounts for a bonus of 10,000 SSP', style: TextStyle(fontWeight: FontWeight.w700)), SizedBox(height: 10), Meter(.86)]),
        ],
      );
}

class AgentMore extends StatelessWidget {
  const AgentMore({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(title: 'More', children: [
        Panel(children: [
          for (final (icon, name, note, to) in const [
            (Icons.account_balance_wallet_outlined, 'Get more float', 'From your bank, wallet or super agent', '/do/agent-float'),
            (Icons.person_add_alt_rounded, 'Open an account', 'For someone without a smartphone', '/do/agent-new'),
            (Icons.map_outlined, 'Agents near me', 'To swap cash and float', '/more/agents'),
            (Icons.school_outlined, 'Learn', 'How to spot false IDs and scams', '/help'),
            (Icons.support_agent_rounded, 'Call BeelaPay', 'Every day, 07:00 to 22:00', '/help'),
          ])
            Line(leading: Glyph(icon), title: name, note: note, chevron: true, onTap: () => context.push(to)),
        ]),
        const SizedBox(height: 16),
        OutlinedButton.icon(onPressed: () => context.go('/'), icon: const Icon(Icons.swap_horiz_rounded), label: const Text('Back to my personal account')),
      ]);
}
