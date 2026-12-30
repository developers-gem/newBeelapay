import 'package:beelapay_mobile/core/network/api_client.dart';
import 'package:beelapay_mobile/features/wallet/data/wallet_api.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

class _MockClient extends Mock implements ApiClient {}

void main() {
  // The API answers with the wallet itself, and lists history under `entries`.
  test('reads one wallet and its history in the shape the API sends', () async {
    final dio = Dio()
      ..interceptors.add(InterceptorsWrapper(
        onRequest: (options, handler) => handler.resolve(Response(
          requestOptions: options,
          data: options.path.endsWith('/transactions')
              ? {
                  'entries': [
                    {'id': 'e1', 'transactionType': 'p2p_transfer'},
                  ],
                }
              : {'id': 'w1', 'status': 'active'},
        )),
      ));
    final client = _MockClient();
    when(() => client.dio).thenReturn(dio);
    final api = WalletApi(client);

    expect((await api.getWallet('w1'))['id'], 'w1');
    expect((await api.freezeWallet('w1'))['id'], 'w1');
    expect((await api.createWallet(currency: 'SSP'))['id'], 'w1');
    expect((await api.getHistory('w1')).single['id'], 'e1');
  });
}
