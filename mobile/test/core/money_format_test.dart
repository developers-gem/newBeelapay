import 'package:flutter_test/flutter_test.dart';
import 'package:beelapay_mobile/core/utils/money_format.dart';

void main() {
  group('minorToDisplay', () {
    test('formats minor units to two decimal places', () {
      expect(minorToDisplay('123456'), '1234.56');
      expect(minorToDisplay('5'), '0.05');
      expect(minorToDisplay('0'), '0.00');
    });

    test('defaults to "0.00" for null input (no wallet activity yet)', () {
      expect(minorToDisplay(null), '0.00');
    });

    test('handles very large minor-unit strings via BigInt, never a double', () {
      // 12 digits — larger than a double can represent exactly as an
      // integer without rounding (2^53), proving no amount is routed
      // through floating point.
      expect(minorToDisplay('900719925474099100'), '9007199254740991.00');
    });

    test('supports a non-default precision', () {
      expect(minorToDisplay('123', precision: 0), '123.0');
      expect(minorToDisplay('123456', precision: 3), '123.456');
    });
  });

  group('paymentCostNote', () {
    test('gives the one-time fee and the total on a first payment', () {
      final note = paymentCostNote({'oneTimeFeeMinor': '212500', 'totalMinor': '312500', 'currency': 'SSP'})!;
      expect(note, contains('one-time fee of 2,125.00 SSP'));
      expect(note, contains('Total from your wallet: 3,125.00 SSP'));
      expect(note, isNot(contains('provider charges')));
    });

    test('gives a provider’s own charge and the total', () {
      final note = paymentCostNote({'providerChargeMinor': '10000', 'oneTimeFeeMinor': '0', 'totalMinor': '110000', 'currency': 'SSP'})!;
      expect(note, contains('provider charges 100.00 SSP'));
      expect(note, contains('1,100.00 SSP'));
      expect(note, isNot(contains('one-time fee')));
    });

    test('is null when nothing is added', () {
      expect(paymentCostNote({'providerChargeMinor': '0', 'oneTimeFeeMinor': '0', 'currency': 'SSP'}), isNull);
    });
  });

  test('minorToText groups thousands without touching the decimals', () {
    expect(minorToText('24850000'), '248,500.00');
    expect(minorToText('99999'), '999.99');
    expect(minorToText('900719925474099100'), '9,007,199,254,740,991.00');
    expect(minorToText(null), '0.00');
  });

  test('majorToMinor is exact and refuses anything that is not an amount', () {
    expect(majorToMinor('12.5'), '1250');
    expect(majorToMinor(' 0.07 '), '7');
    expect(majorToMinor('90071992547409931.99'), '9007199254740993199');
    for (final bad in ['', '-1', '1.234', '1,000', 'abc', '.5']) {
      expect(majorToMinor(bad), isNull, reason: bad);
    }
  });

  test('a receipt adds every kind of cost, and copes with older receipts', () {
    expect(receiptFeeMinor({'feeMinor': '1500', 'providerChargeMinor': '20', 'oneTimeFeeMinor': '212500'}), '214020');
    expect(receiptFeeMinor({'feeMinor': '1500'}), '1500');
  });
}
