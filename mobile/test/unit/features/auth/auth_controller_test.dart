import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pricely_mobile/core/networking/http_api_client.dart';
import 'package:pricely_mobile/core/storage/local_cache_service.dart';
import 'package:pricely_mobile/features/auth/application/auth_controller.dart';
import 'package:pricely_mobile/features/shared/data/pricely_backend_gateway.dart';

import '../../../support/in_memory_key_value_store.dart';

void main() {
  test('bootstraps an existing shared session from stored token', () async {
    final cacheService = LocalCacheService(InMemoryKeyValueStore());
    await cacheService.saveAuthToken('token-123');

    final backendGateway = PricelyBackendGateway(
      HttpApiClient(
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/me')) {
            return http.Response(
              jsonEncode(<String, dynamic>{
                'id': 'user-1',
                'email': 'cliente@pricely.app',
                'displayName': 'Cliente Pricely',
                'role': 'customer',
                'profileStats': <String, dynamic>{
                  'shoppingListsCount': 2,
                  'totalEstimatedSavings': 18.9,
                  'completedOptimizationRuns': 1,
                  'contributionsCount': 0,
                  'receiptSubmissionsCount': 0,
                  'offerReportsCount': 0,
                },
              }),
              200,
            );
          }

          return http.Response('{}', 404);
        }),
      ),
    );

    final controller = AuthController(
      cacheService: cacheService,
      backendGateway: backendGateway,
    );

    await controller.bootstrap();

    expect(controller.isAuthenticated, isTrue);
    expect(controller.currentUser?.email, 'cliente@pricely.app');
    expect(controller.currentUser?.shoppingListsCount, 2);
  });

  test('signs in and persists the shared-account token', () async {
    final cacheService = LocalCacheService(InMemoryKeyValueStore());

    final backendGateway = PricelyBackendGateway(
      HttpApiClient(
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/login')) {
            return http.Response(
              jsonEncode(<String, dynamic>{
                'accessToken': 'jwt-456',
                'user': <String, dynamic>{
                  'id': 'user-2',
                  'email': 'admin@pricely.app',
                  'displayName': 'Admin Pricely',
                  'role': 'admin',
                  'profileStats': <String, dynamic>{
                    'shoppingListsCount': 3,
                    'totalEstimatedSavings': 44.1,
                    'completedOptimizationRuns': 4,
                    'contributionsCount': 1,
                    'receiptSubmissionsCount': 0,
                    'offerReportsCount': 0,
                  },
                },
              }),
              200,
            );
          }

          return http.Response('{}', 404);
        }),
      ),
    );

    final controller = AuthController(
      cacheService: cacheService,
      backendGateway: backendGateway,
    );

    await controller.signIn(
      email: 'admin@pricely.app',
      password: 'admin-password',
    );

    expect(controller.isAuthenticated, isTrue);
    expect(controller.currentUser?.role, 'admin');
    expect(controller.currentUser?.entitlementPlan, 'free');
    expect(controller.currentUser?.monthlyFreeOptimizationTokens, 2);
    expect(controller.currentUser?.checkoutEnabled, isFalse);
    expect(await cacheService.loadAuthToken(), 'jwt-456');
  });

  test('parses premium entitlement as read-only profile state', () {
    final user = AuthUser.fromJson(<String, dynamic>{
      'id': 'user-premium',
      'email': 'admin@pricely.app',
      'displayName': 'Admin Pricely',
      'role': 'admin',
      'profileStats': <String, dynamic>{},
      'entitlement': <String, dynamic>{
        'plan': 'premium',
        'status': 'active',
        'availableOptimizationTokens': 0,
        'monthlyFreeOptimizationTokens': 2,
        'checkoutEnabled': false,
      },
    });

    expect(user.entitlementPlan, 'premium');
    expect(user.entitlementStatus, 'active');
    expect(user.monthlyFreeOptimizationTokens, 2);
    expect(user.checkoutEnabled, isFalse);
  });

  test('updates preferred region through the shared profile endpoint', () async {
    final cacheService = LocalCacheService(InMemoryKeyValueStore());
    await cacheService.saveAuthToken('jwt-789');

    final backendGateway = PricelyBackendGateway(
      HttpApiClient(
        client: MockClient((request) async {
          if (request.url.path.endsWith('/auth/me')) {
            return http.Response(
              jsonEncode(<String, dynamic>{
                'id': 'user-3',
                'email': 'cliente@pricely.app',
                'displayName': 'Cliente Pricely',
                'role': 'customer',
                'preferredRegionSlug': null,
                'profileStats': <String, dynamic>{
                  'shoppingListsCount': 1,
                  'totalEstimatedSavings': 12.4,
                  'completedOptimizationRuns': 1,
                  'contributionsCount': 0,
                  'receiptSubmissionsCount': 0,
                  'offerReportsCount': 0,
                },
              }),
              200,
            );
          }

          if (request.url.path.endsWith('/auth/preferred-region')) {
            return http.Response(
              jsonEncode(<String, dynamic>{
                'id': 'user-3',
                'email': 'cliente@pricely.app',
                'displayName': 'Cliente Pricely',
                'role': 'customer',
                'preferredRegionSlug': 'sao-paulo-sp',
                'profileStats': <String, dynamic>{
                  'shoppingListsCount': 1,
                  'totalEstimatedSavings': 12.4,
                  'completedOptimizationRuns': 1,
                  'contributionsCount': 0,
                  'receiptSubmissionsCount': 0,
                  'offerReportsCount': 0,
                },
              }),
              200,
            );
          }

          return http.Response('{}', 404);
        }),
      ),
    );

    final controller = AuthController(
      cacheService: cacheService,
      backendGateway: backendGateway,
    );

    await controller.bootstrap();
    await controller.updatePreferredRegion('sao-paulo-sp');

    expect(controller.currentUser?.preferredRegionSlug, 'sao-paulo-sp');
  });

  group('deleteAccount', () {
    Future<(AuthController, LocalCacheService, List<http.Request>)> signedIn(
      http.Response Function() onDelete,
    ) async {
      final cacheService = LocalCacheService(InMemoryKeyValueStore());
      await cacheService.saveAuthToken('token-del');
      final requests = <http.Request>[];
      final controller = AuthController(
        cacheService: cacheService,
        backendGateway: PricelyBackendGateway(
          HttpApiClient(
            client: MockClient((request) async {
              requests.add(request);
              if (request.method == 'DELETE') return onDelete();
              return http.Response(
                jsonEncode(<String, dynamic>{
                  'id': 'user-9',
                  'email': 'apagar@pricely.app',
                  'displayName': 'Apagar',
                  'role': 'customer',
                  'profileStats': <String, dynamic>{
                    'shoppingListsCount': 0,
                    'totalEstimatedSavings': 0,
                    'completedOptimizationRuns': 0,
                    'contributionsCount': 0,
                    'receiptSubmissionsCount': 0,
                    'offerReportsCount': 0,
                  },
                }),
                200,
              );
            }),
          ),
        ),
      );
      await controller.bootstrap();
      return (controller, cacheService, requests);
    }

    test('sends the password, then signs out and clears the token', () async {
      final (controller, cache, requests) =
          await signedIn(() => http.Response('', 204));

      final error = await controller.deleteAccount('minha-senha-1');

      expect(error, isNull);
      final delete = requests.singleWhere((r) => r.method == 'DELETE');
      expect(delete.url.path, endsWith('/auth/me'));
      expect(delete.headers['Authorization'], 'Bearer token-del');
      expect(jsonDecode(delete.body), {'password': 'minha-senha-1'});
      expect(controller.isAuthenticated, isFalse);
      expect(await cache.loadAuthToken(), isNull);
    });

    test('wrong password keeps the session and returns the server reason',
        () async {
      final (controller, cache, _) = await signedIn(
        () => http.Response(
          jsonEncode({
            'statusCode': 403,
            'error': {'message': 'Senha incorreta.', 'statusCode': 403},
          }),
          403,
        ),
      );

      final error = await controller.deleteAccount('errada-123');

      expect(error, 'Senha incorreta.');
      expect(controller.isAuthenticated, isTrue);
      expect(await cache.loadAuthToken(), 'token-del');
    });

    test('expired access token signs out and asks to sign in again', () async {
      final (controller, cache, _) = await signedIn(
        () => http.Response('{"statusCode":401}', 401),
      );

      final error = await controller.deleteAccount('minha-senha-1');

      expect(error, contains('Entre de novo'));
      expect(controller.isAuthenticated, isFalse);
      expect(await cache.loadAuthToken(), isNull);
    });

    test('server failure keeps the session with a retry message', () async {
      final (controller, _, _) = await signedIn(() => http.Response('', 503));

      final error = await controller.deleteAccount('minha-senha-1');

      expect(error, contains('Tente de novo'));
      expect(controller.isAuthenticated, isTrue);
    });
  });

  test('too many wrong passwords shows the wait from the server', () async {
    final controller = AuthController(
      cacheService: LocalCacheService(InMemoryKeyValueStore()),
      backendGateway: PricelyBackendGateway(
        HttpApiClient(
          client: MockClient(
            (_) async => http.Response(
              jsonEncode({
                'statusCode': 429,
                'error': {
                  'message':
                      'Muitas tentativas com senha errada. Tente de novo em 15 min.',
                  'retryAfterSeconds': 900,
                },
              }),
              429,
            ),
          ),
        ),
      ),
    );

    await expectLater(
      controller.signIn(email: 'a@pricely.app', password: 'errada-123'),
      throwsA(isA<ApiException>()),
    );
    expect(controller.errorMessage, contains('15 min'));
  });
}
