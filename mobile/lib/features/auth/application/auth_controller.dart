import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../../../core/networking/http_api_client.dart';
import '../../../core/storage/local_cache_service.dart';
import '../../shared/data/pricely_backend_gateway.dart';

class AuthController extends ChangeNotifier {
  AuthController({
    required LocalCacheService cacheService,
    required PricelyBackendGateway backendGateway,
  })  : _cacheService = cacheService,
        _backendGateway = backendGateway;

  final LocalCacheService _cacheService;
  final PricelyBackendGateway _backendGateway;

  AuthUser? _currentUser;
  String? _accessToken;
  bool _isReady = false;
  bool _isLoading = false;
  String? _errorMessage;

  AuthUser? get currentUser => _currentUser;
  String? get accessToken => _accessToken;
  bool get isReady => _isReady;
  bool get isLoading => _isLoading;
  bool get isAuthenticated => _accessToken != null && _currentUser != null;
  String? get errorMessage => _errorMessage;

  Future<void> bootstrap() async {
    _accessToken = await _cacheService.loadAuthToken();

    if (_accessToken == null || _accessToken!.isEmpty) {
      _isReady = true;
      notifyListeners();
      return;
    }

    try {
      _currentUser = await _backendGateway.fetchProfile(_accessToken!);
    } catch (_) {
      await signOut();
    } finally {
      _isReady = true;
      notifyListeners();
    }
  }

  Future<void> signIn({
    required String email,
    required String password,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final session = await _backendGateway.signIn(
        email: email,
        password: password,
      );
      _accessToken = session.accessToken;
      _currentUser = session.user;
      await _cacheService.saveAuthToken(session.accessToken);
    } catch (error) {
      // 429: o servidor diz quanto tempo esperar depois de muitas senhas erradas.
      _errorMessage = error is ApiException && error.statusCode == 429
          ? _serverMessage(error.message) ?? 'Muitas tentativas. Tente mais tarde.'
          : 'Nao foi possivel entrar agora.';
      rethrow;
    } finally {
      _isLoading = false;
      _isReady = true;
      notifyListeners();
    }
  }

  Future<void> register({
    required String displayName,
    required String email,
    required String password,
  }) async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final session = await _backendGateway.register(
        displayName: displayName,
        email: email,
        password: password,
      );
      _accessToken = session.accessToken;
      _currentUser = session.user;
      await _cacheService.saveAuthToken(session.accessToken);
    } catch (error) {
      _errorMessage = 'Nao foi possivel criar a conta agora.';
      rethrow;
    } finally {
      _isLoading = false;
      _isReady = true;
      notifyListeners();
    }
  }

  Future<void> refreshProfile() async {
    if (_accessToken == null) {
      return;
    }

    _currentUser = await _backendGateway.fetchProfile(_accessToken!);
    notifyListeners();
  }

  Future<void> updatePreferredRegion(String regionSlug) async {
    if (_accessToken == null) {
      return;
    }

    _currentUser = await _backendGateway.updatePreferredRegion(
      accessToken: _accessToken!,
      regionSlug: regionSlug,
    );
    notifyListeners();
  }

  /// Exclui a conta no servidor e desconecta. Devolve a mensagem de erro, ou null se excluiu.
  Future<String?> deleteAccount(String password) async {
    final token = _accessToken;
    if (token == null) {
      return 'Entre na conta para excluí-la.';
    }

    try {
      await _backendGateway.deleteAccount(
        accessToken: token,
        password: password,
      );
    } on ApiException catch (error) {
      // O app não renova o token de acesso (15 min): no 401, desconecta para a pessoa entrar de novo.
      if (error.statusCode == 401) {
        await signOut();
        return 'Sua sessão expirou. Entre de novo para excluir a conta.';
      }
      // 403 traz o motivo (senha errada, conta de administrador); o resto é falha de rede ou servidor.
      return error.statusCode == 403 || error.statusCode == 429
          ? _serverMessage(error.message) ?? 'Senha incorreta.'
          : 'Não deu para excluir agora. Tente de novo em instantes.';
    } catch (_) {
      return 'Não deu para excluir agora. Tente de novo em instantes.';
    }

    await signOut();
    return null;
  }

  String? _serverMessage(String body) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is! Map<String, dynamic>) return null;
      final error = decoded['error'];
      final message =
          error is Map<String, dynamic> ? error['message'] : decoded['message'];
      return message is String ? message : null;
    } on FormatException {
      return null;
    }
  }

  Future<void> signOut() async {
    _accessToken = null;
    _currentUser = null;
    _errorMessage = null;
    await _cacheService.clearAuthToken();
    notifyListeners();
  }
}
