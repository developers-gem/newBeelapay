const pay = (title, text, price, button, amountMinor, done, extra = {}) => ({ title, text, price, button, amountMinor, done, ...extra });

export default {
  insights: {
    title: 'Money health', description: 'Where your money comes from, where it goes, and what is left.',
    stats: [['Money health', '74 of 100', 'Up 6 since November'], ['Came in, December', '460,000 SSP'], ['Went out, December', '286,400 SSP'], ['Left over', '173,600 SSP']],
    chart: { title: 'Spent each month (SSP)', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [241000, 268500, 254200, 301800, 312700, 286400] },
    bars: { title: 'Where December went', unit: 'SSP', rows: [['School', 88784], ['Food and market', 74464], ['Home and bills', 54416], ['Family', 40096], ['Transport', 28640]] },
    offers: [pay('Save 15,000 SSP more a month', 'You had that much left over in each of the last three months.', null, 'Set it up', 0, 'Set up. The first 15,000 SSP moves on 5 January.')],
    tabs: [{ name: 'Coming up', columns: ['What', 'When', 'Amount', 'Status'], rows: [['School fees, Juba Hills Primary', 'Friday', '45,000 SSP', 'Due'], ['Water bill', '5 January', '18,400 SSP', 'Due'], ['Anaya', '5 January', '10,000 SSP', 'Automatic'], ['Rent, Hai Cinema Flats', '1 January', '120,000 SSP', 'Automatic']], actions: [{ label: 'Pay now', to: 'Paid', when: ['Due'] }] }],
  },
  scheduled: {
    title: 'Scheduled payments', description: 'Payments that go out by themselves. You get a reminder the day before.',
    stats: [['Leaving in January', '189,000 SSP'], ['You have', '248,500 SSP', 'Enough for all of them']],
    tabs: [{ name: 'Your schedule', columns: ['To', 'How often', 'Amount', 'Next', 'Status'], rows: [['Hai Cinema Flats, rent', 'Every month', '120,000 SSP', '1 January', 'Active'], ['Mama Rebecca', 'Every month', '35,000 SSP', '3 January', 'Active'], ['Anaya, school fees', 'Every month', '10,000 SSP', '5 January', 'Active'], ['StarView, Family package', 'Every month', '24,000 SSP', '31 January', 'Active']], actions: [{ label: 'Pause', to: 'Paused', when: ['Active'] }, { label: 'Start again', to: 'Active', when: ['Paused'] }], add: { label: 'Schedule a payment', fields: [['To', 'Achol Deng'], ['How often', ['Every week', 'Every month']], ['Amount', '10,000 SSP'], ['Next', '1 February']], status: 'Active' } }],
  },
  loans: {
    title: 'Loans and credit score', description: 'Borrow a little, see the whole price first, and pay it back month by month.', note: 'Sample terms. Real loans start once a licensed lender is chosen.',
    stats: [['Your credit score', '712', 'Good, up 14 this month'], ['You can borrow up to', '300,000 SSP'], ['Still to pay back', '20,000 SSP', 'Next on 12 January']],
    offers: [
      pay('Everyday loan', 'Pay back 17,900 SSP a month for 3 months.', '50,000 SSP', 'Ask for this loan', -5000000, '50,000 SSP is in your wallet.'),
      pay('School loan', 'Paid straight to the school. Pay back 20,300 SSP a month for 5 months.', '90,000 SSP', 'Ask for this loan', 0, 'Your request is with the lender. You hear back within a day.'),
      pay('Business stock loan', 'Pay back 35,300 SSP a month for 6 months.', '200,000 SSP', 'Ask for this loan', 0, 'Your request is with the lender. You hear back within a day.'),
    ],
    bars: { title: 'What makes your score', unit: 'of 100', rows: [['Paying on time', 96], ['Saving regularly', 82], ['Steady income', 78], ['Time with BeelaPay', 41]] },
    tabs: [{ name: 'Your loans', columns: ['Loan', 'Borrowed', 'Left to pay', 'Next payment', 'Status'], rows: [['Market stall roof', '60,000 SSP', '20,000 SSP', '12 January', 'Active'], ['School books', '25,000 SSP', '0 SSP', '', 'Paid back']], actions: [{ label: 'Pay it all back', to: 'Paid back', when: ['Active'] }] }],
  },
  insurance: {
    title: 'Insurance', description: 'Small monthly cover, paid from your wallet.', note: 'Sample products. A licensed insurer will provide the real cover.',
    stats: [['Family health cover', '1,500,000 SSP', 'Until 30 June'], ['People covered', '4']],
    offers: [
      pay('Shop and stock', 'Fire, flood and theft, up to 2,000,000 SSP.', '9,000 SSP a month', 'Start cover', 900000, 'Your shop is covered from today.'),
      pay('Crop', 'Pays out when the rain fails.', '7,500 SSP a month', 'Start cover', 750000, 'Your crop is covered from today.'),
      pay('Phone', 'Broken screen or stolen.', '2,500 SSP a month', 'Start cover', 250000, 'Your phone is covered from today.'),
    ],
    tabs: [{ name: 'Claims', columns: ['Claim', 'What happened', 'Amount', 'Sent', 'Status'], rows: [['CL-2208', 'Malaria treatment, Garang', '18,500 SSP', '20 December', 'Being checked'], ['CL-2117', 'Clinic visit, Mama Rebecca', '9,000 SSP', '4 November', 'Paid']], add: { label: 'Make a claim', fields: [['Claim', 'CL-2231'], ['What happened', 'Clinic visit, Achol'], ['Amount', '12,000 SSP'], ['Sent', 'Today']], status: 'Being checked' } }],
  },
  grow: {
    title: 'Grow money', description: 'For money you will not need for a while.', note: 'Sample products and figures. Investments can lose value.',
    stats: [['What you hold', '640.00 USD', '18.20 USD more than you put in'], ['Locked until 1 April', '400.00 USD']],
    offers: [
      pay('Locked savings', 'You cannot touch it until the end, and it earns more than normal savings.', 'From 10,000 SSP', 'Start', 1000000, '10,000 SSP is locked for 6 months.'),
      pay('Government bond', 'Lend to a government for a fixed time.', 'From 50,000 SSP', 'Start', 5000000, 'Your order is in. It is confirmed tomorrow.'),
      pay('Solar for schools', 'Own a small part of a project. Can go up or down.', 'From 25,000 SSP', 'Start', 2500000, 'Your order is in. It is confirmed tomorrow.'),
    ],
    tabs: [{ name: 'What you hold', columns: ['Product', 'Put in', 'Worth today', 'Ends', 'Status'], rows: [['Locked savings', '388.00 USD', '400.00 USD', '1 April', 'Active'], ['Government bond', '233.80 USD', '240.00 USD', '1 October', 'Active']] }],
  },
  diaspora: {
    title: 'Money from abroad', description: 'Family overseas can split what they send, so school money goes to the school.', note: 'Sample prices and rates.',
    stats: [['Akuol, London', '200 USD a month', 'Next on 1 January'], ['Received this year', '1,842,000 SSP']],
    bars: { title: 'How each transfer is split', unit: '%', rows: [['Mama Rebecca, food', 40], ['School fees', 30], ['Anaya', 20], ['Clinic', 10]] },
    offers: [pay('Ask Akuol for school fees', 'They see the school, the student and the amount, and pay the school directly.', '45,000 SSP', 'Send request', 0, 'Akuol has your request.')],
    tabs: [{ name: 'Transfers', columns: ['From', 'Sent', 'You received', 'Date', 'Status'], rows: [['Akuol Deng, London', '200 USD', '255,100 SSP', '1 December', 'Arrived'], ['Akuol Deng, London', '200 USD', '253,800 SSP', '1 November', 'Arrived'], ['Santino Deng, Melbourne', '55 USD', '70,150 SSP', '18 October', 'Arrived']] }],
  },
  group: {
    title: 'Savings group', description: 'Hai Referendum Women: twelve people put in 40,000 SSP each month, and one receives it all, in turn.',
    stats: [['In the pot', '320,000 SSP', '8 of 12 have paid'], ['Your turn to receive', '1 March', '480,000 SSP']],
    offers: [pay('Pay January', 'Due 1 January.', '40,000 SSP', 'Pay now', 4000000, 'You have paid January.')],
    tabs: [{ name: 'Members', columns: ['Name', 'Receives in', 'January', 'Status'], rows: [['Rebecca Achan', 'January', '40,000 SSP', 'Paid'], ['Mary Lado', 'February', '40,000 SSP', 'Paid'], ['Nyandeng Deng (you)', 'March', '40,000 SSP', 'Due'], ['Sarah Wani', 'April', '40,000 SSP', 'Paid'], ['Abuk Garang', 'May', '40,000 SSP', 'Due'], ['Stella Poni', 'June', '40,000 SSP', 'Paid']], actions: [{ label: 'Remind', when: ['Due'] }], add: { label: 'Invite someone', fields: [['Name', 'Yar Mayen'], ['Receives in', 'July'], ['January', '40,000 SSP']], status: 'Invited' } }],
  },
  farm: {
    title: 'Farm', description: 'Sell your harvest, buy seeds and get paid through your cooperative.',
    stats: [['Cooperative owes you', '186,000 SSP', 'Paid on Monday'], ['Season loan left', '60,000 SSP']],
    offers: [pay('Sorghum seed, 25 kg', 'Collect from Jonglei Farm Supply.', '14,500 SSP', 'Buy', 1450000, 'Paid. Your pick-up code is JFS-2290.'), pay('Hoe and rake', 'Collect from Jonglei Farm Supply.', '9,800 SSP', 'Buy', 980000, 'Paid. Your pick-up code is JFS-2291.')],
    tabs: [
      { name: 'Prices today', columns: ['Crop', 'Per 90 kg sack', 'This week'], rows: [['Sorghum', '15,500 SSP', 'Up 400 SSP'], ['Maize', '14,200 SSP', 'No change'], ['Groundnuts', '50,040 SSP', 'Down 1,080 SSP'], ['Sesame', '78,000 SSP', 'No change']] },
      { name: 'Your sales', columns: ['Crop', 'Buyer', 'Amount', 'Status'], rows: [['Sorghum, 12 sacks', 'Bor Farmers’ Co-operative', '186,000 SSP', 'Being paid'], ['Groundnuts, 2 sacks', 'Nile Grain Traders', '100,000 SSP', 'Paid']], add: { label: 'Offer a harvest', fields: [['Crop', 'Maize, 3 sacks'], ['Buyer', ['Bor Farmers’ Co-operative', 'Nile Grain Traders']], ['Amount', '42,600 SSP']], status: 'Offered' } },
    ],
  },
  rewards: {
    title: 'Rewards', description: 'Points for everyday payments, and offers from shops nearby.',
    stats: [['Your points', '2,460', 'Worth 2,460 SSP of airtime'], ['Friends who joined', '3', 'Your code: NYANDENG24']],
    offers: [pay('Airtime for points', 'Goes to +211 912 555 010.', '1,000 points', 'Use points', 0, 'Airtime is on its way.'), pay('Konyo Fresh Market', '10% off fruit and vegetables until Sunday.', 'Free', 'Get the offer', 0, 'Show your QR code at the till.'), pay('Nile Pharmacy', 'Free delivery in Juba over 10,000 SSP.', 'Free', 'Get the offer', 0, 'Added to your account.')],
  },
  agents: {
    title: 'Agents near me', description: 'Put cash in or take it out at a shop near you.', note: 'Sample agents.',
    tabs: [{ name: 'Near Hai Referendum', columns: ['Agent', 'Distance', 'Open until', 'Services', 'Status'], rows: [['Mama Sarah Shop', '300 m', '21:00', 'Cash in, cash out, bills', 'Open now'], ['Konyo Corner Agent', '850 m', '18:00', 'Cash in, cash out', 'Open now'], ['Gudele Phone Centre', '1.2 km', '20:00', 'Everything', 'Open now'], ['Munuki Pharmacy', '1.9 km', '08:00 tomorrow', 'Cash out', 'Closed']] }],
    offers: [pay('Take out 25,000 SSP', 'You get a code to show to any agent. It works for 30 minutes.', '25,000 SSP', 'Get cash code', 2500000, 'Your code is 582 914.')],
  },
  statements: {
    title: 'Statements', description: 'For your bank, your landlord or a visa. Each one carries a code that anyone can check.',
    tabs: [{ name: 'Papers', columns: ['Paper', 'Covers', 'Came in', 'Went out', 'Status'], rows: [['December 2026', '1 to 30 December', '460,000 SSP', '286,400 SSP', 'Ready'], ['November 2026', '1 to 30 November', '420,000 SSP', '312,700 SSP', 'Ready'], ['October 2026', '4 to 31 October', '455,000 SSP', '301,800 SSP', 'Ready'], ['Proof of account', 'Today', '', '', 'Ready'], ['Yearly summary for tax', '2026', '', '', 'From 1 January']], actions: [{ label: 'Download PDF', when: ['Ready'] }] }],
  },
  disputes: {
    title: 'Problems and refunds', description: 'Tell us what went wrong with a payment. A person answers within one day.',
    tabs: [{ name: 'Your cases', columns: ['Case', 'What went wrong', 'Payment', 'Told us', 'Status'], rows: [['BC-1078', 'Paid twice', 'Nile Pharmacy, 6,400 SSP', '28 December', 'Being checked'], ['BC-0992', 'Airtime not received', 'Airtime, 2,000 SSP', '13 November', 'Refunded']], add: { label: 'Report a problem', fields: [['Case', 'BC-1093'], ['What went wrong', ['Wrong person', 'Paid twice', 'Not received', 'I did not do this']], ['Payment', ['Konyo Fresh Market, 8,200 SSP', 'Achol Deng, 15,000 SSP', 'Electricity, 20,000 SSP']], ['Told us', 'Today']], status: 'Being checked' } }],
  },
};
