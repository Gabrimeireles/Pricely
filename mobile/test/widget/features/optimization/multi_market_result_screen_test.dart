import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/testing.dart';
import 'package:pricely_mobile/core/networking/http_api_client.dart';
import 'package:pricely_mobile/core/storage/local_cache_service.dart';
import 'package:pricely_mobile/features/auth/application/auth_controller.dart';
import 'package:pricely_mobile/features/optimization/domain/optimization_result.dart';
import 'package:pricely_mobile/features/optimization/presentation/multi_market_result_screen.dart';
import 'package:pricely_mobile/features/shared/data/pricely_backend_gateway.dart';
import 'package:pricely_mobile/features/shopping_lists/application/shopping_list_controller.dart';

import '../../../support/in_memory_key_value_store.dart';

void main() {
  testWidgets('renders total, stores, and unavailable items', (tester) async {
    final cacheService = LocalCacheService(InMemoryKeyValueStore());
    final backendGateway = PricelyBackendGateway(
      HttpApiClient(client: MockClient((request) async => throw UnimplementedError())),
    );
    final authController = AuthController(
      cacheService: cacheService,
      backendGateway: backendGateway,
    );
    final shoppingListController = ShoppingListController(
      cacheService: cacheService,
      authController: authController,
      backendGateway: backendGateway,
    );
    await shoppingListController.addItem(
      name: 'Camil · Arroz',
      brandPreferenceMode: 'exact',
      quantity: 1,
      unit: 'pct',
    );

    final result = OptimizationResult(
      shoppingListTitle: 'Lista da semana',
      generatedAt: DateTime.parse('2026-04-05T12:00:00.000Z'),
      status: 'completed',
      totalCost: 54.7,
      estimatedSavings: 8.5,
      unavailableItems: <String>['Leite vegetal'],
      storePlans: <StoreOptimizationPlan>[
        StoreOptimizationPlan(
          storeName: 'Mercado Azul',
          subtotal: 34.2,
          selections: <OptimizationSelection>[
            OptimizationSelection(
              itemName: 'Camil · Arroz',
              storeName: 'Mercado Azul',
              quantity: 1,
              unit: 'pct',
              unitPrice: 22.9,
              subtotal: 22.9,
              distanceKm: 1.2,
              confidenceLabel: 'high',
              decisionReason: 'selected_confirmed_offer',
              rejectedReason: null,
              sourceLabel: 'Recibo de usuario',
              trustFactor: 82,
              trustLevel: 'high',
              trustEvidenceCount: 4,
              trustFreshnessDays: 3,
              selectedVariantName: 'Arroz tipo 1 1kg',
              selectedPackageLabel: '1 kg',
              confidenceNotice: 'Preco observado em recibo recente.',
            ),
          ],
        ),
        StoreOptimizationPlan(
          storeName: 'Super Verde',
          subtotal: 20.5,
          selections: <OptimizationSelection>[
            OptimizationSelection(
              itemName: 'Banana',
              storeName: 'Super Verde',
              quantity: 5,
              unit: 'un',
              unitPrice: 4.1,
              subtotal: 20.5,
              confidenceLabel: 'medium',
              decisionReason: 'selected_confirmed_offer',
              rejectedReason: null,
            ),
          ],
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: MultiMarketResultView(
            result: result,
            shoppingListController: shoppingListController,
          ),
        ),
      ),
    );

    expect(find.text('Lista da semana'), findsOneWidget);
    expect(find.text('Mercado Azul'), findsOneWidget);
    expect(find.textContaining('Economia estimada'), findsOneWidget);
    expect(find.text('Localização e raio'), findsOneWidget);
    expect(find.text('Raio local padrao: 5 km.'), findsOneWidget);
    expect(find.textContaining('Modos locais usam a localizacao salva'), findsOneWidget);
    expect(find.textContaining('1.2 km'), findsOneWidget);
    expect(find.textContaining('variante exata: Camil · Arroz'), findsOneWidget);
    expect(find.textContaining('Selecionado: Arroz tipo 1 1kg'), findsOneWidget);
    expect(
      find.textContaining('Confianca da oferta: Recibo de usuario'),
      findsOneWidget,
    );
    expect(find.textContaining('trust 82/100'), findsOneWidget);
    expect(find.textContaining('4 notas fiscais aceitas'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Super Verde'), 220);
    expect(find.text('Super Verde'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('- Leite vegetal'), 220);
    expect(find.text('- Leite vegetal'), findsOneWidget);
  });
}
