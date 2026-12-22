import 'dart:async';

import '../../../app/router.dart';
import '../../auth/application/auth_controller.dart';
import '../../shared/data/pricely_backend_gateway.dart';
import '../data/push_messaging_client.dart';

/// Registra o aparelho no backend enquanto houver sessão e desfaz no logout.
class PushNotificationController {
  PushNotificationController({
    required AuthController authController,
    required PricelyBackendGateway backendGateway,
    required PushMessagingClient client,
    required String platform,
  })  : _auth = authController,
        _gateway = backendGateway,
        _client = client,
        _platform = platform;

  final AuthController _auth;
  final PricelyBackendGateway _gateway;
  final PushMessagingClient _client;
  final String _platform;

  final List<StreamSubscription<Object>> _subscriptions = [];
  String? _sessionToken;
  String? _deviceId;
  String? _installationId;
  bool _permissionDenied = false;
  Future<void> _pending = Future.value();

  String? get registeredDeviceId => _deviceId;

  /// Destino de cada tipo de recurso das notificações do backend.
  static String routeFor(Map<String, String> data) {
    switch (data['resourceType']) {
      case 'receipt_record':
        return AppRouter.receiptsRoute;
      case 'optimization_run':
      case 'shopping_list':
        return AppRouter.optimizationRoute;
      default:
        return AppRouter.homeRoute;
    }
  }

  Future<void> start({void Function(String route)? onOpenRoute}) {
    _auth.addListener(_onAuthChanged);
    _subscriptions.add(
      _client.onRegistered.listen((installationId) {
        _installationId = installationId;
        _serially(() => _register(installationId));
      }),
    );
    if (onOpenRoute != null) {
      _subscriptions
          .add(_client.onOpened.listen((data) => onOpenRoute(routeFor(data))));
    }
    return _serially(_sync);
  }

  Future<void> dispose() async {
    _auth.removeListener(_onAuthChanged);
    for (final subscription in _subscriptions) {
      await subscription.cancel();
    }
  }

  void _onAuthChanged() => _serially(_sync);

  // Login, logout e troca de token chegam juntos: um de cada vez, na ordem.
  Future<void> _serially(Future<void> Function() step) {
    _pending = _pending.then((_) => step()).catchError((Object _) {});
    return _pending;
  }

  Future<void> _sync() async {
    final accessToken = _auth.isAuthenticated ? _auth.accessToken : null;
    if (accessToken == _sessionToken) {
      return;
    }
    final previousToken = _sessionToken;
    final previousDevice = _deviceId;
    _sessionToken = accessToken;
    _deviceId = null;

    if (previousToken != null && previousDevice != null) {
      // O token de acesso antigo ainda vale no servidor logo após o logout.
      try {
        await _gateway.revokePushDevice(
          accessToken: previousToken,
          deviceId: previousDevice,
        );
      } on Object {
        // Sem rede no logout: o envio seguinte falha no FCM e o backend desativa o aparelho.
      }
      if (accessToken == null) {
        await _client.unregister();
        _installationId = null;
      }
    }
    if (accessToken == null || _permissionDenied) {
      return;
    }
    if (!await _client.requestPermission()) {
      _permissionDenied = true;
      return;
    }
    // Já registrado antes do login: manda o id conhecido; o register() confirma ou troca.
    final known = _installationId;
    if (known != null) {
      await _register(known);
    }
    await _client.register();
  }

  Future<void> _register(String installationId) async {
    final accessToken = _sessionToken;
    if (accessToken == null || _permissionDenied) {
      return;
    }
    final device = await _gateway.registerPushDevice(
      accessToken: accessToken,
      platform: _platform,
      deviceToken: installationId,
    );
    _deviceId = device.id;
  }
}
