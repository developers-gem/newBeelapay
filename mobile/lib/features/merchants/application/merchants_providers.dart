import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/application/auth_providers.dart';
import '../data/merchants_api.dart';

final merchantsApiProvider = Provider<MerchantsApi>((ref) => MerchantsApi(ref.watch(apiClientProvider)));
