/// Abstraction over the push-notification provider so feature code never
/// depends on Firebase directly — matches the adapter-interface discipline
/// used for payment-provider integrations
/// (03_System_Architecture_Database_API_Integration.md Part D).
abstract class PushNotificationService {
  Future<void> initialize();
  Future<String?> getDeviceToken();
  Stream<RemoteNotification> get onNotificationReceived;
}

class RemoteNotification {
  const RemoteNotification({required this.title, required this.body, this.data = const {}});

  final String title;
  final String body;
  final Map<String, dynamic> data;
}
