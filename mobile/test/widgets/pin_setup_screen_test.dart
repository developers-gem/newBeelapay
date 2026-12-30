import 'package:beelapay_mobile/core/widgets/pin_dots_input.dart';
import 'package:beelapay_mobile/features/auth/application/auth_providers.dart';
import 'package:beelapay_mobile/features/auth/data/auth_api.dart';
import 'package:beelapay_mobile/features/auth/presentation/pin_setup_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

class _MockAuthApi extends Mock implements AuthApi {}

class _SignedInController extends AuthController {
  _SignedInController(super.ref) {
    state = const AuthState(status: AuthStatus.authenticated, profile: {'phone': '+211900001234'});
  }
}

void main() {
  late _MockAuthApi api;

  setUp(() => api = _MockAuthApi());

  // Fails every save with "Incorrect PIN", so the screen stays put (success
  // navigates away) while still showing exactly what was sent to the API.
  void stubRejectedSave() {
    final options = RequestOptions(path: '/auth/pin');
    when(() => api.createPin(any(), currentPin: any(named: 'currentPin'), resetCode: any(named: 'resetCode'))).thenThrow(
      DioException(
        requestOptions: options,
        type: DioExceptionType.badResponse,
        response: Response(
          requestOptions: options,
          statusCode: 401,
          data: {
            'error': {'code': 'INCORRECT_PIN', 'message': 'Incorrect PIN.'},
          },
        ),
      ),
    );
  }

  Future<void> pumpScreen(WidgetTester tester, {required bool isChange}) => tester.pumpWidget(
        ProviderScope(
          overrides: [
            authApiProvider.overrideWithValue(api),
            authControllerProvider.overrideWith(_SignedInController.new),
          ],
          child: MaterialApp(home: PinSetupScreen(isChange: isChange)),
        ),
      );

  Future<void> enterNewPinTwice(WidgetTester tester, String pin) async {
    for (var i = 0; i < 2; i++) {
      await tester.enterText(
        find.descendant(of: find.byType(PinDotsInput), matching: find.byType(TextField)),
        pin,
      );
      await tester.pumpAndSettle();
    }
  }

  testWidgets('first-time setup does not ask for a current PIN', (tester) async {
    stubRejectedSave();
    await pumpScreen(tester, isChange: false);
    expect(find.text('Current PIN'), findsNothing);
    await enterNewPinTwice(tester, '9999');
    verify(() => api.createPin('9999')).called(1);
  });

  testWidgets('changing a PIN sends the current one, and asks for it again when it was wrong', (tester) async {
    stubRejectedSave();
    await pumpScreen(tester, isChange: true);

    await tester.tap(find.text('Continue'));
    await tester.pump();
    expect(find.text('Enter your current PIN.'), findsOneWidget);

    await tester.enterText(find.byType(TextField), '123456'); // set on the web, so longer than four digits
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    await enterNewPinTwice(tester, '9999');

    verify(() => api.createPin('9999', currentPin: '123456')).called(1);
    expect(find.text('Incorrect PIN.'), findsOneWidget);
    expect(find.text('Current PIN'), findsOneWidget);
  });

  testWidgets('a forgotten PIN is replaced using a code sent to the phone', (tester) async {
    stubRejectedSave();
    when(() => api.requestOtp(phone: any(named: 'phone'), purpose: any(named: 'purpose')))
        .thenAnswer((_) async => {'sent': true});
    await pumpScreen(tester, isChange: true);

    await tester.tap(find.text('Forgot your PIN?'));
    await tester.pumpAndSettle();
    verify(() => api.requestOtp(phone: '+211900001234', purpose: 'pin_reset')).called(1);

    await tester.enterText(find.byType(TextField), '654321');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    await enterNewPinTwice(tester, '9999');
    verify(() => api.createPin('9999', resetCode: '654321')).called(1);
  });
}
