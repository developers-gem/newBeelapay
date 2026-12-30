import 'package:dio/dio.dart';
import '../../../core/network/api_client.dart';

/// Family & relationship management client (Module M03). Mirrors
/// web/client/src/features/family/family.api.js.
class FamilyApi {
  FamilyApi(this._client);

  final ApiClient _client;

  Future<Map<String, dynamic>?> myFamily() async {
    try {
      final response = await _client.dio.get('/family/me');
      return response.data as Map<String, dynamic>;
    } on DioException catch (error) {
      if (error.response?.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<Map<String, dynamic>> createFamily({required String name}) async {
    final response = await _client.dio.post('/family', data: {'name': name});
    return response.data as Map<String, dynamic>;
  }

  Future<List<Map<String, dynamic>>> listMembers(String familyId) async {
    final response = await _client.dio.get('/family/$familyId/members');
    return List<Map<String, dynamic>>.from(response.data['members'] as List);
  }

  Future<Map<String, dynamic>> createInvitation(String familyId, {required String phone}) async {
    final response = await _client.dio.post('/family/$familyId/invitations', data: {'phone': phone});
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> acceptInvitation({required String token}) async {
    final response = await _client.dio.post('/family/invitations/accept', data: {'token': token});
    return response.data as Map<String, dynamic>;
  }

  Future<void> updateMember(
    String familyId,
    String userId, {
    List<String>? sharedWalletPermissions,
    String? status,
    Map<String, String>? dailyLimitMinor,
    Map<String, String>? monthlyLimitMinor,
  }) async {
    await _client.dio.patch('/family/$familyId/members/$userId', data: {
      if (sharedWalletPermissions != null) 'sharedWalletPermissions': sharedWalletPermissions,
      if (status != null) 'status': status,
      if (dailyLimitMinor != null) 'dailyLimitMinor': dailyLimitMinor,
      if (monthlyLimitMinor != null) 'monthlyLimitMinor': monthlyLimitMinor,
    });
  }

  Future<void> removeMember(String familyId, String userId) async {
    await _client.dio.delete('/family/$familyId/members/$userId');
  }
}
