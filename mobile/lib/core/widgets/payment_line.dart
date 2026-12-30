import 'package:flutter/material.dart';
import '../theme/beelapay_theme.dart';
import 'kit.dart';

const _icons = {
  'merchant_payment': Icons.storefront_outlined, 'p2p_transfer': Icons.person_outline_rounded, 'wallet_transfer': Icons.swap_horiz_rounded, //
  'external_payout': Icons.account_balance_outlined, 'deposit': Icons.add_rounded, 'bill_payment': Icons.receipt_long_outlined,
  'airtime': Icons.phone_in_talk_outlined, 'fx_conversion': Icons.currency_exchange_rounded, 'savings_deposit': Icons.child_care_rounded,
  'savings_withdrawal': Icons.child_care_rounded, 'school_fees': Icons.school_outlined, 'salary': Icons.work_outline_rounded, 'card_order': Icons.credit_card_rounded,
  'travel': Icons.flight_takeoff_rounded, 'loan': Icons.handshake_outlined, 'insurance': Icons.umbrella_outlined, 'cash_out': Icons.payments_outlined, 'investment': Icons.trending_up_rounded,
};

const _names = {'merchant_payment': 'Shop payment', 'p2p_transfer': 'Sent to a person', 'wallet_transfer': 'Between wallets', 'external_payout': 'Bank or mobile money', 'fx_conversion': 'Exchange', 'deposit': 'Money added'};

String paymentName(Map<String, dynamic> p) {
  final named = p['title'] ?? p['description'];
  if (named is String && named.isNotEmpty) return named;
  final type = '${p['type'] ?? p['transactionType'] ?? ''}';
  final text = type.replaceAll('_', ' ');
  return _names[type] ?? (text.isEmpty ? 'Payment' : text[0].toUpperCase() + text.substring(1));
}

/// One payment in a list: what it was, when, and the amount with its sign.
class PaymentLine extends StatelessWidget {
  const PaymentLine(this.payment, {super.key, this.onTap});
  final Map<String, dynamic> payment;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final type = '${payment['type'] ?? payment['transactionType'] ?? ''}';
    final minor = num.tryParse('${payment['amountMinor'] ?? 0}') ?? 0;
    final status = '${payment['status'] ?? 'settled'}';
    final date = DateTime.tryParse('${payment['createdAt']}')?.toLocal();
    final inward = payment['direction'] == 'credit' || (payment['direction'] == null && type == 'deposit');
    final failed = const {'failed', 'rejected', 'cancelled', 'reversed'}.contains(status);
    return Line(
      onTap: onTap,
      leading: Glyph(_icons[type] ?? Icons.receipt_long_outlined, size: 44),
      title: paymentName(payment),
      note: [if (date != null) friendlyDate(date), if (status != 'settled') status.replaceAll('_', ' ')].join(', '),
      value: '${inward ? '+' : '−'}${money(minor, '${payment['currency'] ?? ''}')}',
      valueColor: failed ? BeelapayColors.ink500 : inward ? BeelapayColors.mintInk : null,
    );
  }
}
