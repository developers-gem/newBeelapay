import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme/beelapay_theme.dart';
import '../../core/widgets/kit.dart';

typedef Service = (IconData, String, String);

const topServices = <Service>[
  (Icons.phone_in_talk_outlined, 'Airtime', '/do/airtime'),
  (Icons.lightbulb_outline_rounded, 'Electricity', '/do/electricity'),
  (Icons.school_outlined, 'School fees', '/do/school'),
  (Icons.public_rounded, 'Abroad', '/more/abroad'),
  (Icons.child_care_rounded, 'Anaya', '/savings'),
  (Icons.handshake_outlined, 'Loans', '/more/loans'),
  (Icons.payments_outlined, 'Take cash', '/do/cashout'),
];

const allServices = <String, List<Service>>{
  'Send and receive': [
    (Icons.north_east_rounded, 'Send money', '/send-money'),
    (Icons.public_rounded, 'Send abroad', '/more/abroad'),
    (Icons.call_received_rounded, 'Ask for money', '/do/request'),
    (Icons.call_split_rounded, 'Split a bill', '/do/split'),
    (Icons.currency_exchange_rounded, 'Exchange', '/fx'),
    (Icons.event_repeat_rounded, 'Scheduled', '/more/scheduled'),
    (Icons.payments_outlined, 'Take out cash', '/do/cashout'),
    (Icons.add_card_rounded, 'Add cash', '/do/cashin'),
    (Icons.storefront_outlined, 'Agents near me', '/more/agents'),
  ],
  'Bills and top-ups': [
    (Icons.phone_in_talk_outlined, 'Airtime', '/do/airtime'),
    (Icons.wifi_rounded, 'Data', '/do/data'),
    (Icons.lightbulb_outline_rounded, 'Electricity', '/do/electricity'),
    (Icons.water_drop_outlined, 'Water', '/do/water'),
    (Icons.tv_rounded, 'Television', '/do/tv'),
    (Icons.router_outlined, 'Home internet', '/do/internet'),
    (Icons.school_outlined, 'School fees', '/do/school'),
    (Icons.local_hospital_outlined, 'Health', '/do/health'),
    (Icons.account_balance_outlined, 'Government', '/do/government'),
    (Icons.home_work_outlined, 'Rent', '/do/rent'),
    (Icons.volunteer_activism_outlined, 'Giving', '/do/giving'),
    (Icons.card_giftcard_rounded, 'Gift cards', '/do/gifts'),
  ],
  'Travel': [
    (Icons.flight_takeoff_rounded, 'Flights', '/do/flight'),
    (Icons.directions_bus_outlined, 'Bus', '/do/bus'),
    (Icons.directions_boat_outlined, 'River boats', '/do/boat'),
    (Icons.hotel_outlined, 'Hotels', '/do/hotel'),
  ],
  'Save, borrow and protect': [
    (Icons.child_care_rounded, 'Anaya', '/savings'),
    (Icons.trending_up_rounded, 'Grow money', '/more/grow'),
    (Icons.handshake_outlined, 'Loans', '/more/loans'),
    (Icons.speed_rounded, 'Credit score', '/more/score'),
    (Icons.umbrella_outlined, 'Insurance', '/more/insurance'),
    (Icons.groups_outlined, 'Savings group', '/more/group'),
  ],
  'Understand your money': [
    (Icons.insights_rounded, 'Money health', '/more/insights'),
    (Icons.description_outlined, 'Statements', '/more/statements'),
    (Icons.auto_awesome_outlined, 'Ask BeelaPay', '/more/assistant'),
    (Icons.card_membership_rounded, 'Rewards', '/more/rewards'),
  ],
  'Community': [
    (Icons.family_restroom_rounded, 'Family hub', '/more/familyhub'),
    (Icons.agriculture_outlined, 'Farm', '/more/farm'),
    (Icons.shopping_bag_outlined, 'Market', '/more/market'),
    (Icons.flight_land_rounded, 'Money from abroad', '/more/diaspora'),
  ],
};

class ServiceGrid extends StatelessWidget {
  const ServiceGrid(this.items, {super.key});
  final List<Service> items;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, box) => Wrap(
          runSpacing: 16,
          children: [
            for (final (icon, label, route) in items)
              SizedBox(
                width: box.maxWidth / 4,
                child: InkWell(
                  borderRadius: BorderRadius.circular(14),
                  onTap: () => context.push(route),
                  child: Column(children: [
                    Glyph(icon, size: 52),
                    const SizedBox(height: 6),
                    Text(label, textAlign: TextAlign.center, maxLines: 2, style: const TextStyle(fontSize: 12.5, height: 1.2, fontWeight: FontWeight.w600, color: BeelapayColors.ink700)),
                  ]),
                ),
              ),
          ],
        ),
      );
}

class ServicesScreen extends StatefulWidget {
  const ServicesScreen({super.key});
  @override
  State<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends State<ServicesScreen> {
  String _find = '';

  @override
  Widget build(BuildContext context) {
    final found = [for (final e in allServices.entries) (e.key, [for (final s in e.value) if (s.$2.toLowerCase().contains(_find.toLowerCase())) s])].where((e) => e.$2.isNotEmpty).toList();
    return HeroPage(
      title: 'All services',
      children: [
        TextField(onChanged: (v) => setState(() => _find = v.trim()), decoration: const InputDecoration(prefixIcon: Icon(Icons.search_rounded), hintText: 'Search, for example “school”')),
        for (final (name, items) in found) ...[Heading(name), Panel(padding: const EdgeInsets.fromLTRB(8, 18, 8, 16), children: [ServiceGrid(items)])],
        if (found.isEmpty) const Padding(padding: EdgeInsets.only(top: 40), child: Text('Nothing matches that. Try a shorter word.', textAlign: TextAlign.center)),
      ],
    );
  }
}
