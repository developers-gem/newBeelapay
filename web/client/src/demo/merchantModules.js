export default {
  invoices: {
    title: 'Invoices', description: 'Your customer pays from a link, by QR code or with *247#.', stats: [['People owe you', '305,000 SSP', '1 is late'], ['Paid this month', '412,000 SSP']],
    tabs: [{ name: 'Invoices', columns: ['Invoice', 'Customer', 'For', 'Amount', 'Due', 'Status'], rows: [['INV-0046', 'Mary Lado', 'Two uniforms', '60,000 SSP', '8 January', 'Seen'], ['INV-0045', 'Acacia Hotel', 'Tea and sugar', '125,000 SSP', '4 January', 'Sent'], ['INV-0044', 'Nile Pharmacy', 'Packaging', '82,000 SSP', '20 December', 'Paid'], ['INV-0041', 'Juba Hills Primary', '40 exercise books', '120,000 SSP', '23 December', 'Late']], actions: [{ label: 'Remind', when: ['Sent', 'Seen', 'Late'] }, { label: 'Mark as paid', to: 'Paid', when: ['Sent', 'Seen', 'Late'] }], add: { label: 'New invoice', fields: [['Invoice', 'INV-0047'], ['Customer', 'Juba Hills Primary'], ['For', '40 exercise books'], ['Amount', '120,000 SSP'], ['Due', '13 January']], status: 'Sent' } }],
  },
  links: {
    title: 'Payment links', description: 'Share a link on WhatsApp, SMS or Facebook and get paid without a till.', stats: [['Paid by link this month', '236,000 SSP', '9 sales']],
    tabs: [{ name: 'Links', columns: ['Link', 'For', 'Amount', 'Used', 'Status'], rows: [['beela.pay/deng/food-box', 'Holiday food box', '35,000 SSP', '6 times', 'Active'], ['beela.pay/deng/uniform', 'School uniform', '13,000 SSP', '3 times', 'Active'], ['beela.pay/deng/tea', 'Tea, 500 g', '2,400 SSP', '14 times', 'Off']], actions: [{ label: 'Copy link', when: ['Active'] }, { label: 'Turn off', to: 'Off', when: ['Active'] }, { label: 'Turn on', to: 'Active', when: ['Off'] }], add: { label: 'New link', fields: [['Link', 'beela.pay/deng/rice'], ['For', 'Rice, 25 kg'], ['Amount', '38,000 SSP'], ['Used', '0 times']], status: 'Active' } }],
  },
  stock: {
    title: 'Stock', description: 'Goes down by itself with every sale.', stats: [['On your shelves', '2,148,000 SSP'], ['Products', '6'], ['Nearly gone', '3']],
    tabs: [{ name: 'Products', columns: ['Product', 'Price', 'Left', 'Sold this week', 'Status'], rows: [['Rice, 25 kg', '38,000 SSP', '42', '11', 'In stock'], ['Sugar, 1 kg', '1,800 SSP', '4', '63', 'Nearly gone'], ['Cooking oil, 5 l', '9,500 SSP', '3', '18', 'Nearly gone'], ['Soap, box', '6,200 SSP', '2', '9', 'Nearly gone'], ['Tea, 500 g', '2,400 SSP', '61', '24', 'In stock'], ['School uniform', '13,000 SSP', '27', '6', 'In stock']], actions: [{ label: 'Order more', to: 'Ordered', when: ['Nearly gone'] }], add: { label: 'Add a product', fields: [['Product', 'Beans, 5 kg'], ['Price', '8,400 SSP'], ['Left', '30'], ['Sold this week', '0']], status: 'In stock' } }],
  },
  customers: {
    title: 'Customers', description: 'People who paid you with BeelaPay, and how often they come back.', stats: [['Customers', '318', '41 new this month'], ['Came back', '64%'], ['Usual sale', '5,825 SSP']],
    chart: { title: 'Customers each month', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [124, 151, 186, 233, 277, 318] },
    tabs: [{ name: 'Best customers', columns: ['Customer', 'Visits', 'Spent', 'Last visit', 'Status'], rows: [['Achol Deng', '19', '164,000 SSP', 'Today', 'Regular'], ['Garang Lual', '14', '121,700 SSP', 'Today', 'Regular'], ['Mary Lado', '9', '208,000 SSP', 'Yesterday', 'Regular'], ['Mama Rebecca', '8', '51,300 SSP', 'Today', 'Regular'], ['Juba Hills Primary', '4', '460,000 SSP', '12 December', 'Business']], actions: [{ label: 'Send offer' }] }],
  },
  payouts: {
    title: 'Pay-outs', description: 'Move your sales to your bank or wallet, by hand or every evening.', stats: [['Ready to pay out', '412,650 SSP'], ['Next', 'Tonight, 20:00', 'To Equity 0033']],
    offers: [{ title: 'Pay out now', text: 'Do not wait for the evening. Arrives in minutes.', price: '412,650 SSP', button: 'Pay out', amountMinor: 0, done: '412,650 SSP is on its way.' }],
    tabs: [{ name: 'Pay-outs', columns: ['Day', 'To', 'Sales', 'Amount', 'Status'], rows: [['Tuesday 29 December', 'Equity 0033', '41', '236,400 SSP', 'Arrived'], ['Monday 28 December', 'Equity 0033', '35', '198,000 SSP', 'Arrived'], ['Sunday 27 December', 'Equity 0033', '22', '156,300 SSP', 'Arrived'], ['Saturday 26 December', 'Equity 0033', '29', '128,900 SSP', 'Arrived']] }],
  },
  staff: {
    title: 'Shop staff', description: 'Each person has their own sign-in, and you see who made each sale.', stats: [['Staff', '4'], ['Working now', '2']],
    tabs: [{ name: 'Staff', columns: ['Name', 'May do', 'Sales today', 'Phone', 'Status'], rows: [['Nyandeng Deng', 'Everything', '4', '+211 912 555 010', 'Owner'], ['Peter Lado', 'Sell and refund', '17', '+211 922 555 210', 'Active'], ['Yar Mayen', 'Sell', '11', '+211 927 555 318', 'Active'], ['Santino Bul', 'Stock only', '0', '+211 921 555 077', 'Off today']], actions: [{ label: 'Block', to: 'Blocked', when: ['Active', 'Off today'], danger: true }, { label: 'Allow again', to: 'Active', when: ['Blocked'] }], add: { label: 'Add someone', fields: [['Name', 'Stella Poni'], ['May do', ['Sell', 'Sell and refund', 'Stock only']], ['Sales today', '0'], ['Phone', '+211 928 555 266']], status: 'Active' } }],
  },
  payroll: {
    title: 'Pay staff', description: 'Pay everyone at once. Each person gets a payslip by SMS.', stats: [['Next pay day', '31 December', '285,000 SSP for 3 people'], ['Paid in 2026', '2,940,000 SSP']],
    tabs: [{ name: 'December', columns: ['Name', 'Pay', 'Taken off', 'They receive', 'Status'], rows: [['Peter Lado', '120,000 SSP', '6,000 SSP', '114,000 SSP', 'Waiting'], ['Yar Mayen', '95,000 SSP', '4,750 SSP', '90,250 SSP', 'Waiting'], ['Santino Bul', '85,000 SSP', '4,250 SSP', '80,750 SSP', 'Waiting']], actions: [{ label: 'Pay now', to: 'Paid', when: ['Waiting'] }] }],
  },
  loan: {
    title: 'Business loan', description: 'Based on what you sell with BeelaPay. Paid back a little from each sale.', note: 'Sample terms. Real loans start once a licensed lender is chosen.', stats: [['You can borrow up to', '1,200,000 SSP'], ['Why', '6 months of steady sales']],
    chart: { title: 'Sales each month (SSP)', labels: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], values: [2100000, 2480000, 2710000, 3150000, 3420000, 4260000] },
    offers: [['300,000 SSP', 'Pay back 324,000 SSP, from 10% of each sale.'], ['600,000 SSP', 'Pay back 654,000 SSP, from 12% of each sale.'], ['1,200,000 SSP', 'Pay back 1,332,000 SSP, from 15% of each sale.']].map(([price, text]) => ({ title: 'Stock loan', price, text, button: 'Ask for this loan', amountMinor: 0, done: 'Your request is with the lender. You hear back today.' })),
  },
  offers: {
    title: 'Offers', description: 'Bring people back with a discount. They see it in their BeelaPay app.', stats: [['Seen by', '1,240 people'], ['Used', '86 times'], ['Extra sales', '214,000 SSP']],
    tabs: [{ name: 'Your offers', columns: ['Offer', 'For', 'Until', 'Used', 'Status'], rows: [['10% off school uniforms', 'Everyone nearby', '15 January', '86', 'Running'], ['Free tea over 20,000 SSP', 'Regular customers', '24 December', '132', 'Ended']], actions: [{ label: 'Stop', to: 'Ended', when: ['Running'] }], add: { label: 'New offer', fields: [['Offer', '5% off rice'], ['For', ['Everyone nearby', 'Regular customers']], ['Until', '31 January'], ['Used', '0']], status: 'Running' } }],
  },
};
