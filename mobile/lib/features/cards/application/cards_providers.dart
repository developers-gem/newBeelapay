import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/application/auth_providers.dart';
import '../data/cards_api.dart';

final cardsApiProvider = Provider<CardsApi>((ref) => CardsApi(ref.watch(apiClientProvider)));

final cardsProvider = FutureProvider.autoDispose((ref) => ref.watch(cardsApiProvider).listCards());

final cardProductsProvider = FutureProvider.autoDispose((ref) => ref.watch(cardsApiProvider).getProducts());

final cardPaymentsProvider =
    FutureProvider.autoDispose.family<List<Map<String, dynamic>>, String>((ref, cardId) => ref.watch(cardsApiProvider).listPayments(cardId));
