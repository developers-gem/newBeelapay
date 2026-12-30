import 'package:flutter_test/flutter_test.dart';
import 'package:beelapay_mobile/core/deeplink/deep_link_service.dart';

void main() {
  group('resolveDeepLinkToRoute', () {
    test('resolves a merchant payment link with a reference', () {
      expect(
        resolveDeepLinkToRoute(Uri.parse('beelapay://pay?ref=MERCH123')),
        '/merchants/pay?ref=MERCH123',
      );
    });

    test('resolves a merchant payment link with no reference to the scanner entry route', () {
      expect(resolveDeepLinkToRoute(Uri.parse('beelapay://pay')), '/merchants/pay');
    });

    test('resolves a wallet link to the wallet detail route', () {
      expect(
        resolveDeepLinkToRoute(Uri.parse('beelapay://wallet/64f0c1f0e1b2a3c4d5e6f7a8')),
        '/wallet/64f0c1f0e1b2a3c4d5e6f7a8',
      );
    });

    test('resolves a family invitation link with its token preserved', () {
      expect(
        resolveDeepLinkToRoute(Uri.parse('beelapay://family/invitations/accept?token=abc123')),
        '/family/invitations/accept?token=abc123',
      );
    });

    test('resolves a bare family link to the family screen', () {
      expect(resolveDeepLinkToRoute(Uri.parse('beelapay://family')), '/family');
    });

    test('returns null for an unrecognized scheme/host rather than crashing', () {
      expect(resolveDeepLinkToRoute(Uri.parse('beelapay://something-unknown')), isNull);
      expect(resolveDeepLinkToRoute(Uri.parse('https://example.com/not-ours')), isNull);
    });
  });
}
