import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../core/theme/beelapay_theme.dart';
import '../../core/widgets/beelapay_widgets.dart';
import '../../core/widgets/kit.dart';

/// The business side of the app (demo build only), for one sample shop.
class BusinessHome extends StatelessWidget {
  const BusinessHome({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Deng General Trading',
        actions: [IconButton(tooltip: 'Notifications', onPressed: () => context.push('/notifications'), icon: const Icon(Icons.notifications_none_rounded))],
        hero: Column(children: [
          const HeroFigure(label: 'Sold today', figure: '186,400 SSP', note: '32 sales, 9% more than last Wednesday'),
          const SizedBox(height: 14),
          Columns(onIndigo: true, height: 116, values: const [142, 171, 128, 156, 198, 240, 186.4], labels: const ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Today'], format: (_) => '186,400'),
          const SizedBox(height: 14),
          RoundActions([
            (Icons.qr_code_2_rounded, 'Charge', () => context.push('/business/charge')),
            (Icons.link_rounded, 'Link', () => context.push('/do/paylink')),
            (Icons.request_quote_outlined, 'Invoice', () => context.push('/more/invoices')),
            (Icons.account_balance_outlined, 'Pay out', () => context.push('/more/payouts')),
          ]),
        ]),
        children: [
          const Panel(color: BeelapayColors.mint, children: [Line(leading: Icon(Icons.account_balance_wallet_rounded, color: BeelapayColors.indigo900), title: '412,650 SSP ready to pay out', note: 'Goes to Equity account 0033 every evening')]),
          const Heading('Run the shop'),
          Panel(padding: const EdgeInsets.fromLTRB(8, 18, 8, 16), children: [
            LayoutBuilder(
              builder: (context, box) => Wrap(runSpacing: 16, children: [
                for (final (icon, name, to) in const [(Icons.inventory_2_outlined, 'Stock', '/business/stock'), (Icons.badge_outlined, 'Staff', '/more/staff'), (Icons.payments_outlined, 'Pay staff', '/more/payroll'), (Icons.people_outline_rounded, 'Customers', '/more/customers'), (Icons.local_shipping_outlined, 'Suppliers', '/do/supplier'), (Icons.handshake_outlined, 'Loan', '/more/shoploan'), (Icons.bar_chart_rounded, 'Reports', '/more/reports'), (Icons.campaign_outlined, 'Offers', '/more/shopoffers')])
                  SizedBox(width: box.maxWidth / 4, child: InkWell(onTap: () => context.push(to), child: Column(children: [Glyph(icon, size: 52), const SizedBox(height: 6), Text(name, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600))]))),
              ]),
            ),
          ]),
          Heading('Latest sales', action: 'See all', onAction: () => context.go('/business/sales')),
          Panel(children: [for (final s in _sales.take(4)) Line(leading: Glyph(s.$1, size: 42), title: s.$2, note: s.$3, value: '+${s.$4}', valueColor: BeelapayColors.mintInk)]),
          const Heading('Needs you'),
          Panel(children: [
            Line(leading: const Icon(Icons.warning_amber_rounded, color: BeelapayColors.warning), title: '3 products are nearly gone', note: 'Sugar, cooking oil and soap', chevron: true, onTap: () => context.go('/business/stock')),
            Line(leading: const Icon(Icons.schedule_rounded, color: BeelapayColors.warning), title: '1 invoice is late', note: 'Juba Hills Primary, 120,000 SSP', chevron: true, onTap: () => context.push('/more/invoices')),
          ]),
        ],
      );
}

const _sales = [
  (Icons.qr_code_rounded, 'Achol Deng', '10:42, QR code', '8,200 SSP'),
  (Icons.credit_card_rounded, 'Card ending 4821', '10:30, card', '12,500 SSP'),
  (Icons.dialpad_rounded, '+211 928 *** 173', '10:11, *247#', '3,400 SSP'),
  (Icons.link_rounded, 'Mary Lado', '09:56, payment link', '35,000 SSP'),
  (Icons.payments_outlined, 'Cash sale', '09:40, typed in by Peter', '5,000 SSP'),
  (Icons.qr_code_rounded, 'Garang Lual', '09:22, QR code', '14,700 SSP'),
  (Icons.qr_code_rounded, 'Mama Rebecca', '09:05, QR code', '6,300 SSP'),
];

class SalesScreen extends StatefulWidget {
  const SalesScreen({super.key});
  @override
  State<SalesScreen> createState() => _SalesScreenState();
}

class _SalesScreenState extends State<SalesScreen> {
  int _f = 0;
  static const _names = ['All', 'QR code', 'Card', '*247#', 'Link', 'Cash'];
  @override
  Widget build(BuildContext context) => HeroPage(title: 'Sales', hero: const HeroFigure(label: 'Today', figure: '186,400 SSP', note: '32 sales, 5,825 SSP each on average'), children: [
        Pills(items: _names, index: _f, onPick: (i) => setState(() => _f = i)),
        const SizedBox(height: 16),
        Panel(children: [
          for (final s in _sales)
            if (_f == 0 || s.$3.toLowerCase().contains(_names[_f].toLowerCase()) || (_f == 5 && s.$2 == 'Cash sale'))
              Line(
                leading: Glyph(s.$1, size: 42),
                title: s.$2,
                note: s.$3,
                value: s.$4,
                onTap: () => openSheet<void>(context, s.$4, [Line(title: 'From', value: s.$2), Line(title: 'When and how', value: s.$3), const SizedBox(height: 12), OutlinedButton(onPressed: () { Navigator.pop(context); say(context, 'Refund sent for approval.'); }, child: const Text('Give money back'))]),
              ),
        ]),
      ]);
}

class ChargeScreen extends StatefulWidget {
  const ChargeScreen({super.key});
  @override
  State<ChargeScreen> createState() => _ChargeScreenState();
}

class _ChargeScreenState extends State<ChargeScreen> {
  String _n = '';
  bool _show = false;
  @override
  Widget build(BuildContext context) {
    final amount = int.tryParse(_n) ?? 0;
    return Scaffold(
      backgroundColor: indigo,
      appBar: AppBar(title: Text(_show ? 'Let them scan' : 'Charge a customer')),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 20),
          child: _show
              ? Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text(money(amount * 100), style: const TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 18),
                  Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22)), child: QrImageView(data: 'beelapay://pay?ref=DGT-$amount', size: 210, eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: indigo), dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: BeelapayColors.indigo900))),
                  const SizedBox(height: 16),
                  const Text('Or dial *247*3318#', style: TextStyle(color: BeelapayColors.mint, fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 24),
                  FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: BeelapayColors.mint, foregroundColor: BeelapayColors.indigo900, minimumSize: const Size.fromHeight(52)),
                    onPressed: () {
                      say(context, '${money(amount * 100)} received from Achol Deng.');
                      setState(() { _show = false; _n = ''; });
                    },
                    child: const Text('Demo: customer pays'),
                  ),
                  TextButton(onPressed: () => setState(() => _show = false), child: const Text('Change the amount', style: TextStyle(color: Colors.white))),
                ])
              : Column(children: [
                  Expanded(child: Center(child: FittedBox(child: Text(money(amount * 100), style: const TextStyle(color: Colors.white, fontSize: 48, fontWeight: FontWeight.w800, letterSpacing: -1))))),
                  for (final row in const [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['000', '0', '<']])
                    Row(children: [
                      for (final k in row)
                        Expanded(
                          child: TextButton(
                            style: TextButton.styleFrom(foregroundColor: Colors.white, minimumSize: const Size.fromHeight(62)),
                            onPressed: () => setState(() => _n = k == '<' ? (_n.isEmpty ? '' : _n.substring(0, _n.length - 1)) : (_n.length > 7 ? _n : _n + k)),
                            child: k == '<' ? const Icon(Icons.backspace_outlined) : Text(k, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700)),
                          ),
                        ),
                    ]),
                  const SizedBox(height: 12),
                  FilledButton(style: FilledButton.styleFrom(backgroundColor: BeelapayColors.mint, foregroundColor: BeelapayColors.indigo900, disabledBackgroundColor: const Color(0xFF52479E), minimumSize: const Size.fromHeight(54)), onPressed: amount == 0 ? null : () => setState(() => _show = true), child: const Text('Show QR code')),
                ]),
        ),
      ),
    );
  }
}

class StockScreen extends StatefulWidget {
  const StockScreen({super.key});
  @override
  State<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends State<StockScreen> {
  final _items = [('Rice, 25 kg', 38000, 42), ('Sugar, 1 kg', 1800, 4), ('Cooking oil, 5 l', 9500, 3), ('Soap, box', 6200, 2), ('Tea, 500 g', 2400, 61), ('School uniform', 13000, 27)];
  @override
  Widget build(BuildContext context) => HeroPage(
        title: 'Stock',
        hero: const HeroFigure(label: 'Everything on your shelves', figure: '2,148,000 SSP', note: '6 products, 3 nearly gone'),
        children: [
          Panel(children: [
            for (final (i, (name, price, n)) in _items.indexed)
              Line(
                leading: const Glyph(Icons.inventory_2_outlined, size: 44),
                title: name,
                note: '${money(price * 100)} each',
                trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                  IconButton(tooltip: 'One less $name', onPressed: n == 0 ? null : () => setState(() => _items[i] = (name, price, n - 1)), icon: const Icon(Icons.remove_circle_outline_rounded, color: indigo)),
                  SizedBox(width: 28, child: Text('$n', textAlign: TextAlign.center, style: TextStyle(fontWeight: FontWeight.w800, color: n < 5 ? BeelapayColors.danger : BeelapayColors.ink900))),
                  IconButton(tooltip: 'One more $name', onPressed: () => setState(() => _items[i] = (name, price, n + 1)), icon: const Icon(Icons.add_circle_outline_rounded, color: indigo)),
                ]),
              ),
          ]),
          const SizedBox(height: 16),
          Banner2(icon: Icons.local_shipping_outlined, title: 'Order what is nearly gone', text: 'Kampala Wholesale delivers on Friday.', action: 'Order for 96,000 SSP', onTap: () => context.push('/do/supplier')),
        ],
      );
}

class BusinessMore extends StatelessWidget {
  const BusinessMore({super.key});
  @override
  Widget build(BuildContext context) => HeroPage(title: 'More', children: [
        Panel(children: [
          for (final (icon, name, note, to) in const [
            (Icons.request_quote_outlined, 'Invoices', '2 waiting, 1 late', '/more/invoices'),
            (Icons.account_balance_outlined, 'Pay-outs', 'Every evening to Equity', '/more/payouts'),
            (Icons.badge_outlined, 'Staff', '4 people', '/more/staff'),
            (Icons.payments_outlined, 'Pay staff', 'Next on 31 December', '/more/payroll'),
            (Icons.people_outline_rounded, 'Customers', '318 people', '/more/customers'),
            (Icons.handshake_outlined, 'Business loan', 'Up to 1,200,000 SSP', '/more/shoploan'),
            (Icons.campaign_outlined, 'Offers', '1 running', '/more/shopoffers'),
            (Icons.bar_chart_rounded, 'Reports', 'December is ready', '/more/reports'),
          ])
            Line(leading: Glyph(icon), title: name, note: note, chevron: true, onTap: () => context.push(to)),
        ]),
        const SizedBox(height: 16),
        OutlinedButton.icon(onPressed: () => context.go('/'), icon: const Icon(Icons.swap_horiz_rounded), label: const Text('Back to my personal account')),
      ]);
}

/// A simple list page: a figure on top, lines, and one main action.
class ListPage extends StatelessWidget {
  const ListPage({super.key, required this.title, required this.label, required this.figure, this.note, required this.lines, this.heading, this.action, this.to, this.extra, this.done});
  final String title, label, figure;
  final String? note, heading, action, to, done;
  final List<(IconData?, String, String, String, String?)> lines;
  final Widget? extra;
  @override
  Widget build(BuildContext context) => HeroPage(
        title: title,
        hero: HeroFigure(label: label, figure: figure, note: note),
        bottom: action == null ? null : PrimaryButton(label: action!, onPressed: () => to != null ? context.push(to!) : say(context, done!)),
        children: [
          if (extra != null) ...[extra!, const SizedBox(height: 6)],
          if (heading != null) Heading(heading!, top: extra == null ? 0 : 20),
          Panel(children: [for (final (icon, t, n, v, vn) in lines) Line(leading: icon == null ? PersonDot(t) : Glyph(icon, size: 44), title: t, note: n, value: v, valueNote: vn)]),
        ],
      );
}

final businessScreens = <String, WidgetBuilder>{
  'invoices': (_) => const ListPage(title: 'Invoices', label: 'People owe you', figure: '305,000 SSP', note: '1 is late', action: 'New invoice', to: '/do/invoice', lines: [
        (Icons.schedule_rounded, 'Juba Hills Primary', 'INV-0041, was due 23 December', '120,000 SSP', 'Late'),
        (Icons.request_quote_outlined, 'Acacia Hotel', 'INV-0045, due 4 January', '125,000 SSP', 'Sent'),
        (Icons.request_quote_outlined, 'Mary Lado', 'INV-0046, due 8 January', '60,000 SSP', 'Seen'),
        (Icons.check_rounded, 'Nile Pharmacy', 'INV-0044', '82,000 SSP', 'Paid'),
      ]),
  'payouts': (_) => const ListPage(title: 'Pay-outs', label: 'Ready to pay out', figure: '412,650 SSP', note: 'Tonight at 20:00 to Equity 0033', action: 'Pay out now', done: '412,650 SSP is on its way to Equity 0033.', heading: 'Before', lines: [
        (Icons.account_balance_outlined, 'Tuesday 29 December', 'Equity 0033', '236,400 SSP', 'Arrived'),
        (Icons.account_balance_outlined, 'Monday 28 December', 'Equity 0033', '195,030 SSP', 'Arrived'),
        (Icons.account_balance_outlined, 'Sunday 27 December', 'Equity 0033', '153,660 SSP', 'Arrived'),
      ]),
  'staff': (_) => const ListPage(title: 'Staff', label: 'Working now', figure: '3 of 4', action: 'Add someone', done: 'They would get an SMS to join your shop.', lines: [
        (null, 'Peter Ladu', 'Till 1. Can sell and give refunds to 5,000', '68,200', 'today'),
        (null, 'Mary Keji', 'Till 2. Can sell', '74,900', 'today'),
        (null, 'John Mabior', 'Stock. Cannot see money', '', null),
        (null, 'Akech Deng', 'Manager. Day off', '', null),
      ]),
  'payroll': (_) => const ListPage(title: 'Pay staff', label: 'December wages', figure: '520,000 SSP', note: 'Due tomorrow, 31 December', action: 'Pay all 4 people', done: 'Demo: all 4 people are paid and have their payslips.', lines: [
        (null, 'Akech Deng', 'To BeelaPay wallet', '180,000', 'SSP'),
        (null, 'Peter Ladu', 'To BeelaPay wallet, advance taken off', '115,000', 'SSP'),
        (null, 'Mary Keji', 'To mobile money', '120,000', 'SSP'),
        (null, 'John Mabior', 'To Kush Bank', '105,000', 'SSP'),
      ]),
  'customers': (_) => const ListPage(title: 'Customers', label: 'Bought in December', figure: '318 people', note: '41 came for the first time', action: 'Send them an offer', to: '/more/shopoffers', heading: 'Best customers', lines: [
        (null, 'Achol Deng', '14 visits', '96,300 SSP', null),
        (null, 'Acacia Hotel', '6 orders', '412,000 SSP', null),
        (null, 'Mary Lado', '9 visits', '71,800 SSP', null),
        (null, 'Garang Lual', '8 visits', '54,200 SSP', null),
      ]),
  'shoploan': (_) => ListPage(title: 'Business loan', label: 'You can borrow up to', figure: '1,200,000 SSP', note: 'Based on 3 months of sales', action: 'Ask for 600,000 SSP', done: 'Demo: your request is with the lender. They answer within a day.', extra: const Text('You pay back a small part of every sale. On a slow day you pay less.', style: TextStyle(height: 1.45)), heading: 'If you take 600,000 SSP', lines: const [
        (Icons.call_received_rounded, 'You get', 'Today', '600,000', 'SSP'),
        (Icons.receipt_long_outlined, 'It costs', 'The whole price', '42,000', 'SSP'),
        (Icons.percent_rounded, 'From each sale', 'Until it is paid back', '10%', null),
        (Icons.event_available_rounded, 'Done in about', 'At your usual sales', '5 weeks', null),
      ]),
  'shopoffers': (_) => const ListPage(title: 'Offers', label: 'Your offer brought in', figure: '64 people', note: '5% back on Sundays', action: 'Make a new offer', done: 'Demo: pick a discount, days and who sees it.', lines: [
        (Icons.campaign_outlined, '5% back on Sundays', 'Runs until 31 January', '64', 'used'),
        (Icons.school_outlined, 'Uniform and books together', 'Starts 4 January', 'Ready', null),
        (Icons.cake_outlined, 'Birthday gift, 1,000 SSP', 'Always on', '12', 'used'),
      ]),
  'reports': (_) => ListPage(title: 'Reports', label: 'December so far', figure: '4,862,000 SSP', note: '18% more than in November', action: 'Download December', done: 'The report would open as a PDF or spreadsheet.', extra: Columns(values: const [2.9, 3.3, 3.6, 3.8, 4.1, 4.86], labels: const ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], format: (v) => '$v M'), heading: 'December', lines: const [
        (Icons.point_of_sale_rounded, 'Sales', '842 payments', '4,862,000', 'SSP'),
        (Icons.percent_rounded, 'BeelaPay charges', 'On sales', '72,930', 'SSP'),
        (Icons.undo_rounded, 'Given back', '6 refunds', '31,400', 'SSP'),
        (Icons.schedule_rounded, 'Busiest time', 'Saturday', '16:00 to 18:00', null),
      ]),
};
