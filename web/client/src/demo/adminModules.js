const onOff = [{ label: 'Pause', to: 'Paused', when: ['Live'] }, { label: 'Make live', to: 'Live', when: ['Paused', 'Draft', 'Testing'] }];

export default {
  'app-content': {
    title: 'App content', description: 'What people see in the phone app, changed without a new app version.',
    stats: [['Banners showing', '2'], ['Services on the home screen', '8'], ['Newest app version', '1.0.0']],
    tabs: [
      { name: 'Home banners', columns: ['Banner', 'Opens', 'Shown to', 'From', 'Status'], rows: [['Pay school fees in one minute', 'School fees', 'Parents', '2 January', 'Live'], ['Start Anaya with 1,000 SSP', 'Anaya', 'Everyone', '15 December', 'Live'], ['Bring a friend, both get 1,000 SSP', 'Rewards', 'Everyone', '10 January', 'Draft']], actions: onOff, add: { label: 'New banner', fields: [['Banner', 'Electricity without a queue'], ['Opens', ['Electricity', 'Airtime', 'School fees', 'Loans']], ['Shown to', ['Everyone', 'Parents', 'Shops', 'New customers']], ['From', '5 January']], status: 'Draft' } },
      { name: 'Services shown', columns: ['Service', 'Place', 'Opened this week', 'Status'], rows: [['Airtime', 'Home, 1st', '4,120', 'Live'], ['Electricity', 'Home, 2nd', '2,986', 'Live'], ['School fees', 'Home, 3rd', '1,874', 'Live'], ['Send abroad', 'Home, 4th', '611', 'Live'], ['Flights', 'All services', '92', 'Live'], ['Savings group', 'All services', '340', 'Testing']], actions: onOff },
      { name: 'App versions', columns: ['Version', 'Phone', 'People using it', 'Status'], rows: [['1.0.0', 'Android', '1,043', 'Live'], ['1.0.0', 'iPhone', '181', 'Live'], ['1.1.0', 'Android', '12 testers', 'Testing']], actions: [{ label: 'Make live', to: 'Live', when: ['Testing'] }] },
    ],
  },
  messages: {
    title: 'Messages', description: 'Texts sent by SMS, in the app and by email. Words in {brackets} are filled in for each person.',
    stats: [['Sent today', '3,418'], ['Arrived', '99.1%'], ['Usual time to arrive', '4 seconds']],
    tabs: [
      { name: 'Templates', columns: ['Message', 'Text', 'Way', 'Status'], rows: [['Money received', '{name} sent you {amount}. Your balance is {balance}.', 'SMS and app', 'Live'], ['One-time code', '{code} is your BeelaPay code. Never share it.', 'SMS', 'Live'], ['Bill is due', '{bill} is due {day}: {amount}. Pay in the app or dial *247#.', 'SMS and app', 'Live'], ['Family limit reached', '{name} has used {percent} of this week’s limit.', 'App', 'Live'], ['Card on its way', 'Your {card} is on its way.', 'App and email', 'Draft']], actions: onOff, add: { label: 'New message', fields: [['Message', 'Agent nearby'], ['Text', 'A new agent opened near you: {agent}.'], ['Way', ['SMS', 'App', 'SMS and app']]], status: 'Draft' } },
      { name: 'Send to many', columns: ['Message', 'To', 'People', 'When', 'Status'], rows: [['Happy new year', 'Everyone', '1,284', '1 January, 08:00', 'Scheduled'], ['School fees open', 'Parents', '412', '28 December', 'Sent']], actions: [{ label: 'Cancel', to: 'Cancelled', when: ['Scheduled'], danger: true }], add: { label: 'Write to many', fields: [['Message', 'New service: savings groups'], ['To', ['Everyone', 'Parents', 'Shops', 'Agents']], ['People', '1,284'], ['When', '6 January, 09:00']], status: 'Scheduled' } },
    ],
  },
  languages: {
    title: 'Languages', description: 'The app, *247#, texts and receipts. Missing words fall back to English.', note: 'Sample progress. Translators check every word before a language goes live.',
    bars: { title: 'Words translated', unit: '%', rows: [['English', 100], ['Juba Arabic', 86], ['Dinka', 64], ['Nuer', 48], ['Swahili', 41], ['French', 12]] },
    tabs: [{ name: 'Languages', columns: ['Language', 'Where', 'People using it', 'Status'], rows: [['English', 'App, *247#, SMS', '1,011', 'Live'], ['Juba Arabic', 'App, *247#', '198', 'Testing'], ['Dinka', '*247#', '75', 'Testing'], ['Nuer', '', '0', 'Draft'], ['Swahili', '', '0', 'Draft'], ['French', '', '0', 'Draft']], actions: onOff }],
  },
  billers: {
    title: 'Bills and top-ups', description: 'Everyone a customer can pay: electricity, water, schools, television, tickets.', note: 'All names are samples. No company has signed yet.',
    stats: [['Paid today', '6,214,000 SSP', '812 bills'], ['Went through', '98.7%'], ['Companies', '9']],
    tabs: [
      { name: 'Companies', columns: ['Company', 'Kind', 'Connected by', 'Paid this month', 'Status'], rows: [['Juba Power', 'Electricity', 'Direct link', '41,200,000 SSP', 'Live'], ['Wau Electric', 'Electricity', 'Daily file', '6,310,000 SSP', 'Live'], ['Juba City Water', 'Water', 'Daily file', '9,850,000 SSP', 'Live'], ['StarView', 'Television', 'Direct link', '12,480,000 SSP', 'Live'], ['Nile Vision', 'Television', 'Direct link', '3,100,000 SSP', 'Paused'], ['Juba Hills Primary', 'School', 'BeelaPay shop', '18,720,000 SSP', 'Live'], ['Nile Secondary', 'School', 'BeelaPay shop', '14,050,000 SSP', 'Live'], ['Equator Coaches', 'Bus', 'Direct link', '2,940,000 SSP', 'Testing'], ['Savanna Air', 'Flights', 'Direct link', 'USD 4,130', 'Testing']], actions: onOff, add: { label: 'Add a company', fields: [['Company', 'White Nile Water'], ['Kind', ['Electricity', 'Water', 'Television', 'School', 'Travel', 'Government']], ['Connected by', ['Direct link', 'Daily file', 'BeelaPay shop']], ['Paid this month', '0 SSP']], status: 'Testing' } },
      { name: 'Went wrong today', columns: ['Bill', 'Customer', 'Amount', 'Reason', 'Status'], rows: [['Juba Power, 0143 9920', 'Lado Kenyi', '10,000 SSP', 'Meter number not found', 'Refunded'], ['StarView, 7024 881 130', 'Atong Riek', '24,000 SSP', 'No answer from StarView', 'Waiting']], actions: [{ label: 'Try again', to: 'Paid', when: ['Waiting'] }, { label: 'Refund', to: 'Refunded', when: ['Waiting'] }] },
    ],
  },
  agents: {
    title: 'Agents', description: 'Shops that take cash in, give cash out and open accounts for people without a smartphone.', note: 'Sample agents.',
    stats: [['Active agents', '46', '5 waiting for approval'], ['Cash in today', '8,410,000 SSP'], ['Cash out today', '6,120,000 SSP'], ['Paid to agents, December', '1,284,000 SSP']],
    chart: { title: 'Accounts opened by agents', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [18, 41, 77, 112, 168, 224] },
    tabs: [
      { name: 'Agents', columns: ['Agent', 'Area', 'Float left', 'Today', 'Earned, December', 'Status'], rows: [['Konyo Corner Agent', 'Konyo Konyo, Juba', '1,840,000 SSP', '62 visits', '118,400 SSP', 'Super agent'], ['Mama Sarah Shop', 'Hai Referendum, Juba', '412,000 SSP', '38 visits', '64,250 SSP', 'Active'], ['Gudele Phone Centre', 'Gudele, Juba', '96,000 SSP', '29 visits', '41,900 SSP', 'Low float'], ['Wau Market Agent', 'Wau', '530,000 SSP', '24 visits', '38,100 SSP', 'Active'], ['Bor River Store', 'Bor', '61,000 SSP', '17 visits', '22,700 SSP', 'Low float']], actions: [{ label: 'Send float', to: 'Active', when: ['Low float'] }, { label: 'Pause', to: 'Paused', when: ['Active'] }, { label: 'Start again', to: 'Active', when: ['Paused'] }] },
      { name: 'Want to join', columns: ['Shop', 'Owner', 'Area', 'Papers', 'Status'], rows: [['Pitia Store', 'Emmanuel Pitia', 'Gudele, Juba', 'Complete', 'Waiting'], ['Yei Road Kiosk', 'Modi Laku', 'Juba', 'Tax paper missing', 'Waiting'], ['Malakal Port Shop', 'Nyakim Gatwech', 'Malakal', 'Complete', 'Waiting']], actions: [{ label: 'Approve', to: 'Approved', when: ['Waiting'] }, { label: 'Turn down', to: 'Turned down', when: ['Waiting'], danger: true }] },
      { name: 'What agents earn', columns: ['Service', 'Agent earns', 'Customer pays'], rows: [['Cash in', '0.5%', 'Nothing'], ['Cash out', '1.2%', '1.5%'], ['Open an account', '1,000 SSP', 'Nothing'], ['Pay a bill', '150 SSP', 'Nothing']] },
    ],
  },
  lending: {
    title: 'Loans', description: 'Requests, money lent and repayments. BeelaPay brings the customer, a licensed lender lends.', note: 'Sample figures and lenders. Lending starts only with a licence or a licensed partner.',
    stats: [['Lent now', '38,400,000 SSP', '412 loans'], ['Paid back on time', '94.6%'], ['Late over 30 days', '2.1%'], ['Waiting for a decision', '4']],
    chart: { title: 'Lent each month (million SSP)', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [3.1, 4.8, 6.2, 7.4, 8.9, 10.6], format: 'million SSP' },
    tabs: [
      { name: 'Requests', columns: ['Request', 'Customer', 'Amount', 'For', 'Score', 'Status'], rows: [['LN-3094', 'Majok Garang', '150,000 SSP', 'Business stock', '736', 'Waiting'], ['LN-3093', 'Achan Mayen', '60,000 SSP', 'School fees', '688', 'Waiting'], ['LN-3092', 'Kuol Atem', '250,000 SSP', 'Business stock', '571', 'Waiting'], ['LN-3091', 'Rebecca Bul', '40,000 SSP', 'Health', '702', 'Waiting'], ['LN-3088', 'Mary Lado', '120,000 SSP', 'Business stock', '751', 'Approved']], actions: [{ label: 'Approve', to: 'Approved', when: ['Waiting'] }, { label: 'Turn down', to: 'Turned down', when: ['Waiting'], danger: true }] },
      { name: 'Products', columns: ['Product', 'Amount', 'Time', 'Lowest score', 'Status'], rows: [['Everyday loan', 'Up to 300,000 SSP', '1 to 6 months', '600', 'Live'], ['School loan', 'Up to 200,000 SSP', '3 to 5 months', '620', 'Live'], ['Stock loan for shops', 'Up to 1,200,000 SSP', 'From each sale', '650', 'Live'], ['Season loan for farmers', 'Up to 150,000 SSP', 'Until harvest', '580', 'Testing']], actions: onOff, add: { label: 'New product', fields: [['Product', 'Solar home loan'], ['Amount', 'Up to 180,000 SSP'], ['Time', '6 to 12 months'], ['Lowest score', '640']], status: 'Draft' } },
      { name: 'Late', columns: ['Loan', 'Customer', 'Late by', 'Owes', 'Status'], rows: [['LN-2871', 'Dut Machar', '34 days', '18,200 SSP', 'Late'], ['LN-2907', 'Stella Loro', '12 days', '7,900 SSP', 'Reminded']], actions: [{ label: 'Remind', to: 'Reminded', when: ['Late'] }, { label: 'New plan', to: 'New plan', when: ['Late', 'Reminded'] }] },
    ],
  },
  insurance: {
    title: 'Insurance', description: 'Cover sold in the app, and claims.', note: 'Sample products. A licensed insurer will provide the real cover.',
    stats: [['Families covered', '286'], ['Paid in, December', '1,130,000 SSP'], ['Claims waiting', '3'], ['Usual time to answer', '1.8 days']],
    tabs: [
      { name: 'Claims', columns: ['Claim', 'Customer', 'What happened', 'Amount', 'Status'], rows: [['CL-2208', 'Nyandeng Deng', 'Malaria treatment', '18,500 SSP', 'Waiting'], ['CL-2207', 'Garang Lual', 'Shop flooded', '240,000 SSP', 'Waiting'], ['CL-2205', 'Ayen Koang', 'Broken phone screen', '16,000 SSP', 'Waiting'], ['CL-2198', 'Lual Atem', 'Hospital, 3 nights', '92,000 SSP', 'Paid']], actions: [{ label: 'Pay claim', to: 'Paid', when: ['Waiting'] }, { label: 'Ask for papers', to: 'Papers needed', when: ['Waiting'] }] },
      { name: 'Products', columns: ['Product', 'Each month', 'Pays up to', 'Sold', 'Status'], rows: [['Family health', '2,800 SSP', '500,000 SSP', '188', 'Live'], ['Shop and stock', '4,500 SSP', '800,000 SSP', '41', 'Live'], ['Crop', '3,200 SSP', '250,000 SSP', '34', 'Live'], ['Phone', '1,200 SSP', '60,000 SSP', '23', 'Live'], ['Funeral', '900 SSP', '300,000 SSP', '0', 'Draft']], actions: onOff },
    ],
  },
  families: {
    title: 'Families and Anaya', description: 'Shared wallets, limits and Anaya across all families. Private wallets stay private.',
    stats: [['Families', '342', '1,108 people'], ['In shared wallets', '64,200,000 SSP'], ['Saved with Anaya', '21,940,000 SSP', '418 children'], ['Interest paid, December', '53,800 SSP']],
    chart: { title: 'Saved with Anaya (million SSP)', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [2.4, 5.1, 8.7, 13.2, 17.5, 21.9], format: 'million SSP' },
    tabs: [
      { name: 'Families', columns: ['Family', 'Family lead', 'People', 'Shared wallet', 'Status'], rows: [['Deng household', 'Nyandeng Deng', '4', '186,000 SSP', 'Active'], ['Lado family', 'Mary Lado', '5', '92,400 SSP', 'Active'], ['Atem and Yar', 'Kuol Atem', '3', '41,000 SSP', 'Active'], ['Riek home', 'Atong Riek', '5', '0 SSP', 'Paused']], actions: [{ label: 'Pause', to: 'Paused', when: ['Active'] }, { label: 'Start again', to: 'Active', when: ['Paused'] }] },
      { name: 'Automatic saving', columns: ['Day', 'Plans', 'Moved', 'Not enough money', 'Status'], rows: [['5 December', '176', '1,942,000 SSP', '9', 'Finished'], ['1 December', '121', '1,310,000 SSP', '4', 'Finished'], ['5 January', '184', '2,020,000 SSP planned', '', 'Scheduled']] },
    ],
  },
  remittance: {
    title: 'Money from abroad', description: 'Transfers from family overseas, how they are split, and each route.', note: 'Sample routes and rates. Each country needs its own licence or partner.',
    stats: [['Received, December', '84,300,000 SSP', '1,026 transfers'], ['Usual time', '6 minutes'], ['Split for school or health', '38%']],
    bars: { title: 'Where it comes from', unit: '%', rows: [['United Kingdom', 31], ['Australia', 24], ['United States', 19], ['Kenya', 14], ['Uganda', 12]] },
    tabs: [{ name: 'Routes', columns: ['Route', 'Customer’s rate', 'Our margin', 'Time', 'Status'], rows: [['GBP to SSP', '1,636', '1.2%', 'Minutes', 'Testing'], ['AUD to SSP', '849', '1.3%', 'Minutes', 'Testing'], ['USD to SSP', '1,276', '1.5%', 'Minutes', 'Testing'], ['KES to SSP', '9.98', '1.0%', '1 hour', 'Draft'], ['UGX to SSP', '0.35', '1.0%', '1 hour', 'Draft']], actions: onOff }],
  },
  farm: {
    title: 'Farm finance', description: 'Cooperatives, harvest payments, seed vouchers and season loans.', note: 'Sample cooperatives.',
    stats: [['Farmers', '640'], ['Paid for harvests', '18,600,000 SSP'], ['Vouchers used', '71%']],
    tabs: [
      { name: 'Cooperatives', columns: ['Cooperative', 'Place', 'Farmers', 'Paid this season', 'Status'], rows: [['Bor Farmers’ Co-operative', 'Bor', '312', '9,480,000 SSP', 'Active'], ['Yei Coffee Growers', 'Yei', '188', '6,200,000 SSP', 'Active'], ['Aweil Rice Union', 'Aweil', '140', '2,920,000 SSP', 'Active']], add: { label: 'Add a cooperative', fields: [['Cooperative', 'Torit Honey Group'], ['Place', 'Torit'], ['Farmers', '44'], ['Paid this season', '0 SSP']], status: 'Active' } },
      { name: 'Vouchers', columns: ['Voucher', 'For', 'Given', 'Used', 'Status'], rows: [['SEED-27', 'Sorghum and maize seed', '400', '291', 'Active'], ['TOOL-12', 'Hand tools', '150', '98', 'Active']], actions: [{ label: 'Close', to: 'Closed', when: ['Active'] }] },
    ],
  },
  programmes: {
    title: 'Government and aid', description: 'Pay many people at once: cash support, salaries and pensions, with proof of who received what.', note: 'Sample programmes. No government or organisation has signed.',
    stats: [['People paid, December', '4,860'], ['Paid out', '121,500,000 SSP'], ['Collected within 3 days', '92%']],
    tabs: [
      { name: 'Programmes', columns: ['Programme', 'For', 'People', 'Each person', 'Status'], rows: [['School girls’ support', 'Schools', '2,100', '15,000 SSP', 'Running'], ['Flood cash support', 'Bor and Malakal', '1,860', '30,000 SSP', 'Running'], ['Clinic workers’ pay', 'Health', '900', '42,000 SSP', 'Waiting for approval']], actions: [{ label: 'Approve', to: 'Running', when: ['Waiting for approval'] }, { label: 'Pause', to: 'Paused', when: ['Running'] }], add: { label: 'New programme', fields: [['Programme', 'Teachers’ transport'], ['For', 'Schools'], ['People', '320'], ['Each person', '8,000 SSP']], status: 'Waiting for approval' } },
      { name: 'Payment runs', columns: ['Run', 'Programme', 'Paid', 'Did not arrive', 'Status'], rows: [['RUN-118', 'School girls’ support', '2,094', '6', 'Finished'], ['RUN-117', 'Flood cash support', '1,841', '19', 'Finished']], actions: [{ label: 'Try the rest again', when: ['Finished'] }] },
    ],
  },
  campaigns: {
    title: 'Offers and rewards', description: 'Points, discounts and invitations, each with its own budget.',
    stats: [['Points given, December', '184,000'], ['Friends invited', '412', '268 joined'], ['Budget left', '1,640,000 SSP']],
    tabs: [{ name: 'Offers', columns: ['Offer', 'For', 'Budget', 'Used', 'Status'], rows: [['Bring a friend, 1,000 SSP each', 'Everyone', '1,000,000 SSP', '53%', 'Live'], ['10 points for every bill', 'Everyone', '400,000 SSP', '46%', 'Live'], ['First month free for shops', 'New shops', '600,000 SSP', '20%', 'Live'], ['Double points at Easter', 'Everyone', '300,000 SSP', '0%', 'Draft']], actions: onOff, add: { label: 'New offer', fields: [['Offer', 'Free airtime on your birthday'], ['For', ['Everyone', 'New customers', 'New shops']], ['Budget', '200,000 SSP'], ['Used', '0%']], status: 'Draft' } }],
  },
  disputes: {
    title: 'Problems and refunds', description: 'Cases from customers and shops, with a clock on each one.',
    stats: [['Open', '5'], ['Answered in time', '97%'], ['Usual time to solve', '1.4 days'], ['Given back, December', '486,000 SSP']],
    tabs: [
      { name: 'Cases', columns: ['Case', 'Customer', 'Problem', 'Amount', 'Time left', 'Status'], rows: [['BC-1078', 'Nyandeng Deng', 'Paid twice, Nile Pharmacy', '6,400 SSP', '19 hours', 'Open'], ['BC-1081', 'Lado Kenyi', 'Electricity code missing', '10,000 SSP', '6 hours', 'Open'], ['BC-1083', 'Ayak Tong', 'Sent to the wrong person', '25,000 SSP', '22 hours', 'Open'], ['BC-1084', 'Poni Laku', 'Says it was not them', '48,000 SSP', '3 hours', 'Open'], ['BC-1085', 'Munuki Hardware', 'Pay-out did not arrive', '112,000 SSP', '14 hours', 'Open'], ['BC-1066', 'Chol Wek', 'Airtime not received', '3,000 SSP', '', 'Refunded']], actions: [{ label: 'Refund', to: 'Refunded', when: ['Open'] }, { label: 'Close', to: 'Closed', when: ['Open'] }] },
      { name: 'Chats', columns: ['Person', 'Last message', 'Waiting', 'With', 'Status'], rows: [['Abuk Garang', 'How long does the identity check take?', '2 minutes', 'John Deng', 'Open'], ['Juba Books', 'Can I add a second till?', '11 minutes', 'Nobody yet', 'New'], ['Santino Jada', 'Thank you!', '', 'Mary Achol', 'Closed']], actions: [{ label: 'Take it', to: 'Open', when: ['New'] }, { label: 'Close', to: 'Closed', when: ['Open'] }] },
    ],
  },
  intelligence: {
    title: 'Fraud and trust', description: 'Every payment gets a risk score. High scores stop until a person has looked.', note: 'Sample cases.',
    stats: [['Payments checked today', '2,418'], ['Stopped', '7'], ['Wrongly stopped, December', '0.3%'], ['Loss prevented, December', '2,180,000 SSP']],
    tabs: [
      { name: 'To look at', columns: ['Case', 'Person', 'Why', 'Amount', 'Risk', 'Status'], rows: [['FR-511', 'Bol Ruot', 'New phone, new SIM and a large payment within 10 minutes', '420,000 SSP', '91', 'Open'], ['FR-510', 'Adut Wol', '14 people paid the same new account in one hour', '196,000 SSP', '84', 'Open'], ['FR-508', 'Taban Oketch', 'Sign-in from two cities at the same time', '0 SSP', '77', 'Open'], ['FR-502', 'Gai Nyok', 'Amount far above usual', '310,000 SSP', '66', 'Cleared']], actions: [{ label: 'Clear', to: 'Cleared', when: ['Open'] }, { label: 'Block', to: 'Blocked', when: ['Open'], danger: true }] },
      { name: 'Rules', columns: ['Rule', 'What happens', 'Caught, December', 'Status'], rows: [['New SIM in the last 24 hours', 'Ask for a face check', '38', 'Live'], ['More than 5 payments in 2 minutes', 'Stop and look', '12', 'Live'], ['First payment to a new person over 100,000 SSP', 'Wait 30 minutes', '64', 'Live'], ['Many accounts on one phone', 'Stop and look', '5', 'Testing']], actions: onOff, add: { label: 'New rule', fields: [['Rule', 'Cash out within 5 minutes of cash in'], ['What happens', ['Stop and look', 'Ask for a face check', 'Wait 30 minutes']], ['Caught, December', '0']], status: 'Testing' } },
      { name: 'Lists we check', columns: ['List', 'Checked against', 'Last update', 'Status'], rows: [['Sanctions', 'Every new person and payment', 'Today, 03:00', 'Live'], ['People in public office', 'Every new person', 'Today, 03:00', 'Live'], ['Phones reported stolen', 'Every sign-in', '1 hour ago', 'Live']] },
    ],
  },
  routing: {
    title: 'Payment routing', description: 'Each payment takes the best way there: working, fast and low-cost. If one way fails, the next one is tried.', note: 'Sample providers and prices.',
    stats: [['Went through first time', '98.2%'], ['Saved by a second try', '1.3%'], ['Ways connected', '4']],
    bars: { title: 'Health now', unit: 'of 100', rows: [['Bank transfer', 97], ['Mobile money A', 94], ['Mobile money B', 71], ['Card network', 99]] },
    tabs: [
      { name: 'Ways', columns: ['Way', 'Went through', 'Time', 'Cost', 'Money ready', 'Status'], rows: [['Bank transfer', '99.0%', '4 s', '1,500 SSP', '82,000,000 SSP', 'Live'], ['Mobile money A', '98.4%', '2 s', '600 SSP', '41,500,000 SSP', 'Live'], ['Mobile money B', '91.7%', '9 s', '500 SSP', '12,900,000 SSP', 'Slow'], ['Card network', '99.6%', '1 s', '1.1%', 'USD 38,000', 'Testing']], actions: [{ label: 'Stop using', to: 'Off', when: ['Live', 'Slow'], danger: true }, { label: 'Use again', to: 'Live', when: ['Off'] }] },
      { name: 'Rules', columns: ['When', 'Do this', 'Order', 'Status'], rows: [['Mobile money to a phone number', 'Lowest cost that is above 95 health', '1', 'Live'], ['Over 500,000 SSP', 'Bank transfer first', '2', 'Live'], ['A way fails twice in one minute', 'Leave it out for 10 minutes', '3', 'Live']], actions: onOff, add: { label: 'New rule', fields: [['When', 'After 22:00'], ['Do this', 'Fastest way first'], ['Order', '4']], status: 'Draft' } },
    ],
  },
  countries: {
    title: 'Countries', description: 'A new country is a set of settings, not a new app: money, limits, identity rules, fees, languages and providers.', note: 'A plan, not a promise. No licence is held in any of these countries yet.',
    stats: [['Being built', 'South Sudan'], ['Next', 'Kenya and Uganda'], ['In the plan', '14 countries']],
    tabs: [
      { name: 'Countries', columns: ['Country', 'Money', 'Step', 'Ready', 'Status'], rows: [['South Sudan', 'SSP, USD', '1', '86%', 'Being built'], ['Kenya', 'KES', '2', '34%', 'Preparing'], ['Uganda', 'UGX', '2', '31%', 'Preparing'], ['Rwanda', 'RWF', '3', '8%', 'Planned'], ['Tanzania', 'TZS', '3', '8%', 'Planned'], ['Zambia', 'ZMW', '3', '5%', 'Planned'], ['Ghana', 'GHS', '4', '5%', 'Planned'], ['Nigeria', 'NGN', '4', '5%', 'Planned'], ['Senegal', 'XOF', '5', '0%', 'Planned'], ['Côte d’Ivoire', 'XOF', '5', '0%', 'Planned'], ['Cameroon', 'XAF', '5', '0%', 'Planned'], ['South Africa', 'ZAR', '6', '0%', 'Planned'], ['Egypt', 'EGP', '6', '0%', 'Planned'], ['Morocco', 'MAD', '6', '0%', 'Planned']], actions: [{ label: 'Start preparing', to: 'Preparing', when: ['Planned'] }] },
      { name: 'South Sudan settings', columns: ['Setting', 'Value', 'Decided by', 'Status'], rows: [['Languages', 'English, Juba Arabic, Dinka', 'Product', 'Set'], ['Limit before an identity check', '50,000 SSP a day', 'Compliance', 'Set'], ['Limit after an identity check', '5,000,000 SSP a day', 'Compliance', 'Set'], ['First payment', '€1.50, one time', 'Client', 'Set'], ['Short code', '*247#', 'Phone companies', 'To confirm'], ['Licence', 'Not yet applied for', 'Client', 'To do'], ['Bank for customer money', 'Not chosen', 'Client', 'To do']], actions: [{ label: 'Mark as set', to: 'Set', when: ['To confirm', 'To do'] }] },
      { name: 'Launch checklist', columns: ['Step', 'Part', 'Status'], rows: [['Wallets and ledger', 'Technology', 'Done'], ['Phone app, website and *247#', 'Technology', 'Done'], ['Licence or licensed partner', 'Rules', 'To do'], ['Bank and mobile money contracts', 'Money', 'To do'], ['Identity check provider', 'Rules', 'To do'], ['Support team trained', 'People', 'To do']], actions: [{ label: 'Done', to: 'Done', when: ['To do'] }] },
    ],
  },
  treasury: {
    title: 'Treasury', description: 'Customer money, where it is kept, and the currency we hold for exchange.', note: 'Sample balances.',
    stats: [['Customer money', '214,600,000 SSP'], ['Kept in bank', '214,600,000 SSP', 'Matches to the pound'], ['Dollars for exchange', 'USD 64,200']],
    chart: { title: 'Customer money (million SSP)', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [38, 71, 104, 142, 181, 214.6], format: 'million SSP' },
    tabs: [
      { name: 'Accounts', columns: ['Account', 'Holds', 'Balance', 'Checked', 'Status'], rows: [['Customer money, bank 1', 'SSP', '150,200,000', 'Today, 06:00', 'Matches'], ['Customer money, bank 2', 'SSP', '64,400,000', 'Today, 06:00', 'Matches'], ['Exchange stock', 'USD', '64,200', 'Today, 06:00', 'Matches'], ['Fees earned', 'SSP', '3,910,000', 'Today, 06:00', 'Matches']] },
      { name: 'Move money', columns: ['Move', 'From', 'To', 'Amount', 'Status'], rows: [['MV-61', 'Bank 1', 'Mobile money A', '10,000,000 SSP', 'Waiting for second person'], ['MV-60', 'Bank 2', 'Exchange stock', 'USD 5,000', 'Done']], actions: [{ label: 'Approve', to: 'Done', when: ['Waiting for second person'] }], add: { label: 'Ask to move money', fields: [['Move', 'MV-62'], ['From', ['Bank 1', 'Bank 2']], ['To', ['Mobile money A', 'Mobile money B', 'Exchange stock']], ['Amount', '5,000,000 SSP']], status: 'Waiting for second person' } },
    ],
  },
  revenue: {
    title: 'Revenue', description: 'What BeelaPay earns, by source.', note: 'Sample figures, not a forecast.',
    stats: [['Earned, December', 'USD 18,640', 'Up 12% on November'], ['Per active customer', 'USD 1.62'], ['Biggest source', 'Exchange']],
    chart: { title: 'Earned each month (USD)', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [3900, 6420, 9180, 12750, 16640, 18640] },
    bars: { title: 'December by source', unit: 'USD', rows: [['Currency exchange', 6120], ['Cash out and agents', 3480], ['First payment fee', 2760], ['Loans', 2310], ['Cards', 1590], ['Tools for shops', 1140], ['Insurance and partners', 760], ['Developer API', 480]] },
  },
  partners: {
    title: 'Partners', description: 'Licensed companies that provide loans, insurance and investments inside BeelaPay.', note: 'All partners are samples. No company has signed yet.',
    stats: [['Partners', '6'], ['Share earned, December', 'USD 3,070']],
    tabs: [{ name: 'Partners', columns: ['Partner', 'Provides', 'Licence', 'Our share', 'Status'], rows: [['White Nile Credit', 'Loans', 'Checked', '20%', 'Live'], ['Equator Mutual', 'Insurance', 'Checked', '12%', 'Live'], ['Savanna Funds', 'Investments', 'Being checked', '0.5%', 'Testing'], ['Jonglei Farm Supply', 'Seeds and tools', 'Not needed', '3%', 'Live'], ['Acacia Travel', 'Flights and hotels', 'Checked', '4%', 'Testing'], ['Bright Card Print', 'Card printing', 'Checked', '', 'Draft']], actions: onOff, add: { label: 'Add a partner', fields: [['Partner', 'Lakes Pension'], ['Provides', ['Loans', 'Insurance', 'Investments', 'Travel']], ['Licence', 'Being checked'], ['Our share', '1%']], status: 'Draft' } }],
  },
  developers: {
    title: 'Developer API', description: 'Other companies take payments, pay out and check accounts through BeelaPay.',
    stats: [['Companies building', '14'], ['Requests today', '48,210'], ['Answered', '99.97%'], ['Usual time', '118 ms']],
    chart: { title: 'Requests each day (thousand)', labels: ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Today'], values: [31.2, 34.8, 22.1, 18.4, 41.7, 46.3, 48.2], format: 'thousand' },
    tabs: [
      { name: 'Apps', columns: ['App', 'Company', 'May do', 'Requests today', 'Status'], rows: [['Nile Shop checkout', 'Nile Shop', 'Take payments', '21,480', 'Live'], ['School portal', 'Juba Hills Primary', 'Take payments', '3,110', 'Live'], ['Payroll link', 'White Nile Logistics', 'Pay out', '940', 'Live'], ['Rider app', 'Boda Fast', 'Take payments, pay out', '12', 'Testing']], actions: onOff, add: { label: 'New app', fields: [['App', 'Clinic till'], ['Company', 'Juba Family Clinic'], ['May do', ['Take payments', 'Pay out', 'Check accounts']], ['Requests today', '0']], status: 'Testing' } },
      { name: 'Keys', columns: ['Key', 'App', 'Made', 'Last used', 'Status'], rows: [['bp_live_•••• 8c21', 'Nile Shop checkout', '4 October', '1 second ago', 'Active'], ['bp_live_•••• 09af', 'School portal', '19 October', '2 minutes ago', 'Active'], ['bp_test_•••• 77e0', 'Rider app', '20 December', 'Yesterday', 'Active']], actions: [{ label: 'Cancel key', to: 'Cancelled', when: ['Active'], danger: true }] },
      { name: 'Messages to apps', columns: ['Event', 'Sent to', 'Tries', 'When', 'Status'], rows: [['payment.settled', 'Nile Shop checkout', '1', '10:42', 'Delivered'], ['payment.settled', 'School portal', '1', '10:41', 'Delivered'], ['payout.failed', 'Payroll link', '3', '10:12', 'Failed']], actions: [{ label: 'Send again', to: 'Delivered', when: ['Failed'] }] },
    ],
  },
  reports: {
    title: 'Reports', description: 'For the board, the bank and the regulator.',
    tabs: [
      { name: 'Ready to download', columns: ['Report', 'For', 'Covers', 'Made', 'Status'], rows: [['Customer money, daily', 'Bank', '29 December', 'Today, 06:00', 'Ready'], ['Large and unusual payments', 'Regulator', 'December', 'Today, 06:00', 'Ready'], ['Customers and activity', 'Board', 'December', 'Tomorrow', 'Being made'], ['Agents and cash', 'Operations', 'Week 52', 'Monday', 'Ready'], ['Complaints', 'Regulator', 'Q4 2026', '1 January', 'Being made']], actions: [{ label: 'Download', when: ['Ready'] }], add: { label: 'Make a report', fields: [['Report', ['Customers and activity', 'Agents and cash', 'Complaints', 'Revenue']], ['For', ['Board', 'Operations', 'Regulator']], ['Covers', 'December'], ['Made', 'Now']], status: 'Being made' } },
      { name: 'Sent by themselves', columns: ['Report', 'To', 'How often', 'Status'], rows: [['Customer money, daily', 'finance@example.com', 'Every day, 06:00', 'Live'], ['Customers and activity', 'board@example.com', 'First of the month', 'Live']], actions: onOff },
    ],
  },
};
