import 'dart:async';
// firebase_messaging exports its own RemoteNotification; ours is the app-facing one.
import 'package:firebase_messaging/firebase_messaging.dart' hide RemoteNotification;
import 'push_notification_service.dart';

/// Concrete Firebase Cloud Messaging implementation of
/// [PushNotificationService]. Swapping providers later (or using a mock in
/// tests) means implementing the same interface — call sites never change.
class FirebasePushNotificationService implements PushNotificationService {
  FirebasePushNotificationService({FirebaseMessaging? messaging})
      : _messaging = messaging ?? FirebaseMessaging.instance;

  final FirebaseMessaging _messaging;
  final _controller = StreamController<RemoteNotification>.broadcast();

  @override
  Future<void> initialize() async {
    await _messaging.requestPermission();
    FirebaseMessaging.onMessage.listen((message) {
      final notification = message.notification;
      if (notification != null) {
        _controller.add(
          RemoteNotification(
            title: notification.title ?? '',
            body: notification.body ?? '',
            data: message.data,
          ),
        );
      }
    });
  }

  @override
  Future<String?> getDeviceToken() => _messaging.getToken();

  @override
  Stream<RemoteNotification> get onNotificationReceived => _controller.stream;
}
