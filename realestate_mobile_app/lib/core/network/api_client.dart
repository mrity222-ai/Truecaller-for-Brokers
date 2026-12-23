import 'dart:io';
import 'package:dio/dio.dart';
import '../services/auth_service.dart';
import '../services/settings_service.dart';

class ApiClient {
  static final ApiClient instance = ApiClient._internal();
  ApiClient._internal();

  Dio _buildDio({Duration? receiveTimeout}) {
    final baseUrl = SettingsService.instance.current.serverUrl.trim().replaceAll(RegExp(r'/+$'), '');
    final token = AuthService.instance.currentSession?.token ?? '';

    final dio = Dio(BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: receiveTimeout ?? const Duration(seconds: 15),
      headers: {
        if (token.isNotEmpty) 'Authorization': 'Bearer $token',
      },
    ));

    dio.interceptors.add(InterceptorsWrapper(
      onError: (err, handler) async {
        if (err.response?.statusCode == 401) {
          await AuthService.instance.logout();
        }
        handler.next(err);
      },
    ));

    return dio;
  }

  Future<Response<dynamic>> get(String path, {Map<String, dynamic>? queryParameters}) {
    return _buildDio().get(path, queryParameters: queryParameters);
  }

  Future<Response<dynamic>> post(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Duration? receiveTimeout,
  }) {
    return _buildDio(receiveTimeout: receiveTimeout).post(path, data: data, queryParameters: queryParameters);
  }

  Future<Response<dynamic>> patch(String path, {dynamic data}) {
    return _buildDio().patch(path, data: data);
  }

  Future<Response<dynamic>> delete(String path) {
    return _buildDio().delete(path);
  }

  Future<String?> uploadPropertyImage(File file) async {
    final fileName = file.path.split(Platform.pathSeparator).last;
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(file.path, filename: fileName),
    });
    final res = await _buildDio().post('/api/v1/broker/inventory/upload-image', data: formData);
    if (res.data is Map && res.data['url'] != null) {
      return res.data['url'].toString();
    }
    return null;
  }
}
