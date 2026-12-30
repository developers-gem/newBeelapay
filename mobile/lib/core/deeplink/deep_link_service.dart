import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Deep linking (brief item). Handles both the custom scheme
/// (`beelapay://…`, works everywhere, incl. before any domain is owned)
/// and, once a real domain exists, https universal/app links to the same
/// paths — `app_links` treats both the same way, so no branching is needed
/// here. Routes recognized today:
///   beelapay://pay?ref=<merchantReference>        — merchant payment, same
///                                                    resolution the QR
///                                                    scanner uses
///   beelapay://family/invitations/accept?token=…  — accept a family
///                                                    invitation link sent
///                                                    by SMS/share
///   beelapay://wallet/<walletId>                  — open a specific wallet
/// Unrecognized links are ignored (never crash the app).
class DeepLinkService {
  DeepLinkService({AppLinks? appLinks}) : _appLinks = appLinks ?? AppLinks();

  final AppLinks _appLinks;
  StreamSubscription<Uri>? _subscription;

  /// Starts listening for links received while the app is already running,
  /// and resolves the link (if any) that cold-started the app.
  Future<Uri?> initialize(void Function(Uri uri) onLink) async {
    _subscription = _appLinks.uriLinkStream.listen(onLink, onError: (_) {});
    try {
      return await _appLinks.getInitialLink();
    } catch (_) {
      return null;
    }
  }

  void dispose() {
    _subscription?.cancel();
  }
}

/// Resolves a deep link [Uri] to a router path, or null if unrecognized.
String? resolveDeepLinkToRoute(Uri uri) {
  final host = uri.host.isNotEmpty ? uri.host : (uri.pathSegments.isNotEmpty ? uri.pathSegments.first : '');
  switch (host) {
    case 'pay':
      final ref = uri.queryParameters['ref'];
      return ref == null ? '/merchants/pay' : '/merchants/pay?ref=$ref';
    case 'family':
      if (uri.pathSegments.length >= 2 &&
          uri.pathSegments[uri.pathSegments.indexOf('family') + 1] == 'invitations' &&
          uri.queryParameters['token'] != null) {
        return '/family/invitations/accept?token=${uri.queryParameters['token']}';
      }
      return '/family';
    case 'wallet':
      final segments = uri.pathSegments.where((s) => s.isNotEmpty && s != 'wallet').toList();
      if (segments.isNotEmpty) return '/wallet/${segments.first}';
      return '/wallet';
    default:
      return null;
  }
}

final deepLinkServiceProvider = Provider<DeepLinkService>((ref) => DeepLinkService());
