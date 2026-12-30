import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:beelapay_mobile/core/widgets/pin_dots_input.dart';

void main() {
  Widget wrap(Widget child) => MaterialApp(home: Scaffold(body: Center(child: child)));

  testWidgets('calls onCompleted only once the full length has been entered', (tester) async {
    String? completed;
    var changeCount = 0;

    await tester.pumpWidget(wrap(PinDotsInput(
      length: 4,
      onChanged: (_) => changeCount++,
      onCompleted: (value) => completed = value,
    )));

    await tester.enterText(find.byType(TextField), '1');
    await tester.pump();
    expect(completed, isNull, reason: 'not yet 4 digits');

    await tester.enterText(find.byType(TextField), '12');
    await tester.enterText(find.byType(TextField), '123');
    await tester.pump();
    expect(completed, isNull);

    await tester.enterText(find.byType(TextField), '1234');
    await tester.pump();
    expect(completed, '1234');
    expect(changeCount, greaterThan(0));
  });

  testWidgets('only accepts digits, up to the configured length', (tester) async {
    await tester.pumpWidget(wrap(const PinDotsInput(length: 4, onCompleted: _noop)));

    await tester.enterText(find.byType(TextField), 'ab12cd34ef');
    await tester.pump();

    final textField = tester.widget<TextField>(find.byType(TextField));
    expect(textField.controller!.text, '1234', reason: 'non-digits stripped, capped at 4 characters');
  });

  testWidgets('clear() empties the field via PinDotsInputState', (tester) async {
    final key = GlobalKey<PinDotsInputState>();
    await tester.pumpWidget(wrap(PinDotsInput(key: key, length: 4, onCompleted: _noop)));

    await tester.enterText(find.byType(TextField), '12');
    await tester.pump();

    key.currentState!.clear();
    await tester.pump();

    final textField = tester.widget<TextField>(find.byType(TextField));
    expect(textField.controller!.text, isEmpty);
  });
}

void _noop(String _) {}
