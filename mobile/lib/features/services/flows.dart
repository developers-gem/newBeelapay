import 'package:flutter/material.dart';

/// What one service asks for. [FlowScreen] turns it into form, check, PIN and receipt.
class Flow {
  const Flow(this.title, this.icon, {this.intro, this.providersLabel = 'Choose a provider', this.providers = const [], this.fields = const [], this.found, this.offersLabel = 'Choose one', this.offers = const [], this.amounts = const [], this.amountLabel = 'Amount', this.currency = 'SSP', this.verb = 'Pay', this.done = 'Paid', this.code, this.doneNote, this.type = 'bill_payment', this.inward = false, this.pays = true, this.fee = 0});

  final String title;
  final IconData icon;
  final String? intro;
  final String providersLabel;
  final List<String> providers;
  final List<Ask> fields;

  /// What a look-up of the number returns: who it belongs to, and what is due.
  final (String, String)? found;
  final String offersLabel;
  final List<Offer> offers;

  /// Quick amounts in whole units. Empty with no [offers] means no amount is asked.
  final List<int> amounts;
  final String amountLabel;
  final String currency;
  final String verb;
  final String done;

  /// A code on the receipt, such as an electricity token: its label and value.
  final (String, String)? code;
  final String? doneNote;
  final String type;
  final bool inward;
  final bool pays;
  final int fee;
}

class Ask {
  const Ask(this.label, {this.initial = '', this.options = const [], this.number = false});
  final String label;
  final String initial;
  final List<String> options;
  final bool number;
}

class Offer {
  const Offer(this.name, this.note, this.price);
  final String name;
  final String note;
  final int price;
}

const _networks = ['Nile Mobile', 'Equator Tel', 'Savanna Net'];
const _cities = ['Juba', 'Wau', 'Malakal', 'Bor', 'Rumbek', 'Yei', 'Kampala', 'Nairobi'];
const _phone = Ask('Phone number', initial: '+211 912 555 010');

const flows = <String, Flow>{
  'airtime': Flow('Airtime', Icons.phone_in_talk_outlined, providersLabel: 'Network', providers: _networks, fields: [_phone], amounts: [1000, 3000, 5000, 10000], verb: 'Buy airtime', done: 'Airtime sent', type: 'airtime'),
  'data': Flow('Internet data', Icons.wifi_rounded, providersLabel: 'Network', providers: _networks, fields: [_phone], offersLabel: 'Data plan', offers: [Offer('1 GB', 'Works for 24 hours', 1500), Offer('5 GB', 'Works for 7 days', 6500), Offer('20 GB', 'Works for 30 days', 21000), Offer('Unlimited nights', '10 pm to 6 am, 30 days', 14000)], verb: 'Buy data', done: 'Data added', type: 'airtime'),
  'electricity': Flow('Electricity', Icons.lightbulb_outline_rounded, providers: ['Juba Power', 'Wau Electric'], fields: [Ask('Meter number', initial: '0143 2218', number: true)], found: ('Nyandeng Deng', 'Plot 14, Hai Referendum. Prepaid meter'), amounts: [10000, 20000, 50000], verb: 'Buy electricity', done: 'Electricity bought', code: ('Type this into your meter', '4471 0926 1835 7702 6614')),
  'water': Flow('Water', Icons.water_drop_outlined, providers: ['Juba City Water', 'White Nile Water'], fields: [Ask('Customer number', initial: 'JCW-20881')], found: ('Nyandeng Deng', 'December bill: 18,400 SSP, due 5 January'), offersLabel: 'What to pay', offers: [Offer('December bill', 'Due 5 January', 18400), Offer('Two months', 'November and December', 35200)], verb: 'Pay water bill', done: 'Water bill paid'),
  'tv': Flow('Television', Icons.tv_rounded, providers: ['StarView', 'Nile Vision'], fields: [Ask('Smart card number', initial: '7024 118 553', number: true)], found: ('Nyandeng Deng', 'Family package, ends 31 December'), offersLabel: 'Package', offers: [Offer('Basic', '40 channels, 1 month', 12000), Offer('Family', '85 channels, 1 month', 24000), Offer('Football and more', '110 channels, 1 month', 39000)], verb: 'Pay for television', done: 'Television paid'),
  'school': Flow('School fees', Icons.school_outlined, providersLabel: 'School', providers: ['Juba Hills Primary', 'Nile Secondary', 'Wau Academy'], fields: [Ask('Student number', initial: 'JH-0418')], found: ('Anaya Deng, Primary 2', 'Term 1 fees: 45,000 SSP, due Friday'), offersLabel: 'What to pay', offers: [Offer('Full term', 'Term 1, 2027', 45000), Offer('Half now', 'The rest by 15 February', 22500), Offer('Term and uniform', 'Term 1 and one uniform', 58000)], verb: 'Pay school fees', done: 'School fees paid', type: 'school_fees'),
  'health': Flow('Health', Icons.local_hospital_outlined, providersLabel: 'Clinic or pharmacy', providers: ['Nile Pharmacy', 'Juba Family Clinic', 'Mother and Child Hospital'], fields: [Ask('Bill or patient number', initial: 'JFC-7731')], found: ('Nyandeng Deng', 'Check-up and medicine, 24 December'), offersLabel: 'What to pay', offers: [Offer('Check-up', 'Dr. Lual, 24 December', 15000), Offer('Check-up and medicine', 'Everything on the bill', 27500)], verb: 'Pay health bill', done: 'Health bill paid'),
  'government': Flow('Government fees', Icons.account_balance_outlined, providersLabel: 'Office', providers: ['National ID', 'Traffic police', 'City council', 'Revenue office'], fields: [Ask('Reference number', initial: 'NID-2026-55810')], found: ('National ID renewal', 'For Nyandeng Deng'), offersLabel: 'What to pay', offers: [Offer('ID renewal', 'Ready in 14 days', 20000), Offer('ID renewal, fast', 'Ready in 3 days', 45000)], verb: 'Pay fee', done: 'Fee paid', code: ('Show this at the office', 'GOV-81-4407')),
  'rent': Flow('Rent', Icons.home_work_outlined, providersLabel: 'Landlord', providers: ['Hai Cinema Flats', 'Deng Ayuel', 'Someone new'], fields: [Ask('House or room', initial: 'Flat 6B'), Ask('For month', options: ['January', 'February', 'March'])], amounts: [80000, 120000, 160000], verb: 'Pay rent', done: 'Rent paid'),
  'giving': Flow('Giving', Icons.volunteer_activism_outlined, intro: 'Give to your church, mosque or a cause you trust.', providersLabel: 'Give to', providers: ['Emmanuel Parish', 'Juba Central Mosque', 'Clean Water Fund'], fields: [Ask('Message', initial: 'With love from the Deng family')], amounts: [2000, 5000, 20000], verb: 'Give', done: 'Thank you for giving', type: 'giving'),
  'internet': Flow('Home internet', Icons.router_outlined, providers: ['Equator Fibre', 'Savanna Net Home'], fields: [Ask('Customer number', initial: 'EF-30118')], found: ('Nyandeng Deng', 'Home 20 Mbps, ends 2 January'), offersLabel: 'Plan', offers: [Offer('Home 20', '20 Mbps, 30 days', 65000), Offer('Home 50', '50 Mbps, 30 days', 98000)], verb: 'Pay for internet', done: 'Internet paid'),
  'gifts': Flow('Gift cards', Icons.card_giftcard_rounded, providersLabel: 'Gift card for', providers: ['Konyo Fresh Market', 'Juba Books', 'Nile Pharmacy'], fields: [Ask('Send to', initial: '+211 921 555 044'), Ask('Message', initial: 'Happy birthday, Achol!')], amounts: [5000, 10000, 25000], verb: 'Send gift card', done: 'Gift card sent', code: ('Gift code', 'KFM-88-2041'), type: 'gift'),

  'flight': Flow('Flights', Icons.flight_takeoff_rounded, providersLabel: 'From', providers: ['Juba', 'Wau', 'Malakal'], fields: [Ask('To', options: ['Wau', 'Nairobi', 'Kampala', 'Malakal']), Ask('Date', options: ['Fri 8 January', 'Sat 9 January', 'Mon 11 January']), Ask('Passenger', initial: 'Nyandeng Deng')], offersLabel: 'Flights that day', offers: [Offer('07:30 to 08:35', 'Savanna Air, one bag', 118), Offer('11:10 to 12:15', 'Nile Wings, one bag', 134), Offer('16:45 to 17:50', 'Savanna Air, two bags', 146)], currency: 'USD', verb: 'Book flight', done: 'Flight booked', code: ('Booking code', 'SVN 4KQ7'), type: 'travel'),
  'bus': Flow('Bus tickets', Icons.directions_bus_outlined, providersLabel: 'From', providers: ['Juba', 'Bor', 'Yei'], fields: [Ask('To', options: ['Bor', 'Kampala', 'Yei', 'Rumbek']), Ask('Date', options: ['Tomorrow', 'Fri 8 January', 'Sat 9 January']), Ask('Seats', options: ['1 seat', '2 seats', '3 seats'])], offersLabel: 'Buses that day', offers: [Offer('06:00', 'Equator Coaches, 5 hours', 28000), Offer('09:30', 'Friendship Bus, 6 hours', 24000), Offer('21:00', 'Equator Coaches, night bus', 26000)], verb: 'Buy ticket', done: 'Ticket bought', code: ('Show this to the driver', 'EQC-55-19'), type: 'travel'),
  'boat': Flow('River boats', Icons.directions_boat_outlined, providersLabel: 'From', providers: ['Juba port', 'Bor', 'Malakal'], fields: [Ask('To', options: ['Bor', 'Malakal', 'Adok']), Ask('Date', options: ['Thu 7 January', 'Sun 10 January'])], offersLabel: 'Boats that day', offers: [Offer('Deck seat', 'Nile Queen, leaves 07:00', 32000), Offer('Cabin bed', 'Nile Queen, leaves 07:00', 74000)], verb: 'Buy ticket', done: 'Ticket bought', code: ('Show this at the port', 'NQ-0071'), type: 'travel'),
  'hotel': Flow('Hotels', Icons.hotel_outlined, providersLabel: 'City', providers: _cities, fields: [Ask('Nights', options: ['1 night', '2 nights', '3 nights']), Ask('From', options: ['Fri 8 January', 'Sat 9 January'])], offersLabel: 'Places to stay', offers: [Offer('River Garden Lodge', 'Breakfast, by the Nile', 65), Offer('Acacia Hotel', 'Centre of town, pool', 92), Offer('Family Guest House', 'Kitchen, sleeps 4', 48)], currency: 'USD', verb: 'Book room', done: 'Room booked', code: ('Booking code', 'RGL-3319'), type: 'travel'),

  'request': Flow('Ask for money', Icons.call_received_rounded, intro: 'They get a message with a Pay button. Nothing moves until they agree.', providersLabel: 'Ask', providers: ['Achol Deng', 'Majok Garang', 'Garang Lual', 'Mama Rebecca'], fields: [Ask('What is it for?', initial: 'Lunch on Saturday')], amounts: [5000, 10000, 20000], verb: 'Send request', done: 'Request sent', pays: false),
  'split': Flow('Split a bill', Icons.call_split_rounded, intro: 'Everyone gets a request for the same share.', providersLabel: 'Split with', providers: ['Achol and Majok', 'The whole family', 'Football team'], fields: [Ask('What was it?', initial: 'Dinner by the river')], amounts: [30000, 60000, 90000], amountLabel: 'Whole bill', verb: 'Send requests', done: 'Requests sent', pays: false),
  'cashout': Flow('Take out cash', Icons.payments_outlined, intro: 'Show the code to any BeelaPay agent. It works for 30 minutes.', providersLabel: 'Agent', providers: ['Mama Sarah Shop, 300 m', 'Konyo Corner Agent, 850 m', 'Gudele Phone Centre, 1.2 km'], amounts: [10000, 25000, 50000, 100000], verb: 'Get cash code', done: 'Your code is ready', code: ('Give this to the agent', '582 914'), type: 'cash_out'),
  'cashin': Flow('Add cash', Icons.add_card_rounded, intro: 'Give cash to an agent and it is in your wallet at once.', providersLabel: 'Agent', providers: ['Mama Sarah Shop, 300 m', 'Konyo Corner Agent, 850 m'], amounts: [10000, 25000, 50000], verb: 'Get code', done: 'Show this code', code: ('Give this to the agent with the cash', '204 731'), pays: false),

  // The agent's own work.
  'agent-in': Flow('Cash in', Icons.south_west_rounded, fields: [Ask('Customer’s phone number', initial: '+211 921 555 044')], found: ('Achol Deng', 'Identity verified'), amounts: [10000, 25000, 50000, 100000], amountLabel: 'Cash you received', verb: 'Add to their wallet', done: 'Cash in complete', doneNote: 'You earned 250 SSP. The customer got a text message.', pays: false),
  'agent-out': Flow('Cash out', Icons.north_east_rounded, fields: [Ask('Customer’s code', initial: '582 914')], found: ('Nyandeng Deng', 'Give 25,000 SSP in cash'), offersLabel: 'Pay out', offers: [Offer('25,000 SSP', 'Count it in front of the customer', 25000)], verb: 'I have given the cash', done: 'Cash out complete', doneNote: 'You earned 300 SSP. Your float went up by 25,000 SSP.', pays: false),
  'agent-new': Flow('Open an account', Icons.person_add_alt_rounded, intro: 'For someone without a smartphone. They get *247# at once.', fields: [Ask('Full name', initial: 'Abuk Garang'), Ask('Phone number', initial: '+211 928 555 173'), Ask('ID type', options: ['National ID', 'Passport', 'Refugee ID', 'Letter from the chief']), Ask('ID number', initial: 'NID-7719203')], verb: 'Open account', done: 'Account opened', doneNote: 'You earned 1,000 SSP. Abuk can dial *247# now.', pays: false),
  'agent-bill': Flow('Pay a bill for someone', Icons.receipt_long_outlined, providersLabel: 'Bill', providers: ['Juba Power', 'Juba City Water', 'StarView', 'School fees'], fields: [Ask('Account number', initial: '0143 2218')], found: ('Mary Achan', 'Prepaid meter, Munuki'), amounts: [5000, 10000, 20000], amountLabel: 'Cash you received', verb: 'Pay the bill', done: 'Bill paid', code: ('Give this to the customer', '9920 4417 0385 2216 7740'), doneNote: 'You earned 150 SSP.', pays: false),
  'agent-float': Flow('Get more float', Icons.account_balance_wallet_outlined, providersLabel: 'From', providers: ['My bank account', 'My BeelaPay wallet', 'Super agent: Konyo Corner'], amounts: [200000, 500000, 1000000], verb: 'Ask for float', done: 'Float requested', doneNote: 'It usually arrives within 10 minutes.', pays: false),

  // Business.
  'invoice': Flow('New invoice', Icons.request_quote_outlined, fields: [Ask('Customer', initial: 'Juba Hills Primary'), Ask('For', initial: '40 exercise books'), Ask('Pay by', options: ['In 7 days', 'In 14 days', 'In 30 days'])], amounts: [60000, 120000, 250000], verb: 'Send invoice', done: 'Invoice sent', code: ('Invoice', 'INV-0047'), doneNote: 'They can pay from the link, by QR code or with *247#.', pays: false),
  'paylink': Flow('Payment link', Icons.link_rounded, intro: 'Share it on WhatsApp, SMS or Facebook.', fields: [Ask('What is it for?', initial: 'Holiday food box')], amounts: [15000, 35000, 60000], verb: 'Make link', done: 'Link ready', code: ('Share this', 'beela.pay/deng/food-box'), pays: false),
  'supplier': Flow('Pay a supplier', Icons.local_shipping_outlined, providersLabel: 'Supplier', providers: ['Kampala Wholesale', 'Nile Grain Traders', 'Juba Packaging'], fields: [Ask('Reference', initial: 'Delivery 24 December')], amounts: [80000, 150000, 300000], verb: 'Pay supplier', done: 'Supplier paid', pays: false),
};
