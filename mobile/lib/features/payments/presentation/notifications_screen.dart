import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../application/payments_providers.dart';

/// Screen 23 — Notifications. Backed by the real `/me/notifications`
/// endpoints (already used for in-app alerts raised by payments, KYC and
/// family events) — split out of the old combined payments page into its
/// own screen per the brief's screen list.
class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  List<Map<String, dynamic>> _notifications = [];
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await ref.read(paymentsApiProvider).listNotifications();
      result.sort((a, b) => (b['createdAt'] as String? ?? '').compareTo(a['createdAt'] as String? ?? ''));
      if (mounted) setState(() => _notifications = result);
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markRead(String id) async {
    try {
      await ref.read(paymentsApiProvider).markNotificationRead(id);
      await _load();
    } catch (_) {
      // Best-effort — the notification simply stays unread until retried.
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: _loading
          ? const LoadingView()
          : _error != null
              ? ErrorRetryView(error: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: _notifications.isEmpty
                      ? ListView(
                          children: const [
                            EmptyState(icon: Icons.notifications_none_rounded, title: 'No notifications yet'),
                          ],
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: _notifications.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 8),
                          itemBuilder: (context, index) {
                            final n = _notifications[index];
                            final unread = n['readAt'] == null;
                            return SectionCard(
                              onTap: unread ? () => _markRead(n['id'] as String) : null,
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Container(
                                    margin: const EdgeInsets.only(top: 6, right: 12),
                                    width: 8,
                                    height: 8,
                                    decoration: BoxDecoration(
                                      color: unread ? BeelapayColors.indigo700 : Colors.transparent,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          n['title'] as String? ?? '',
                                          style: TextStyle(fontWeight: unread ? FontWeight.w700 : FontWeight.w500),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(n['body'] as String? ?? '', style: const TextStyle(color: BeelapayColors.ink500)),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                ),
    );
  }
}
