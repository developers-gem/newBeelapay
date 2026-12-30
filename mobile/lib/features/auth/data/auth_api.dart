import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/secure_token_storage.dart';

/// Thin wrapper over the auth/profile/KYC endpoints documented in
/// packages/api-contracts/openapi/openapi.yaml. Mirrors
/// web/client/src/features/{auth,profile,kyc}/*.api.js so every client speaks
/// to the backend the same way.
class AuthApi {
  AuthApi(this._client, this._tokenStorage);

  final ApiClient _client;
  final SecureTokenStorage _tokenStorage;

  Future<Map<String, dynamic>> _deviceInfo() async => {
        'fingerprint': await _tokenStorage.readOrCreateDeviceFingerprint(),
        'platform': kIsWeb ? 'unknown' : switch (defaultTargetPlatform) { TargetPlatform.iOS => 'ios', TargetPlatform.android => 'android', _ => 'unknown' },
        'name': 'BeelaPay mobile app',
      };

  Future<Map<String, dynamic>> register({
    required String phone,
    required String legalName,
    required String residenceCountry,
    required String password,
    String? email,
  }) async {
    final response = await _client.dio.post('/auth/register', data: {
      'phone': phone,
      'legalName': legalName,
      'residenceCountry': residenceCountry,
      'password': password,
      if (email != null) 'email': email,
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> requestOtp({required String phone, required String purpose}) async {
    final response = await _client.dio.post('/auth/otp/request', data: {
      'phone': phone,
      'purpose': purpose,
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> verifyOtp({
    required String phone,
    required String code,
    required String purpose,
  }) async {
    final response = await _client.dio.post('/auth/otp/verify', data: {
      'phone': phone,
      'code': code,
      'purpose': purpose,
      'device': await _deviceInfo(),
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> login({required String phone, required String password}) async {
    final response = await _client.dio.post('/auth/login', data: {
      'phone': phone,
      'password': password,
      'device': await _deviceInfo(),
    });
    return response.data as Map<String, dynamic>;
  }

  Future<void> logout(String refreshToken) async {
    await _client.dio.post('/auth/logout', data: {'refreshToken': refreshToken});
  }

  Future<Map<String, dynamic>> forgotPassword(String phone) async {
    final response = await _client.dio.post('/auth/forgot-password', data: {'phone': phone});
    return response.data as Map<String, dynamic>;
  }

  Future<void> resetPassword({
    required String phone,
    required String code,
    required String newPassword,
  }) async {
    await _client.dio.post('/auth/reset-password', data: {
      'phone': phone,
      'code': code,
      'newPassword': newPassword,
    });
  }

  /// Replacing an existing PIN needs [currentPin], or a [resetCode] from
  /// `requestOtp(purpose: 'pin_reset')` when it has been forgotten.
  Future<void> createPin(String pin, {String? currentPin, String? resetCode}) async {
    await _client.dio.post('/auth/pin', data: {
      'pin': pin,
      if (currentPin != null) 'currentPin': currentPin,
      if (resetCode != null) 'resetCode': resetCode,
    });
  }

  Future<bool> verifyPin(String pin) async {
    final response = await _client.dio.post('/auth/pin/verify', data: {'pin': pin});
    return response.data['verified'] == true;
  }

  Future<Map<String, dynamic>> me() async {
    final response = await _client.dio.get('/me');
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> updateProfile(Map<String, dynamic> updates) async {
    final response = await _client.dio.patch('/me', data: updates);
    return response.data as Map<String, dynamic>;
  }

  Future<List<dynamic>> listDevices() async {
    final response = await _client.dio.get('/me/devices');
    return response.data['devices'] as List<dynamic>;
  }

  Future<void> revokeDevice(String deviceId) async {
    await _client.dio.delete('/me/devices/$deviceId');
  }

  Future<Map<String, dynamic>> uploadKycDocument({
    required String docType,
    required String filePath,
    required String filename,
  }) async {
    final form = FormData.fromMap({
      'docType': docType,
      'file': await MultipartFile.fromFile(filePath, filename: filename),
    });
    final response = await _client.dio.post('/kyc/documents', data: form);
    return response.data as Map<String, dynamic>;
  }

  Future<List<dynamic>> listKycDocuments() async {
    final response = await _client.dio.get('/kyc/documents');
    return response.data['documents'] as List<dynamic>;
  }

  Future<Map<String, dynamic>> submitKyc(List<String> documentIds) async {
    final response = await _client.dio.post('/kyc/submit', data: {'documentIds': documentIds});
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> kycStatus() async {
    final response = await _client.dio.get('/kyc/status');
    return response.data as Map<String, dynamic>;
  }
}
