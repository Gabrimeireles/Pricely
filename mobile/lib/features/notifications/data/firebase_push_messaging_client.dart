import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import 'push_messaging_client.dart';

/// Configuração vem do build (--dart-define), nunca de arquivo no repositório.
class FirebasePushMessagingClient implements PushMessagingClient {
  FirebasePushMessagingClient._(this._messaging);

  final FirebaseMessaging _messaging;

  static const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const _senderId =
      String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const _androidAppId =
      String.fromEnvironment('FIREBASE_ANDROID_APP_ID');
  static const _iosAppId = String.fromEnvironment('FIREBASE_IOS_APP_ID');

  /// Sem a configuração do Firebase o app segue normal, só sem push.
  static Future<PushMessagingClient?> fromEnvironment() async {
    final appId = Platform.isIOS ? _iosAppId : _androidAppId;
    if (_apiKey.isEmpty ||
        _projectId.isEmpty ||
        _senderId.isEmpty ||
        appId.isEmpty) {
      return null;
    }
    try {
      await Firebase.initializeApp(
        options: FirebaseOptions(
          apiKey: _apiKey,
          appId: appId,
          messagingSenderId: _senderId,
          projectId: _projectId,
          iosBundleId: Platform.isIOS ? 'dev.grmeireles.pricely' : null,
        ),
      );
      return FirebasePushMessagingClient._(FirebaseMessaging.instance);
    } on Object {
      return null;
    }
  }

  @override
  Future<bool> requestPermission() async {
    final settings = await _messaging.requestPermission();
    return settings.authorizationStatus == AuthorizationStatus.authorized ||
        settings.authorizationStatus == AuthorizationStatus.provisional;
  }

  @override
  Future<void> register() => _messaging.register();

  @override
  Stream<String> get onRegistered => _messaging.onRegistered;

  @override
  Stream<Map<String, String>> get onOpened async* {
    final initial = await _messaging.getInitialMessage();
    if (initial != null) {
      yield _stringData(initial);
    }
    yield* FirebaseMessaging.onMessageOpenedApp.map(_stringData);
  }

  @override
  Future<void> unregister() => _messaging.unregister();

  Map<String, String> _stringData(RemoteMessage message) => {
        for (final entry in message.data.entries)
          if (entry.value is String) entry.key: entry.value as String,
      };
}
