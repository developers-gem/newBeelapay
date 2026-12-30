import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Device-level connectivity awareness (brief: "Handle slow/unstable
/// network"). This only tells us a radio is connected, not that the
/// Beelapay API is reachable through it — the Dio interceptor in
/// api_client.dart is what actually surfaces "API unavailable" vs
/// "offline" as distinct, user-facing states (see network_exception.dart).
/// This stream drives the thin connectivity banner shown app-wide.
final connectivityStreamProvider = StreamProvider<bool>((ref) {
  final connectivity = Connectivity();
  return connectivity.onConnectivityChanged.map((results) => !results.contains(ConnectivityResult.none));
});

final isOnlineProvider = Provider<bool>((ref) {
  return ref.watch(connectivityStreamProvider).maybeWhen(data: (online) => online, orElse: () => true);
});
