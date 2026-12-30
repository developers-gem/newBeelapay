import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/storage/app_preferences.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';

/// The first thing a new customer sees, once per phone: what BeelaPay does,
/// then "Create an account" or "Sign in".
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

const _pages = [
  ('Pounds and dollars in one app', 'Keep both, exchange between them, and see the rate before you agree.', _Money()),
  ('Share money with your family', 'One wallet for the household. You decide who can spend, and how much.', _Family()),
  ('Only you can move your money', 'Every payment needs your PIN. Open the app with your fingerprint or face.', _Safety()),
];

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final _controller = PageController();
  int _index = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _leave(String to) async {
    await ref.read(appPreferencesProvider).setOnboardingSeen();
    if (mounted) context.go(to);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: indigo,
        body: Column(
          children: [
            const SafeArea(
              bottom: false,
              child: Padding(padding: EdgeInsets.only(top: 22), child: Image(image: AssetImage('assets/logo-full-white.png'), height: 82, semanticLabel: 'BeelaPay. We Pay 24/7')),
            ),
            Expanded(
              child: PageView(
                controller: _controller,
                onPageChanged: (i) => setState(() => _index = i),
                children: [
                  for (final (title, text, picture) in _pages)
                    LayoutBuilder(
                      builder: (context, box) => SingleChildScrollView(
                        child: ConstrainedBox(
                          constraints: BoxConstraints(minHeight: box.maxHeight),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 12),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                ExcludeSemantics(child: picture),
                                const SizedBox(height: 28),
                                Text(title, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 26, height: 1.15, fontWeight: FontWeight.w800, letterSpacing: -.5)),
                                const SizedBox(height: 10),
                                Text(text, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFFD9D4F7), fontSize: 16)),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                for (var i = 0; i < _pages.length; i++)
                  Semantics(
                    button: true,
                    label: 'Page ${i + 1}',
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => _controller.animateToPage(i, duration: const Duration(milliseconds: 250), curve: Curves.easeOut),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 14),
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 200),
                          width: i == _index ? 26 : 9,
                          height: 9,
                          decoration: BoxDecoration(color: i == _index ? BeelapayColors.mint : BeelapayColors.indigo500, borderRadius: BorderRadius.circular(BeelapayRadii.pill)),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(20, 22, 20, 12),
              decoration: const BoxDecoration(color: BeelapayColors.surface50, borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
              child: SafeArea(
                top: false,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    PrimaryButton(label: 'Create an account', onPressed: () => _leave('/register')),
                    const SizedBox(height: 10),
                    OutlinedButton(onPressed: () => _leave('/login'), child: const Text('Sign in')),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
}

class _Tile extends StatelessWidget {
  const _Tile({required this.child, this.color = Colors.white});
  final Widget child;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(BeelapayRadii.md)),
        child: child,
      );
}

const _figure = TextStyle(color: BeelapayColors.ink900, fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -.4);
const _label = TextStyle(color: BeelapayColors.ink700, fontSize: 13, fontWeight: FontWeight.w600);

class _Money extends StatelessWidget {
  const _Money();

  @override
  Widget build(BuildContext context) => const SizedBox(
        width: 270,
        height: 178,
        child: Stack(children: [
          Positioned(left: 0, right: 34, top: 0, child: _Tile(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Everyday pounds', style: _label), Text('248,500 SSP', style: _figure)]))),
          Positioned(left: 34, right: 0, bottom: 0, child: _Tile(color: BeelapayColors.mint, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Dollars', style: _label), Text('320 USD', style: _figure)]))),
        ]),
      );
}

class _Family extends StatelessWidget {
  const _Family();

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 270,
        child: _Tile(
          child: Column(children: [
            for (final (name, note, used) in const [('Achol', '15,000 of 50,000 SSP today', .3), ('Deng', '18,000 of 20,000 SSP today', .9)])
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(children: [
                  PersonDot(name),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(name, style: const TextStyle(color: BeelapayColors.ink900, fontWeight: FontWeight.w700)),
                      Text(note, style: const TextStyle(color: BeelapayColors.ink500, fontSize: 12)),
                      const SizedBox(height: 6),
                      ClipRRect(borderRadius: BorderRadius.circular(BeelapayRadii.pill), child: LinearProgressIndicator(value: used, minHeight: 6, color: indigo, backgroundColor: BeelapayColors.indigo100)),
                    ]),
                  ),
                ]),
              ),
          ]),
        ),
      );
}

class _Safety extends StatelessWidget {
  const _Safety();

  @override
  Widget build(BuildContext context) => SizedBox(
        width: 200,
        child: _Tile(
          child: Column(children: [
            const Icon(Icons.fingerprint_rounded, size: 84, color: indigo),
            const SizedBox(height: 16),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (var i = 0; i < 4; i++) Container(width: 16, height: 16, margin: const EdgeInsets.symmetric(horizontal: 6), decoration: const BoxDecoration(color: indigo, shape: BoxShape.circle)),
            ]),
            const SizedBox(height: 6),
          ]),
        ),
      );
}
