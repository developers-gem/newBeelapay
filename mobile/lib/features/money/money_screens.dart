import 'package:flutter/material.dart' hide Flow;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/beelapay_theme.dart';
import '../../core/widgets/beelapay_widgets.dart';
import '../../core/widgets/kit.dart';
import '../services/flow_screen.dart';
import '../services/flows.dart';

/// Preview screens: planned services, on sample data. They exist only in the
/// demo build (see demo_mode.dart).
void _open(BuildContext context, Flow flow) => Navigator.of(context, rootNavigator: true).push(MaterialPageRoute<void>(builder: (_) => FlowScreen(flow)));

class InsightsScreen extends StatefulWidget {
  const InsightsScreen({super.key});
  @override
  State<InsightsScreen> createState() => _InsightsScreenState();
}

class _InsightsScreenState extends State<InsightsScreen> {
  int _range = 1;
  @override
  Widget build(BuildContext context) {
    const totals = [6480000, 28640000, 312800000];
    const names = ['this week', 'this month', 'this year'];
    const parts = [('School', .31, Icons.school_outlined), ('Food and market', .26, Icons.shopping_basket_outlined), ('Home and bills', .19, Icons.home_outlined), ('Family', .14, Icons.family_restroom_rounded), ('Transport', .10, Icons.directions_bus_outlined)];
    return HeroPage(
      title: 'Money health',
      hero: Column(children: [
        HeroFigure(label: 'Spent ${names[_range]}', figure: money(totals[_range]), note: _range == 1 ? '12% less than in November' : 'On track'),
        const SizedBox(height: 16),
        Columns(onIndigo: true, values: const [31, 28, 35, 30, 32.5, 28.6], labels: const ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], format: (_) => '286,400'),
      ]),
      children: [
        Pills(items: const ['Week', 'Month', 'Year'], index: _range, onPick: (i) => setState(() => _range = i)),
        const Heading('Where it went'),
        Panel(children: [
          for (final (name, share, icon) in parts)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(children: [
                Glyph(icon, size: 42),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(children: [
                    Row(children: [Expanded(child: Text(name, style: const TextStyle(fontWeight: FontWeight.w700))), Text(money((totals[_range] * share / 100).round() * 100))]),
                    const SizedBox(height: 6),
                    Meter(share * 2.6),
                  ]),
                ),
              ]),
            ),
        ]),
        const Heading('What you could do'),
        Banner2(icon: Icons.savings_outlined, title: 'Save 15,000 SSP more a month', text: 'You had that much left over in each of the last three months.', action: 'Set up saving', onTap: () => context.push('/savings')),
        const Heading('Coming up'),
        const Panel(children: [
          Line(leading: Glyph(Icons.school_outlined, size: 42), title: 'School fees', note: 'Friday, Juba Hills Primary', value: '45,000 SSP'),
          Line(leading: Glyph(Icons.water_drop_outlined, size: 42), title: 'Water bill', note: '5 January', value: '18,400 SSP'),
          Line(leading: Glyph(Icons.child_care_rounded, size: 42), title: 'Anaya', note: '5 January, automatic', value: '10,000 SSP'),
        ]),
      ],
    );
  }
}

class ScoreScreen extends StatelessWidget {
  const ScoreScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Credit score',
        hero: const Center(child: Gauge(value: .72, figure: '684', label: 'Good, up 14 this month')),
        children: [
          const Text('Your score comes from how you use BeelaPay. A higher score means bigger and cheaper loans.', style: TextStyle(height: 1.45, color: BeelapayColors.ink700)),
          const Heading('What makes your score'),
          Panel(children: [
            for (final (name, note, v) in const [('Paying on time', 'All 11 bills paid on time', .95), ('Saving', 'Saved in 5 of the last 6 months', .8), ('Steady income', 'Salary each month since October', .7), ('Time with BeelaPay', '3 months so far', .3)])
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(name, style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text(note, style: const TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
                  const SizedBox(height: 8),
                  Meter(v),
                ]),
              ),
          ]),
          const SizedBox(height: 18),
          Banner2(dark: true, icon: Icons.handshake_outlined, title: 'You can borrow up to 300,000 SSP', text: 'With your score you get the lower price.', action: 'See loans', onTap: () => context.push('/more/loans')),
        ],
      );
}

class LoansScreen extends ConsumerStatefulWidget {
  const LoansScreen({super.key});
  @override
  ConsumerState<LoansScreen> createState() => _LoansScreenState();
}

class _LoansScreenState extends ConsumerState<LoansScreen> {
  double _amount = 120000;
  int _term = 1;
  static const _months = [1, 3, 6];
  @override
  Widget build(BuildContext context) {
    final cost = _amount * .02 * _months[_term];
    final each = (_amount + cost) / _months[_term];
    return HeroPage(
      title: 'Loans',
      hero: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        HeroFigure(label: 'I want to borrow', figure: money(_amount * 100)),
        SliderTheme(
          data: const SliderThemeData(activeTrackColor: BeelapayColors.mint, inactiveTrackColor: Color(0xFF52479E), thumbColor: BeelapayColors.mint, trackHeight: 7),
          child: Slider(value: _amount, min: 10000, max: 300000, divisions: 29, onChanged: (v) => setState(() => _amount = v)),
        ),
        const Row(children: [Expanded(child: Text('10,000')), Text('300,000')]),
      ]),
      bottom: PrimaryButton(
        label: 'Ask for this loan',
        onPressed: () => _open(context, Flow('Your loan', Icons.handshake_outlined, intro: 'Paid into your wallet at once. ${_months[_term]} payments of ${money((each).round() * 100)}.', providersLabel: 'What is it for?', providers: const ['School', 'Business stock', 'Health', 'Home'], amounts: [_amount.round()], amountLabel: 'You get', verb: 'Get loan', done: 'The money is in your wallet', type: 'loan', inward: true)),
      ),
      children: [
        const Text('Pay back over', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
        const SizedBox(height: 10),
        Pills(items: const ['1 month', '3 months', '6 months'], index: _term, onPick: (i) => setState(() => _term = i)),
        const SizedBox(height: 18),
        Panel(children: [
          Line(title: 'You get', value: money(_amount * 100)),
          Line(title: 'It costs', note: 'The whole price, nothing hidden', value: money(cost.round() * 100)),
          Line(title: 'You pay each month', value: money(each.round() * 100), valueColor: indigo),
        ]),
        const Heading('Your loans'),
        const Panel(children: [
          Padding(
            padding: EdgeInsets.symmetric(vertical: 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Expanded(child: Text('Market stall roof', style: TextStyle(fontWeight: FontWeight.w700))), Text('20,000 SSP left', style: TextStyle(fontWeight: FontWeight.w700))]),
              SizedBox(height: 8),
              Meter(.67),
              SizedBox(height: 6),
              Text('2 of 3 payments made. Next on 12 January.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
            ]),
          ),
        ]),
        const SizedBox(height: 14),
        const Text('Sample terms. Real loans start once a licensed lender is chosen.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
      ],
    );
  }
}

class InsuranceScreen extends StatelessWidget {
  const InsuranceScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Insurance',
        hero: const HeroFigure(label: 'Your family is covered for', figure: '1,500,000 SSP', note: 'Family health, until 30 June', trailing: Icon(Icons.umbrella_rounded, size: 64, color: BeelapayColors.mint)),
        children: [
          RowButtons([
            (Icons.note_add_outlined, 'Make a claim', () => _open(context, const Flow('Make a claim', Icons.note_add_outlined, intro: 'Most health claims are answered within 2 days.', providersLabel: 'For whom?', providers: ['Nyandeng', 'Achol', 'Garang', 'Anaya'], fields: [Ask('What happened?', initial: 'Malaria treatment'), Ask('Clinic', initial: 'Juba Family Clinic')], amounts: [15000, 27500, 60000], amountLabel: 'What you paid', verb: 'Send claim', done: 'Claim received', code: ('Claim number', 'CL-20418'), doneNote: 'We will tell you as soon as it is decided.', pays: false))),
            (Icons.badge_outlined, 'Show my card', () => openSheet<void>(context, 'Health cover card', [const Banner2(dark: true, icon: Icons.umbrella_outlined, title: 'Deng family, 4 people', text: 'Member number NM-440-1187\nValid until 30 June 2027')])),
          ]),
          const Heading('Add more cover'),
          Panel(children: [
            for (final (icon, name, note, price, up) in const [
              (Icons.local_hospital_outlined, 'Family health', 'Clinic visits and hospital, up to 5 people', 12000, '1,500,000 SSP'),
              (Icons.storefront_outlined, 'Shop and stock', 'Fire, flood and theft', 9000, '2,000,000 SSP'),
              (Icons.grass_rounded, 'Crops', 'Pays out when the rain fails', 7500, '600,000 SSP'),
              (Icons.smartphone_rounded, 'Phone', 'Broken screen or stolen', 2500, '150,000 SSP'),
              (Icons.favorite_border_rounded, 'Life', 'For the people who count on you', 6000, '3,000,000 SSP'),
            ])
              Line(leading: Glyph(icon), title: name, note: '$note.\nCovers up to $up', value: groupedMinor(price * 100, decimals: false), valueNote: 'SSP a month', onTap: () => _open(context, Flow(name, icon, intro: '$note. Covers up to $up.', offersLabel: 'Choose cover', offers: [Offer('Basic', 'Half the cover', price ~/ 2), Offer('Full', 'Up to $up', price)], verb: 'Start cover', done: 'You are covered', doneNote: 'From today. Paid each month from your wallet.', type: 'insurance'))),
          ]),
          const SizedBox(height: 14),
          const Text('Sample products. A licensed insurer will provide the real cover.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
        ],
      );
}

/// Two or three wide buttons side by side.
class RowButtons extends StatelessWidget {
  const RowButtons(this.items, {super.key});
  final List<(IconData, String, VoidCallback)> items;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (final (i, (icon, label, onTap)) in items.indexed) ...[
          if (i > 0) const SizedBox(width: 10),
          Expanded(
            child: Material(
              color: BeelapayColors.indigo100,
              borderRadius: BorderRadius.circular(14),
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: onTap,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
                  child: Column(children: [Icon(icon, color: indigo), const SizedBox(height: 5), Text(label, textAlign: TextAlign.center, style: const TextStyle(color: indigo, fontWeight: FontWeight.w700, fontSize: 13))]),
                ),
              ),
            ),
          ),
        ],
      ]);
}

class GrowScreen extends StatelessWidget {
  const GrowScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Grow money',
        hero: Column(children: [
          const HeroFigure(label: 'Put away', figure: '640.00 USD', note: '+18.20 USD since you started'),
          const SizedBox(height: 14),
          Columns(onIndigo: true, height: 110, values: const [420, 470, 520, 560, 600, 640], labels: const ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], format: (v) => '${v.round()}'),
        ]),
        children: [
          const Heading('What you hold', top: 0),
          const Panel(children: [
            Line(leading: Glyph(Icons.lock_clock_outlined), title: 'Locked savings', note: '6 months, ends 1 April', value: '400.00 USD', valueNote: '+12.00'),
            Line(leading: Glyph(Icons.account_balance_outlined), title: 'Government bond', note: '1 year, sample issue', value: '240.00 USD', valueNote: '+6.20'),
          ]),
          const Heading('Start something new'),
          Panel(children: [
            for (final (icon, name, note, amounts) in const [
              (Icons.lock_clock_outlined, 'Locked savings', 'You cannot touch it until the end, and it earns more', [50, 100, 200]),
              (Icons.account_balance_outlined, 'Bonds', 'Lend to a government or company for a fixed time', [50, 100, 250]),
              (Icons.solar_power_outlined, 'Solar for schools', 'Own a small part of a project. Can go up or down', [20, 50, 100]),
              (Icons.diamond_outlined, 'Gold', 'Buy from 5 dollars. Can go up or down', [5, 20, 50]),
            ])
              Line(leading: Glyph(icon), title: name, note: note, chevron: true, onTap: () => _open(context, Flow(name, icon, intro: note, amounts: amounts, currency: 'USD', verb: 'Start', done: 'Your money is growing', type: 'investment'))),
          ]),
          const SizedBox(height: 14),
          const Text('Sample products and figures. Investments can lose value.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
        ],
      );
}

class AbroadScreen extends StatefulWidget {
  const AbroadScreen({super.key});
  @override
  State<AbroadScreen> createState() => _AbroadScreenState();
}

class _AbroadScreenState extends State<AbroadScreen> {
  static const _to = [('Uganda', 'UGX', 3650.0), ('Kenya', 'KES', 129.0), ('Ethiopia', 'ETB', 152.0), ('Egypt', 'EGP', 48.5), ('United Kingdom', 'GBP', .76), ('Australia', 'AUD', 1.52)];
  int _country = 0, _route = 0;
  final _amount = TextEditingController(text: '100');
  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (name, code, rate) = _to[_country];
    final amount = int.tryParse(_amount.text) ?? 0;
    final routes = [('Mobile money', 'Arrives in minutes', 1.5, .99), ('Bank account', 'Arrives tomorrow', 1.0, .995), ('Cash from an agent', 'Ready in 1 hour', 2.5, .985)];
    String gets(int i) => '${groupedMinor((amount - routes[i].$3).clamp(0, 1e9) * rate * routes[i].$4 * 100, decimals: rate < 10)} $code';
    return HeroPage(
      title: 'Send abroad',
      bottom: PrimaryButton(
        label: 'Continue',
        onPressed: amount <= 0 ? null : () => _open(context, Flow('To $name', Icons.public_rounded, intro: '${routes[_route].$1}. They get ${gets(_route)}.', fields: const [Ask('Name', initial: 'Akuol Deng'), Ask('Phone or account number', initial: '+256 772 555 018'), Ask('Why are you sending?', options: ['Family support', 'School fees', 'Business', 'Health'])], amounts: [amount], currency: 'USD', verb: 'Send', done: 'On its way', doneNote: '${routes[_route].$2}. They get ${gets(_route)}.', type: 'remittance')),
      ),
      children: [
        const Heading('To', top: 0),
        Pills(items: [for (final c in _to) c.$1], index: _country, onPick: (i) => setState(() => _country = i)),
        const Heading('You send'),
        TextField(controller: _amount, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800), decoration: const InputDecoration(suffixText: 'USD')),
        const Heading('How they get it'),
        Panel(children: [
          for (final (i, r) in routes.indexed)
            Line(onTap: () => setState(() => _route = i), leading: Icon(i == _route ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: indigo), title: r.$1, note: '${r.$2}\nProvider cost ${r.$3.toStringAsFixed(2)} USD', value: gets(i)),
        ]),
        const SizedBox(height: 14),
        Banner2(title: 'Sending to South Sudan from abroad?', text: 'Split it as you send: food, school and savings each get their part.', action: 'Money from abroad', onTap: () => context.push('/more/diaspora')),
        const SizedBox(height: 14),
        const Text('Sample prices and rates.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
      ],
    );
  }
}

class DiasporaScreen extends StatefulWidget {
  const DiasporaScreen({super.key});
  @override
  State<DiasporaScreen> createState() => _DiasporaScreenState();
}

class _DiasporaScreenState extends State<DiasporaScreen> {
  static const _names = [('Mama Rebecca, food', Icons.shopping_basket_outlined), ('School fees', Icons.school_outlined), ('Anaya', Icons.child_care_rounded), ('Clinic', Icons.local_hospital_outlined)];
  final _parts = [40.0, 30.0, 20.0, 10.0];
  @override
  Widget build(BuildContext context) {
    final sum = _parts.reduce((a, b) => a + b);
    return HeroPage(
      title: 'Money from abroad',
      hero: const HeroFigure(label: 'Akuol in London sends each month', figure: '200.00 USD', note: 'Next on 1 January'),
      bottom: PrimaryButton(label: 'Save how it is split', onPressed: () => say(context, 'Saved. Every transfer is split like this from now on.')),
      children: [
        const Text('Decide together where each transfer goes. School and clinic money can only be spent there.', style: TextStyle(height: 1.45, color: BeelapayColors.ink700)),
        const Heading('How it is split'),
        Panel(children: [
          for (final (i, (name, icon)) in _names.indexed)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(children: [
                Glyph(icon, size: 42),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(children: [
                    Row(children: [Expanded(child: Text(name, style: const TextStyle(fontWeight: FontWeight.w700))), Text('${(200 * _parts[i] / sum).toStringAsFixed(2)} USD', style: const TextStyle(fontWeight: FontWeight.w700))]),
                    Slider(value: _parts[i], min: 1, max: 100, activeColor: indigo, inactiveColor: BeelapayColors.indigo100, onChanged: (v) => setState(() => _parts[i] = v)),
                  ]),
                ),
              ]),
            ),
        ]),
        const Heading('Proof for Akuol'),
        const Panel(children: [
          Line(leading: Icon(Icons.check_circle_rounded, color: BeelapayColors.mintInk), title: 'Term 1 paid at Juba Hills Primary', note: '1 December', value: '60.00 USD'),
          Line(leading: Icon(Icons.check_circle_rounded, color: BeelapayColors.mintInk), title: 'Mama Rebecca received food money', note: '1 December', value: '80.00 USD'),
        ]),
      ],
    );
  }
}

class ScheduledScreen extends StatefulWidget {
  const ScheduledScreen({super.key});
  @override
  State<ScheduledScreen> createState() => _ScheduledScreenState();
}

class _ScheduledScreenState extends State<ScheduledScreen> {
  final _on = [true, true, true, false];
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Scheduled payments',
        hero: const HeroFigure(label: 'Leaving in January', figure: '148,400 SSP', note: 'You have enough for all of them'),
        bottom: PrimaryButton(label: 'Schedule a payment', onPressed: () => _open(context, const Flow('Schedule a payment', Icons.event_repeat_rounded, providersLabel: 'To', providers: ['Mama Rebecca', 'Achol Deng', 'Hai Cinema Flats'], fields: [Ask('How often?', options: ['Every month', 'Every week', 'Once']), Ask('Starting', options: ['1 January', '5 January', '15 January'])], amounts: [10000, 25000, 50000], verb: 'Schedule', done: 'Scheduled', doneNote: 'We remind you the day before.', pays: false))),
        children: [
          Panel(children: [
            for (final (i, (icon, name, note, amount)) in const [
              (Icons.home_work_outlined, 'Rent, Hai Cinema Flats', 'Every month on the 1st', '100,000 SSP'),
              (Icons.elderly_rounded, 'Mama Rebecca', 'Every month on the 3rd', '20,000 SSP'),
              (Icons.child_care_rounded, 'Anaya, school fees', 'Every month on the 5th', '10,000 SSP'),
              (Icons.tv_rounded, 'StarView, Family package', 'Every month on the 31st', '24,000 SSP'),
            ].indexed)
              Line(leading: Glyph(icon), title: name, note: '$note\n$amount', trailing: Switch(value: _on[i], activeTrackColor: indigo, onChanged: (v) => setState(() => _on[i] = v))),
          ]),
        ],
      );
}

class RewardsScreen extends StatelessWidget {
  const RewardsScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Rewards',
        hero: const HeroFigure(label: 'Your points', figure: '2,460', note: 'Worth 2,460 SSP of airtime'),
        children: [
          Banner2(icon: Icons.group_add_outlined, title: 'Bring a friend, both get 1,000 SSP', text: 'Your code is NYANDENG24. Three friends joined so far.', action: 'Share your code', onTap: () => say(context, 'Your share menu would open here.')),
          const Heading('Use your points'),
          Panel(children: [
            for (final (icon, name, points) in const [(Icons.phone_in_talk_outlined, '1,000 SSP airtime', 1000), (Icons.wifi_rounded, '1 GB of data', 1400), (Icons.local_grocery_store_outlined, '2,000 SSP at Konyo Fresh Market', 2000)])
              Line(leading: Glyph(icon), title: name, note: '${groupedMinor(points * 100, decimals: false)} points', trailing: OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => say(context, '$name is yours. It is in your messages.'), child: const Text('Use'))),
          ]),
          const Heading('Offers near you'),
          const Panel(children: [
            Line(leading: Glyph(Icons.storefront_outlined), title: 'Konyo Fresh Market', note: '5% back when you scan to pay, until Sunday'),
            Line(leading: Glyph(Icons.local_pharmacy_outlined), title: 'Nile Pharmacy', note: 'Free delivery in Juba over 10,000 SSP'),
            Line(leading: Glyph(Icons.menu_book_outlined), title: 'Juba Books', note: '10% off school books in January'),
          ]),
        ],
      );
}

class AssistantScreen extends StatefulWidget {
  const AssistantScreen({super.key});
  @override
  State<AssistantScreen> createState() => _AssistantScreenState();
}

class _AssistantScreenState extends State<AssistantScreen> {
  static const _answers = {
    'How much can I spend this week?': ('About 62,000 SSP. That leaves enough for school fees on Friday, the water bill and Anaya’s savings.', 'See what is coming up', '/more/insights'),
    'Where did my money go?': ('In December you spent 286,400 SSP. School was the biggest part, 31%. Food was 26%, less than in November.', 'Open money health', '/more/insights'),
    'Can I afford a loan of 100,000 SSP?': ('Over 3 months you would pay back about 35,300 SSP a month. You usually have 40,000 SSP left over, so it fits, but tightly.', 'See loans', '/more/loans'),
    'Is this message a scam?': ('BeelaPay never asks for your PIN or a code, not by phone, SMS or WhatsApp. If a message does, do not answer it. You can block the number here.', 'Open security', '/security'),
  };
  final _chat = <(bool, String, String?, String?)>[(false, 'Hello Nyandeng. Ask me anything about your money.', null, null)];

  void _ask(String q) => setState(() {
        final (text, action, route) = _answers[q]!;
        _chat
          ..add((true, q, null, null))
          ..add((false, text, action, route));
      });

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Ask BeelaPay')),
        body: SafeArea(
          child: Column(children: [
            Expanded(
              child: ListView(
                reverse: true,
                padding: const EdgeInsets.all(16),
                children: [
                  for (final (mine, text, action, route) in _chat.reversed)
                    Align(
                      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                      child: Container(
                        constraints: const BoxConstraints(maxWidth: 300),
                        margin: const EdgeInsets.only(top: 10),
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        decoration: BoxDecoration(color: mine ? indigo : BeelapayColors.indigo100, borderRadius: BorderRadius.circular(18)),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(text, style: TextStyle(height: 1.4, color: mine ? Colors.white : BeelapayColors.ink900)),
                          if (action != null) GestureDetector(onTap: () => context.push(route!), child: Padding(padding: const EdgeInsets.only(top: 8), child: Text('$action ›', style: const TextStyle(fontWeight: FontWeight.w800, color: indigo)))),
                        ]),
                      ),
                    ),
                ],
              ),
            ),
            Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(16, 12, 0, 14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('Try one of these. The answers are prepared for the demo.', style: TextStyle(fontSize: 13, color: BeelapayColors.ink500)),
                const SizedBox(height: 10),
                Pills(items: _answers.keys.toList(), index: -1, onPick: (i) => _ask(_answers.keys.elementAt(i))),
              ]),
            ),
          ]),
        ),
      );
}

class AgentsScreen extends StatelessWidget {
  const AgentsScreen({super.key});
  static const _agents = [('Mama Sarah Shop', '300 m, Hai Referendum', 'Open until 21:00', .35, .42), ('Konyo Corner Agent', '850 m, Konyo market', 'Open until 18:00', .66, .3), ('Gudele Phone Centre', '1.2 km, Gudele 1', 'Open until 20:00', .2, .74), ('Munuki Pharmacy', '1.6 km, Munuki', 'Closed, opens 08:00', .78, .7)];
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Agents near me',
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          AspectRatio(
            aspectRatio: 1.35,
            child: LayoutBuilder(
              builder: (context, box) => CustomPaint(
                painter: _MapPainter(),
                child: Stack(children: [
                  for (final (i, a) in _agents.indexed)
                    Positioned(left: box.maxWidth * a.$4 - 18, top: box.maxHeight * a.$5 - 38, child: CircleAvatar(radius: 18, backgroundColor: i == 3 ? BeelapayColors.ink500 : indigo, child: const Icon(Icons.storefront_rounded, size: 19, color: Colors.white))),
                  Positioned(left: box.maxWidth * .47, top: box.maxHeight * .52, child: const CircleAvatar(radius: 11, backgroundColor: Colors.white, child: CircleAvatar(radius: 7, backgroundColor: BeelapayColors.mintInk))),
                ]),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              RowButtons([(Icons.payments_outlined, 'Take out cash', () => context.push('/do/cashout')), (Icons.add_card_rounded, 'Add cash', () => context.push('/do/cashin'))]),
              const SizedBox(height: 16),
              Panel(children: [for (final a in _agents) Line(leading: const Glyph(Icons.storefront_outlined), title: a.$1, note: '${a.$2}\n${a.$3}', chevron: true, onTap: () => context.push('/do/cashout'))]),
              const SizedBox(height: 12),
              const Text('A drawing with sample agents, not a real map.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
            ]),
          ),
        ],
      );
}

class _MapPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size s) {
    canvas.drawRect(Offset.zero & s, Paint()..color = const Color(0xFFE9E6F7));
    final road = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = 11;
    for (final (a, b, c, d) in const [(0.0, .3, 1.0, .18), (0.0, .62, 1.0, .55), (.28, 0.0, .18, 1.0), (.55, 0.0, .6, 1.0), (0.0, .92, 1.0, .85)]) {
      canvas.drawLine(Offset(a * s.width, b * s.height), Offset(c * s.width, d * s.height), road);
    }
    final river = Path()
      ..moveTo(s.width * .9, 0)
      ..cubicTo(s.width * .75, s.height * .4, s.width * 1.05, s.height * .5, s.width * .88, s.height);
    canvas.drawPath(river, Paint()..color = const Color(0xFFB9DDEB)..style = PaintingStyle.stroke..strokeWidth = 30);
    canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(s.width * .32, s.height * .66, s.width * .2, s.height * .16), const Radius.circular(8)), Paint()..color = BeelapayColors.mint);
  }

  @override
  bool shouldRepaint(_MapPainter old) => false;
}

class StatementsScreen extends StatelessWidget {
  const StatementsScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Statements',
        children: [
          const Text('For your bank, your landlord or a visa. Each one carries a code that anyone can check.', style: TextStyle(height: 1.45, color: BeelapayColors.ink700)),
          const SizedBox(height: 18),
          Panel(children: [
            for (final (m, i, o) in const [('December 2026', '435,000', '286,400'), ('November 2026', '420,000', '325,100'), ('October 2026', '460,000', '301,900')])
              Line(leading: const Glyph(Icons.description_outlined), title: m, note: 'In $i, out $o SSP', trailing: IconButton(tooltip: 'Download $m', onPressed: () => say(context, 'The $m statement would open as a PDF.'), icon: const Icon(Icons.download_rounded, color: indigo))),
          ]),
          const Heading('Other papers'),
          Panel(children: [
            for (final t in const ['Proof of account', 'Proof of a payment', 'Yearly summary for tax'])
              Line(title: t, chevron: true, onTap: () => say(context, '$t would open as a PDF.')),
          ]),
        ],
      );
}

class DisputesScreen extends StatelessWidget {
  const DisputesScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Problems and refunds',
        bottom: PrimaryButton(label: 'Report a problem', onPressed: () => _open(context, const Flow('Report a problem', Icons.report_outlined, providersLabel: 'What went wrong?', providers: ['Wrong person', 'Paid twice', 'Not received', 'I did not do this'], fields: [Ask('Which payment?', options: ['Konyo Fresh Market, 8,200 SSP', 'Achol Deng, 15,000 SSP', 'Electricity, 20,000 SSP']), Ask('Tell us more', initial: 'I was charged twice at the till.')], verb: 'Send report', done: 'We are on it', code: ('Your case number', 'BC-1093'), doneNote: 'A person will answer within one day.', pays: false))),
        children: [
          const Heading('Open', top: 0),
          Panel(padding: const EdgeInsets.all(16), divided: false, children: [
            const Text('Paid twice, Nile Pharmacy', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
            const Text('Case BC-1078, 6,400 SSP', style: TextStyle(color: BeelapayColors.ink500)),
            const SizedBox(height: 14),
            for (final (done, text, day) in const [(true, 'You told us', '28 Dec, 14:10'), (true, 'We asked the pharmacy', '28 Dec, 15:02'), (true, 'The pharmacy agreed', '29 Dec, 09:40'), (false, 'Money back in your wallet', 'Expected today')])
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(children: [Icon(done ? Icons.check_circle_rounded : Icons.radio_button_off_rounded, color: done ? BeelapayColors.mintInk : BeelapayColors.ink500), const SizedBox(width: 10), Expanded(child: Text(text, style: const TextStyle(fontWeight: FontWeight.w600))), Text(day, style: const TextStyle(color: BeelapayColors.ink500, fontSize: 13))]),
              ),
          ]),
          const Heading('Closed'),
          const Panel(children: [Line(title: 'Airtime not received', note: 'Refunded on 14 November', value: '1,000 SSP')]),
        ],
      );
}

class GroupScreen extends StatelessWidget {
  const GroupScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Savings group',
        hero: const HeroFigure(label: 'Hai Referendum Women', figure: '480,000 SSP', note: 'Your turn to receive: 1 March'),
        bottom: PrimaryButton(label: 'Pay in 40,000 SSP', onPressed: () => _open(context, const Flow('Savings group', Icons.groups_outlined, intro: 'January round, Hai Referendum Women.', amounts: [40000], verb: 'Pay in', done: 'You have paid January', type: 'group_savings'))),
        children: [
          const Text('Twelve people put in 40,000 SSP each month. One person receives it all, in turn.', style: TextStyle(height: 1.45, color: BeelapayColors.ink700)),
          const Heading('January'),
          Panel(children: [
            for (final (name, note, paid) in const [('Rebecca Achan', 'Receives this month', true), ('Mary Lado', 'Paid 27 December', true), ('Sarah Wani', 'Paid 28 December', true), ('Nyandeng Deng', 'You, due 1 January', false), ('Abuk Garang', 'Due 1 January', false)])
              Line(leading: PersonDot(name), title: name, note: note, trailing: Icon(paid ? Icons.check_circle_rounded : Icons.schedule_rounded, color: paid ? BeelapayColors.mintInk : BeelapayColors.warning)),
          ]),
        ],
      );
}

class FarmScreen extends StatelessWidget {
  const FarmScreen({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Farm',
        hero: const HeroFigure(label: 'Bor Farmers’ Co-operative owes you', figure: '186,000 SSP', note: '12 sacks of sorghum, paid on Monday'),
        children: [
          RowButtons([
            (Icons.sell_outlined, 'Sell harvest', () => _open(context, const Flow('Sell harvest', Icons.sell_outlined, providersLabel: 'Crop', providers: ['Sorghum', 'Maize', 'Groundnuts', 'Sesame'], fields: [Ask('Buyer', options: ['Bor Farmers’ Co-operative', 'Nile Grain Traders'])], offersLabel: 'How much?', offers: [Offer('5 sacks', '15,500 SSP a sack', 77500), Offer('12 sacks', '15,500 SSP a sack', 186000)], verb: 'Offer for sale', done: 'Offer sent', doneNote: 'The buyer answers by tomorrow.', pays: false))),
            (Icons.compost_outlined, 'Seeds and tools', () => _open(context, const Flow('Seeds and tools', Icons.compost_outlined, providersLabel: 'Shop', providers: ['Jonglei Farm Supply', 'Nile Seeds'], offersLabel: 'What do you need?', offers: [Offer('Sorghum seed', '10 kg', 14000), Offer('Maize seed', '10 kg', 16500), Offer('Hoe and rake', 'Set', 9000)], verb: 'Buy', done: 'Ordered', code: ('Pick-up code', 'JFS-417')))),
            (Icons.handshake_outlined, 'Season loan', () => context.push('/more/loans')),
          ]),
          const Heading('Prices today in Juba'),
          const Panel(children: [
            Line(title: 'Sorghum', note: 'Sack, 90 kg', value: '15,500 SSP', valueNote: 'Up 400', ),
            Line(title: 'Maize', note: 'Sack, 90 kg', value: '14,200 SSP', valueNote: 'Same'),
            Line(title: 'Groundnuts', note: 'Sack, 50 kg', value: '27,800 SSP', valueNote: 'Down 600'),
          ]),
          const Heading('This week'),
          const Banner2(icon: Icons.water_drop_outlined, title: 'Rain expected on Thursday', text: 'Good days to plant: Friday and Saturday.'),
          const SizedBox(height: 14),
          const Text('Sample prices and forecast.', style: TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
        ],
      );
}

class MarketScreen extends StatelessWidget {
  const MarketScreen({super.key});
  static const _items = [(Icons.rice_bowl_outlined, 'Rice, 25 kg', 'Konyo Fresh Market', 38000), (Icons.solar_power_outlined, 'Solar lamp kit', 'Juba Solar', 46000), (Icons.menu_book_outlined, 'Primary 2 book set', 'Juba Books', 12500), (Icons.checkroom_outlined, 'School uniform', 'Deng General Trading', 13000), (Icons.smartphone_rounded, 'Smartphone, pay in 6', 'Equator Phones', 145000), (Icons.local_florist_outlined, 'Honey, 1 kg', 'Bor Farmers’ Co-operative', 7500)];
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Market',
        children: [
          const Text('Shops that take BeelaPay. Your money is held until you confirm that it arrived.', style: TextStyle(height: 1.45, color: BeelapayColors.ink700)),
          const SizedBox(height: 16),
          LayoutBuilder(
            builder: (context, box) => Wrap(spacing: 12, runSpacing: 12, children: [
              for (final (icon, name, shop, price) in _items)
                SizedBox(
                  width: (box.maxWidth - 12) / 2,
                  child: Material(
                    color: Colors.white,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: const BorderSide(color: BeelapayColors.surface200)),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () => _open(context, Flow(name, icon, intro: 'From $shop. Held safely until you have it.', fields: const [Ask('Deliver to', initial: 'Plot 14, Hai Referendum')], offers: [Offer('One', 'Delivered in 2 days', price), Offer('Two', 'Delivered in 2 days', price * 2)], verb: 'Buy', done: 'Ordered', code: ('Tell this to the driver', '4417'), type: 'marketplace')),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Container(height: 92, width: double.infinity, color: BeelapayColors.indigo100, child: Center(child: Glyph(icon, size: 62))),
                        Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700)),
                            Text(shop, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: BeelapayColors.ink500)),
                            const SizedBox(height: 4),
                            Text(money(price * 100), style: const TextStyle(fontWeight: FontWeight.w800, color: indigo)),
                          ]),
                        ),
                      ]),
                    ),
                  ),
                ),
            ]),
          ),
        ],
      );
}

class FamilyHubScreen extends StatefulWidget {
  const FamilyHubScreen({super.key});
  @override
  State<FamilyHubScreen> createState() => _FamilyHubScreenState();
}

class _FamilyHubScreenState extends State<FamilyHubScreen> {
  bool _answered = false;
  final _rules = [true, true, false];
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Family hub',
        hero: const HeroFigure(label: 'Deng household spent in December', figure: '58,500 SSP', note: '41,500 SSP under the family budget'),
        children: [
          if (!_answered) ...[
            Panel(padding: const EdgeInsets.all(16), divided: false, children: [
              const Row(children: [PersonDot('Garang Deng'), SizedBox(width: 12), Expanded(child: Text('Garang asks for 6,000 SSP\nfor football boots', style: TextStyle(fontWeight: FontWeight.w700, height: 1.35)))]),
              const SizedBox(height: 14),
              Row(children: [
                Expanded(child: OutlinedButton(onPressed: () => setState(() => _answered = true), child: const Text('Not now'))),
                const SizedBox(width: 10),
                Expanded(child: PrimaryButton(label: 'Give 6,000', onPressed: () => setState(() {
                      _answered = true;
                      say(context, 'Garang has 6,000 SSP for boots.');
                    }))),
              ]),
            ]),
            const SizedBox(height: 6),
          ],
          const Heading('Saving together'),
          Panel(children: [
            for (final (name, have, want) in const [('Trip to Bor for Easter', 84000, 150000), ('Roof for Mama Rebecca', 210000, 300000), ('Garang’s first laptop', 45000, 140000)])
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [Expanded(child: Text(name, style: const TextStyle(fontWeight: FontWeight.w700))), Text('${(100 * have / want).round()}%', style: const TextStyle(fontWeight: FontWeight.w800, color: indigo))]),
                  const SizedBox(height: 8),
                  Meter(have / want),
                  const SizedBox(height: 5),
                  Text('${groupedMinor(have * 100, decimals: false)} of ${money(want * 100)}', style: const TextStyle(color: BeelapayColors.ink500, fontSize: 13)),
                ]),
              ),
          ]),
          const Heading('Pocket money'),
          const Panel(children: [
            Line(leading: PersonDot('Garang Deng'), title: 'Garang', note: 'Every Monday. 2,000 of 10,000 left', value: '10,000 SSP'),
            Line(leading: PersonDot('Anaya Deng'), title: 'Anaya', note: 'Every month into savings', value: '10,000 SSP'),
          ]),
          const Heading('Rules for children'),
          Panel(children: [
            for (final (i, (t, n)) in const [('School shops and food only', 'Garang’s card'), ('Ask me above 5,000 SSP', 'Garang'), ('No payments after 21:00', 'All children')].indexed)
              Line(title: t, note: n, trailing: Switch(value: _rules[i], activeTrackColor: indigo, onChanged: (v) => setState(() => _rules[i] = v))),
          ]),
        ],
      );
}

class LanguageScreen extends StatefulWidget {
  const LanguageScreen({super.key});
  @override
  State<LanguageScreen> createState() => _LanguageScreenState();
}

class _LanguageScreenState extends State<LanguageScreen> {
  int _pick = 0;
  final _on = [false, true, true, true];
  @override
  Widget build(BuildContext context) => HeroPage(title: 'Language and display', children: [
        const Heading('Language', top: 0),
        Panel(children: [
          for (final (i, (n, note)) in const [('English', 'Ready'), ('Arabic', 'Planned'), ('Juba Arabic', 'Planned'), ('Dinka', 'Planned'), ('Nuer', 'Planned'), ('Swahili', 'Planned')].indexed)
            Line(title: n, note: note, trailing: Icon(i == _pick ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: indigo), onTap: () => i == 0 ? setState(() => _pick = i) : say(context, '$n is planned and not translated yet.')),
        ]),
        const Heading('Make it easier'),
        Panel(children: [
          for (final (i, t) in const ['Larger text', 'Hide balances when I open the app', 'SMS when money moves', 'Use less data'].indexed)
            Line(title: t, trailing: Switch(value: _on[i], activeTrackColor: indigo, onChanged: (v) => setState(() => _on[i] = v))),
        ]),
      ]);
}

final moneyScreens = <String, WidgetBuilder>{
  'insights': (_) => const InsightsScreen(),
  'score': (_) => const ScoreScreen(),
  'loans': (_) => const LoansScreen(),
  'insurance': (_) => const InsuranceScreen(),
  'grow': (_) => const GrowScreen(),
  'abroad': (_) => const AbroadScreen(),
  'diaspora': (_) => const DiasporaScreen(),
  'scheduled': (_) => const ScheduledScreen(),
  'rewards': (_) => const RewardsScreen(),
  'assistant': (_) => const AssistantScreen(),
  'agents': (_) => const AgentsScreen(),
  'statements': (_) => const StatementsScreen(),
  'disputes': (_) => const DisputesScreen(),
  'group': (_) => const GroupScreen(),
  'farm': (_) => const FarmScreen(),
  'market': (_) => const MarketScreen(),
  'familyhub': (_) => const FamilyHubScreen(),
  'language': (_) => const LanguageScreen(),
};
