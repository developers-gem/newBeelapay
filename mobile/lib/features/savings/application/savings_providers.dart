import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/application/auth_providers.dart';
import '../data/savings_api.dart';

final savingsApiProvider = Provider<SavingsApi>((ref) => SavingsApi(ref.watch(apiClientProvider)));

final savingsProvider = FutureProvider.autoDispose((ref) => ref.watch(savingsApiProvider).list());
