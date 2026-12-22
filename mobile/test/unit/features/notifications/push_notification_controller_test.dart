import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pricely_mobile/app/router.dart';
import 'package:pricely_mobile/core/networking/http_api_client.dart';
import 'package:pricely_mobile/core/storage/local_cache_service.dart';
import 'package:pricely_mobile/features/auth/application/auth_controller.dart';
import 'package:pricely_mobile/features/notifications/application/push_notification_controller.dart';
import 'package:pricely_mobile/features/notifications/data/push_messaging_client.dart';
import 'package:pricely_mobile/features/shared/data/pricely_backend_gateway.dart';

import '../../../support/in_memory_key_value_store.dart';

class FakePushClient implements PushMessagingClient {
  FakePushClient({this.allow = true, this.installationId = 'fid-123'});

  final bool allow;
  final String installationId;
  final registered = StreamController<String>.broadcast();
  final opened = StreamController<Map<String, String>>.broadcast();
  int registerCalls = 0;
  int unregisterCalls = 0;

  @override
  Future<bool> requestPermission() async => allow;

  @override
  Future<void> register() async {
    registerCalls++;
    registered.add(installationId);
  }

  @override
  Stream<String> get onRegistered => registered.stream;

  @override
  Stream<Map<String, String>> get onOpened => opened.stream;

  @override
  Future<void> unregister() async => unregisterCalls++;
}

const _user = <String, dynamic>{
  'id': 'user-1',
  'email': 'cliente@pricely.app',
  'displayName': 'Cliente Pricely',
  'role': 'customer',
  'profileStats': <String, dynamic>{
    'shoppingListsCount': 0,
    'totalEstimatedSavings': 0,
    'completedOptimizationRuns': 0,
    'contributionsCount': 0,
    'receiptSubmissionsCount': 0,
    'offerReportsCount': 0,
  },
};

void main() {
  late List<http.Request> requests;
  late AuthController auth;
  late PricelyBackendGateway gateway;
  late int logins;
  late int failRegistrations;

  setUp(() {
    requests = [];
    logins = 0;
    failRegistrations = 0;
    gateway = PricelyBackendGateway(
      HttpApiClient(
        client: MockClient((request) async {
          requests.add(request);
          final path = request.url.path;
          if (path.endsWith('/auth/login')) {
            logins++;
            return http.Response(
              jsonEncode({'accessToken': 'access-$logins', 'user': _user}),
              200,
            );
          }
          if (path.endsWith('/auth/me')) {
            return http.Response(jsonEncode(_user), 200);
          }
          if (path.endsWith('/notification-push-devices') &&
              failRegistrations > 0) {
            failRegistrations--;
            return http.Response('{"message":"indisponivel"}', 503);
          }
          if (path.endsWith('/notification-push-devices')) {
            return http.Response(
              jsonEncode({'id': 'device-1', 'isActive': true}),
              201,
            );
          }
          if (path.endsWith('/revoke')) {
            return http.Response(
              jsonEncode({'id': 'device-1', 'isActive': false}),
              201,
            );
          }
          return http.Response('{}', 200);
        }),
      ),
    );
    auth = AuthController(
      cacheService: LocalCacheService(InMemoryKeyValueStore()),
      backendGateway: gateway,
    );
  });

  Iterable<http.Request> pushCalls() =>
      requests.where((r) => r.url.path.contains('notification-push-devices'));

  Future<void> settle() => Future<void>.delayed(Duration.zero);

  test('registers the installation id after login and revokes it on logout',
      () async {
    final client = FakePushClient();
    final controller = PushNotificationController(
      authController: auth,
      backendGateway: gateway,
      client: client,
      platform: 'android',
    );

    await controller.start();
    expect(pushCalls(), isEmpty);

    await auth.signIn(email: 'cliente@pricely.app', password: 'segredo-123');
    await settle();
    await settle();

    final register = pushCalls().single;
    expect(register.headers['authorization'], 'Bearer access-1');
    expect(jsonDecode(register.body), {
      'platform': 'android',
      'deviceToken': 'fid-123',
      'provider': 'fcm',
    });
    expect(controller.registeredDeviceId, 'device-1');

    await auth.signOut();
    await settle();
    await settle();

    final revoke = pushCalls().last;
    expect(revoke.url.path,
        endsWith('/notification-push-devices/device-1/revoke'));
    expect(revoke.headers['authorization'], 'Bearer access-1');
    expect(client.unregisterCalls, 1);
    expect(controller.registeredDeviceId, isNull);
    await controller.dispose();
  });

  test('re-registers when Firebase rotates the installation id', () async {
    final client = FakePushClient();
    final controller = PushNotificationController(
      authController: auth,
      backendGateway: gateway,
      client: client,
      platform: 'ios',
    );
    await controller.start();
    await auth.signIn(email: 'cliente@pricely.app', password: 'segredo-123');
    await settle();
    await settle();

    client.registered.add('fid-novo');
    await settle();
    await settle();

    expect(jsonDecode(pushCalls().last.body)['deviceToken'], 'fid-novo');
    expect(jsonDecode(pushCalls().last.body)['platform'], 'ios');
    await controller.dispose();
  });

  test('registers nothing when notifications are not allowed', () async {
    final client = FakePushClient(allow: false);
    final controller = PushNotificationController(
      authController: auth,
      backendGateway: gateway,
      client: client,
      platform: 'android',
    );
    await controller.start();
    await auth.signIn(email: 'cliente@pricely.app', password: 'segredo-123');
    await settle();
    await settle();

    expect(client.registerCalls, 0);
    expect(pushCalls(), isEmpty);
    await controller.dispose();
  });

  test('opens the screen of the tapped notification', () async {
    final client = FakePushClient();
    final routes = <String>[];
    final controller = PushNotificationController(
      authController: auth,
      backendGateway: gateway,
      client: client,
      platform: 'android',
    );
    await controller.start(onOpenRoute: routes.add);

    client.opened.add({'resourceType': 'receipt_record', 'resourceId': 'r1'});
    client.opened.add({'resourceType': 'shopping_list'});
    client.opened.add({'resourceType': 'product_offer'});
    await settle();

    expect(routes, [
      AppRouter.receiptsRoute,
      AppRouter.optimizationRoute,
      AppRouter.homeRoute,
    ]);
    await controller.dispose();
  });

  test('retries the registration after a failure on the next session change',
      () async {
    failRegistrations = 1;
    final client = FakePushClient();
    final controller = PushNotificationController(
      authController: auth,
      backendGateway: gateway,
      client: client,
      platform: 'android',
    );
    await controller.start();
    await auth.signIn(email: 'cliente@pricely.app', password: 'segredo-123');
    await settle();
    await settle();
    expect(controller.registeredDeviceId, isNull);

    await auth.refreshProfile();
    await settle();
    await settle();

    expect(controller.registeredDeviceId, 'device-1');
    expect(
      pushCalls().where((r) => r.url.path.endsWith('/revoke')),
      isEmpty,
    );
    await controller.dispose();
  });

  test('switching session re-registers without revoking the device', () async {
    final client = FakePushClient();
    final controller = PushNotificationController(
      authController: auth,
      backendGateway: gateway,
      client: client,
      platform: 'android',
    );
    await controller.start();
    await auth.signIn(email: 'cliente@pricely.app', password: 'segredo-123');
    await settle();
    await settle();
    await auth.signIn(email: 'outra@pricely.app', password: 'segredo-456');
    await settle();
    await settle();

    final registrations = pushCalls().toList();
    expect(registrations.where((r) => r.url.path.endsWith('/revoke')), isEmpty);
    expect(registrations.last.headers['authorization'], 'Bearer access-2');
    expect(client.unregisterCalls, 0);
    await controller.dispose();
  });
}
