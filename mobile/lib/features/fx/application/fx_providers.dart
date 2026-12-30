import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../auth/application/auth_providers.dart';
import '../data/fx_api.dart';

final fxApiProvider = Provider<FxApi>((ref) => FxApi(ref.watch(apiClientProvider)));
