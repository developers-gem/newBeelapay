/**
 * What a customer can pay for on the web. The phone app has the same list in
 * mobile/lib/features/services/flows.dart. Company names are samples.
 * fields: [label, starting value or list to choose from]; options: [name, detail, price] or plain amounts.
 */
const networks = ['Nile Mobile', 'Equator Tel', 'Savanna Net'];
const own = '+211 912 555 010';

export const groups = [
  ['Send and receive', [
    ['Send money', '/payments'], ['Exchange', '/fx'], ['Pay a shop', '/pay'], ['request', 'Ask for money'], ['split', 'Split a bill'], ['Scheduled payments', '/more/scheduled'], ['cashout', 'Take out cash'], ['abroad', 'Send abroad'],
  ]],
  ['Bills and top-ups', [['airtime', 'Airtime'], ['data', 'Internet data'], ['electricity', 'Electricity'], ['water', 'Water'], ['tv', 'Television'], ['internet', 'Home internet'], ['school', 'School fees'], ['health', 'Health'], ['government', 'Government fees'], ['rent', 'Rent'], ['giving', 'Giving'], ['gifts', 'Gift cards']]],
  ['Travel', [['flight', 'Flights'], ['bus', 'Bus tickets'], ['boat', 'River boats'], ['hotel', 'Hotels']]],
  ['Save, borrow and protect', [['Anaya', '/anaya'], ['Loans', '/more/loans'], ['Insurance', '/more/insurance'], ['Grow money', '/more/grow'], ['Savings group', '/more/group'], ['Farm', '/more/farm']]],
];

const flow = (title, provider, fields, options, button, extra = {}) => ({ title, provider, fields, options, button, currency: 'SSP', ...extra });
export const flows = {
  airtime: flow('Airtime', ['Network', networks], [['Phone number', own]], [1000, 3000, 5000, 10000], 'Buy airtime'),
  data: flow('Internet data', ['Network', networks], [['Phone number', own]], [['1 GB', 'Works for 24 hours', 1500], ['5 GB', 'Works for 7 days', 6500], ['20 GB', 'Works for 30 days', 21000]], 'Buy data'),
  electricity: flow('Electricity', ['Company', ['Juba Power', 'Wau Electric']], [['Meter number', '0143 2218']], [10000, 20000, 50000], 'Buy electricity', { found: 'Nyandeng Deng, Plot 14, Hai Referendum', code: ['Type this into your meter', '4471 0926 1835 7702 6614'] }),
  water: flow('Water', ['Company', ['Juba City Water', 'White Nile Water']], [['Customer number', 'JCW-20881']], [['December bill', 'Due 5 January', 18400], ['Two months', 'November and December', 35200]], 'Pay water bill', { found: 'Nyandeng Deng, December bill: 18,400 SSP' }),
  tv: flow('Television', ['Company', ['StarView', 'Nile Vision']], [['Smart card number', '7024 118 553']], [['Basic', '40 channels, 1 month', 12000], ['Family', '85 channels, 1 month', 24000], ['Football and more', '110 channels, 1 month', 39000]], 'Pay for television'),
  internet: flow('Home internet', ['Company', ['Equator Fibre', 'Savanna Net Home']], [['Customer number', 'EF-30118']], [['Home 20', '20 Mbps, 30 days', 65000], ['Home 50', '50 Mbps, 30 days', 98000]], 'Pay for internet'),
  school: flow('School fees', ['School', ['Juba Hills Primary', 'Nile Secondary', 'Wau Academy']], [['Student number', 'JH-0418']], [['Full term', 'Term 1, 2027', 45000], ['Half now', 'The rest by 15 February', 22500], ['Term and uniform', 'Term 1 and one uniform', 58000]], 'Pay school fees', { found: 'Anaya Deng, Primary 2. Term 1 fees: 45,000 SSP' }),
  health: flow('Health', ['Clinic or pharmacy', ['Nile Pharmacy', 'Juba Family Clinic']], [['Bill or patient number', 'JFC-7731']], [['Check-up', '24 December', 15000], ['Check-up and medicine', 'Everything on the bill', 27500]], 'Pay health bill'),
  government: flow('Government fees', ['Office', ['National ID', 'City council', 'Revenue office']], [['Reference number', 'NID-2026-55810']], [['ID renewal', 'Ready in 14 days', 20000], ['ID renewal, fast', 'Ready in 3 days', 45000]], 'Pay fee', { code: ['Show this at the office', 'GOV-81-4407'] }),
  rent: flow('Rent', ['Landlord', ['Hai Cinema Flats', 'Deng Ayuel']], [['House or room', 'Flat 6B'], ['For month', ['January', 'February', 'March']]], [80000, 120000, 160000], 'Pay rent'),
  giving: flow('Giving', ['Give to', ['Emmanuel Parish', 'Juba Central Mosque', 'Clean Water Fund']], [['Message', 'With love from the Deng family']], [2000, 5000, 20000], 'Give'),
  gifts: flow('Gift cards', ['Gift card for', ['Konyo Fresh Market', 'Juba Books', 'Nile Pharmacy']], [['Send to', '+211 921 555 044'], ['Message', 'Happy birthday, Achol!']], [5000, 10000, 25000], 'Send gift card', { code: ['Gift code', 'KFM-88-2041'] }),
  flight: flow('Flights', ['From', ['Juba', 'Wau', 'Malakal']], [['To', ['Wau', 'Nairobi', 'Kampala', 'Malakal']], ['Date', ['Fri 8 January', 'Sat 9 January', 'Mon 11 January']], ['Passenger', 'Nyandeng Deng']], [['07:30 to 08:35', 'Savanna Air, one bag', 118], ['11:10 to 12:15', 'Nile Wings, one bag', 134], ['16:45 to 17:50', 'Savanna Air, two bags', 146]], 'Book flight', { currency: 'USD', code: ['Booking code', 'SVN 4KQ7'] }),
  bus: flow('Bus tickets', ['From', ['Juba', 'Bor', 'Yei']], [['To', ['Bor', 'Kampala', 'Yei', 'Rumbek']], ['Date', ['Tomorrow', 'Fri 8 January', 'Sat 9 January']]], [['06:00', 'Equator Coaches, 5 hours', 28000], ['09:30', 'Friendship Bus, 6 hours', 24000]], 'Buy ticket', { code: ['Show this to the driver', 'EQC-55-19'] }),
  boat: flow('River boats', ['From', ['Juba port', 'Bor', 'Malakal']], [['To', ['Bor', 'Malakal', 'Adok']], ['Date', ['Thu 7 January', 'Sun 10 January']]], [['Deck seat', 'Nile Queen, leaves 07:00', 32000], ['Cabin bed', 'Nile Queen, leaves 07:00', 74000]], 'Buy ticket', { code: ['Show this at the port', 'NQ-0071'] }),
  hotel: flow('Hotels', ['City', ['Juba', 'Wau', 'Nairobi']], [['Nights', ['1 night', '2 nights', '3 nights']], ['From', ['Fri 8 January', 'Sat 9 January']]], [['River Garden Lodge', 'Breakfast, by the Nile', 65], ['Acacia Hotel', 'Centre of town, pool', 92], ['Family Guest House', 'Kitchen, sleeps 4', 48]], 'Book room', { currency: 'USD', code: ['Booking code', 'RGL-3319'] }),
  abroad: flow('Send abroad', ['Country', ['Kenya', 'Uganda', 'United Kingdom', 'Australia']], [['To', 'Akuol Deng'], ['How they get it', ['Mobile money, in minutes', 'Bank account, tomorrow', 'Cash from an agent, in 1 hour']], ['Phone or account number', '+254 700 000 118']], [20, 50, 100, 200], 'Send abroad', { currency: 'USD', note: 'Sample prices and rates.' }),
  cashout: flow('Take out cash', ['Agent', ['Mama Sarah Shop, 300 m', 'Konyo Corner Agent, 850 m', 'Gudele Phone Centre, 1.2 km']], [], [10000, 25000, 50000, 100000], 'Get cash code', { code: ['Give this to the agent. It works for 30 minutes', '582 914'] }),
  request: flow('Ask for money', ['Ask', ['Achol Deng', 'Majok Garang', 'Garang Lual']], [['What is it for?', 'Lunch on Saturday']], [5000, 10000, 20000], 'Send request', { free: 'They have your request. Nothing moves until they agree.' }),
  split: flow('Split a bill', ['Split with', ['Achol and Majok', 'The whole family']], [['What was it?', 'Dinner by the river']], [30000, 60000, 90000], 'Send requests', { free: 'Everyone has a request for the same share.' }),
};
