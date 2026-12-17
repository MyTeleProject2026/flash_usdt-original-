import 'package:flutter_test/flutter_test.dart';
import 'package:my_app/main.dart';

void main() {
  testWidgets('Login screen renders Flash USDT smoke test',
      (WidgetTester tester) async {
    await tester.pumpWidget(const MyApp());
    await tester.pumpAndSettle();

    expect(find.text('Flash USDT'), findsOneWidget);
    expect(find.text('Login'), findsOneWidget);
  });
}
