/// True when the app was built without a server address. It then runs entirely
/// on the made-up data in this folder: nothing is sent anywhere and no money
/// moves. Build with `--dart-define=API_BASE_URL=https://example.com/api/v1`
/// for the real app, which has none of the preview screens.
const demoMode = String.fromEnvironment('API_BASE_URL') == '';

/// Sample codes and shortcuts on the sign-in screens. The website's pictures of the app leave them out (?picture).
final demoHelp = demoMode && !Uri.base.queryParameters.containsKey('picture');
