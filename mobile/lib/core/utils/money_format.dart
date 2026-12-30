/// Formats a decimal-minor-units string (e.g. "123456" at precision 2)
/// as a display string ("1234.56"), using BigInt arithmetic throughout so
/// no amount is ever routed through a double — mirrors
/// web/client/src/features/wallet/WalletDetailPage.jsx's minorToDisplay.
String minorToDisplay(String? minor, {int precision = 2}) {
  if (minor == null) return '0.00';
  final value = BigInt.parse(minor);
  final factor = BigInt.from(10).pow(precision);
  final whole = value ~/ factor;
  final frac = (value % factor).abs().toString().padLeft(precision, '0');
  return '$whole.$frac';
}

/// The same with thousands separators ("1,234.56"), for reading only. A box the
/// user edits needs [minorToDisplay]: [majorToMinor] refuses separators.
String minorToText(String? minor) => minorToDisplay(minor).replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+\.)'), (m) => '${m[1]},');

/// Turns a typed amount ("12.5") into minor units ("1250") without going
/// through a double. Null when it isn't an amount with at most two decimals.
String? majorToMinor(String typed) {
  final match = RegExp(r'^(\d+)(?:\.(\d{1,2}))?$').firstMatch(typed.trim());
  if (match == null) return null;
  return BigInt.parse('${match[1]}${(match[2] ?? '').padRight(2, '0')}').toString();
}

bool _isCharged(Object? minor) => (minor ?? '0') != '0';

/// Everything added on top of the amount, shown before the PIN: a bank's or
/// provider's own charge, and the one-time fee on a first payment. Null when
/// the customer pays just the amount.
String? paymentCostNote(Map<String, dynamic> payment) {
  final currency = payment['currency'];
  final charge = payment['providerChargeMinor'];
  final fee = payment['oneTimeFeeMinor'];
  if (!_isCharged(charge) && !_isCharged(fee)) return null;
  return [
    if (_isCharged(charge))
      'The bank or mobile-money provider charges ${minorToText(charge as String)} $currency for this. '
          'It is their charge, not BeelaPay’s.',
    if (_isCharged(fee))
      'This is your first payment, so a one-time fee of ${minorToText(fee as String)} $currency is added. '
          'You won’t pay this fee again.',
    'Total from your wallet: ${minorToText(payment['totalMinor'] as String?)} $currency.',
  ].join('\n\n');
}

/// Everything a finished payment cost on top of its amount, for receipts.
String receiptFeeMinor(Map<String, dynamic> receipt) => ['feeMinor', 'providerChargeMinor', 'oneTimeFeeMinor']
    .fold(BigInt.zero, (total, key) => total + BigInt.parse(receipt[key] as String? ?? '0'))
    .toString();
