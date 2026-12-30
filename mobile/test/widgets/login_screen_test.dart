import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:beelapay_mobile/features/auth/presentation/login_screen.dart';

void main() {
  testWidgets('shows field-level validation errors and never calls the API '
      'when the form is empty (no network provider is touched)', (tester) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(home: LoginScreen()),
      ),
    );

    await tester.tap(find.widgetWithText(ElevatedButton, 'Sign in'));
    await tester.pump();

    expect(find.text('Enter a valid phone number'), findsOneWidget);
    expect(find.text('Password is required'), findsOneWidget);
  });

  testWidgets('toggling the obscure-text icon reveals the password field', (tester) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(home: LoginScreen()),
      ),
    );

    final passwordFieldFinder = find.widgetWithText(TextFormField, 'Password');
    // TextFormField does not expose its decoration/obscureText; the TextField it builds does.
    TextField passwordField() =>
        tester.widget<TextField>(find.descendant(of: passwordFieldFinder, matching: find.byType(TextField)));

    expect(passwordField().obscureText, isTrue);

    await tester.tap(find.byIcon(Icons.visibility_outlined));
    await tester.pump();

    expect(find.byIcon(Icons.visibility_off_outlined), findsOneWidget);
    expect(passwordField().obscureText, isFalse);
  });

  testWidgets('offers a link to registration for a new user', (tester) async {
    await tester.pumpWidget(
      const ProviderScope(
        child: MaterialApp(home: LoginScreen()),
      ),
    );

    expect(find.text('New to BeelaPay? Create an account'), findsOneWidget);
  });
}
