import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:pricely_mobile/core/networking/http_api_client.dart';
import 'package:pricely_mobile/core/storage/local_cache_service.dart';
import 'package:pricely_mobile/features/auth/application/auth_controller.dart';
import 'package:pricely_mobile/features/auth/presentation/delete_account_dialog.dart';
import 'package:pricely_mobile/features/shared/data/pricely_backend_gateway.dart';

import '../../../support/in_memory_key_value_store.dart';

void main() {
  testWidgets('shows the server reason and keeps the dialog open on 403',
      (tester) async {
    final cache = LocalCacheService(InMemoryKeyValueStore());
    await cache.saveAuthToken('token-w');
    final controller = AuthController(
      cacheService: cache,
      backendGateway: PricelyBackendGateway(
        HttpApiClient(
          client: MockClient((request) async {
            if (request.method == 'DELETE') {
              return http.Response(
                jsonEncode({'message': 'Senha incorreta.'}),
                403,
              );
            }
            return http.Response(
              jsonEncode(<String, dynamic>{
                'id': 'user-w',
                'email': 'w@pricely.app',
                'displayName': 'W',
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
    await tester.runAsync(controller.bootstrap);

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => TextButton(
            onPressed: () => showDeleteAccountDialog(context, controller),
            child: const Text('abrir'),
          ),
        ),
      ),
    );
    await tester.tap(find.text('abrir'));
    await tester.pumpAndSettle();

    final submit = find.widgetWithText(FilledButton, 'Excluir minha conta');
    expect(tester.widget<FilledButton>(submit).onPressed, isNull);

    await tester.enterText(
      find.byKey(const Key('delete-account-password')),
      'errada-123',
    );
    await tester.pump();
    expect(tester.widget<FilledButton>(submit).onPressed, isNotNull);

    await tester.runAsync(() async {
      await tester.tap(submit);
      await Future<void>.delayed(const Duration(milliseconds: 50));
    });
    await tester.pumpAndSettle();

    expect(find.text('Senha incorreta.'), findsOneWidget);
    expect(find.text('Excluir conta'), findsOneWidget);
    expect(controller.isAuthenticated, isTrue);
  });
}
