import 'package:material_ui/material_ui.dart';

import '../../../app/app_scope.dart';
import '../../shopping_lists/application/shopping_list_controller.dart';
import '../../shopping_lists/domain/shopping_list_draft.dart';
import '../../privacy/presentation/sensitive_currency.dart';
import '../application/optimization_controller.dart';
import '../domain/optimization_result.dart';

class MultiMarketResultScreen extends StatelessWidget {
  const MultiMarketResultScreen({
    required this.controller,
    required this.shoppingListController,
    super.key,
  });

  final OptimizationController controller;
  final ShoppingListController shoppingListController;

  @override
  Widget build(BuildContext context) {
    final privacyController =
        AppScope.maybeOf(context)?.monetaryPrivacyController;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Resultado da otimização'),
      ),
      body: AnimatedBuilder(
        animation: Listenable.merge(<Listenable>[
          controller,
          if (privacyController != null) privacyController,
        ]),
        builder: (context, _) {
          final result = controller.result;

          if (controller.isLoading) {
            return const Center(child: CircularProgressIndicator());
          }

          if (controller.errorMessage != null) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    Text(
                      controller.errorMessage!,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: controller.optimize,
                      child: const Text('Tentar novamente'),
                    ),
                  ],
                ),
              ),
            );
          }

          if (result == null) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: <Widget>[
                    const Text(
                      'Nenhum resultado salvo ainda. Rode a otimização para comparar lojas, cobertura e menor total.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    FilledButton(
                      onPressed: controller.optimize,
                      child: const Text('Gerar resultado'),
                    ),
                  ],
                ),
              ),
            );
          }

          return MultiMarketResultView(
            result: result,
            shoppingListController: shoppingListController,
          );
        },
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: controller.optimize,
        label: const Text('Recalcular'),
        icon: const Icon(Icons.auto_graph),
      ),
    );
  }
}

class MultiMarketResultView extends StatelessWidget {
  const MultiMarketResultView({
    required this.result,
    required this.shoppingListController,
    super.key,
  });

  final OptimizationResult result;
  final ShoppingListController shoppingListController;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: <Widget>[
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  result.shoppingListTitle,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 8),
                Text(
                  'Total otimizado: ${formatSensitiveCurrency(context, result.totalCost)}',
                ),
                Text(
                  'Economia estimada: ${formatSensitiveCurrency(context, result.estimatedSavings)}',
                ),
                const SizedBox(height: 8),
                Text(
                  'Compare produto, regra de marca, loja sugerida e subtotal por parada.',
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  'Localização e raio',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                const Text('Raio local padrao: 5 km.'),
                const SizedBox(height: 6),
                const Text(
                  'Modos locais usam a localizacao salva e lojas dentro do raio. O modo cidade ignora distancia e compara toda a regiao.',
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        for (final plan in result.storePlans) ...<Widget>[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    plan.storeName,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Subtotal: ${formatSensitiveCurrency(context, plan.subtotal)}',
                  ),
                  const SizedBox(height: 12),
                  for (final selection in plan.selections)
                    Builder(
                      builder: (context) {
                        final draftItem = _findDraftItem(selection.itemName);

                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: draftItem?.imageUrl != null
                              ? ClipRRect(
                                  borderRadius: BorderRadius.circular(8),
                                  child: Image.network(
                                    draftItem!.imageUrl!,
                                    width: 52,
                                    height: 52,
                                    fit: BoxFit.cover,
                                  ),
                                )
                              : null,
                          title: Text(selection.itemName),
                          subtitle: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: <Widget>[
                              Text(
                                '${selection.quantity} ${selection.unit} - ${_brandRuleLabel(draftItem)} - ${_distanceLabel(selection)}',
                              ),
                              if (_variantLabel(selection).isNotEmpty)
                                Text(_variantLabel(selection)),
                              Text(_trustEvidenceLabel(selection)),
                              if (selection.confidenceNotice != null &&
                                  selection.confidenceNotice!.isNotEmpty)
                                Text(_confidenceNoticeLabel(selection)),
                            ],
                          ),
                          trailing: Text(
                            formatSensitiveCurrency(
                              context,
                              selection.subtotal,
                            ),
                          ),
                        );
                      },
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
        ],
        if (result.unavailableItems.isNotEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    'Itens sem oferta',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 8),
                  for (final item in result.unavailableItems) Text('- $item'),
                ],
              ),
            ),
          ),
      ],
    );
  }

  ShoppingListItemDraft? _findDraftItem(String itemName) {
    for (final item in shoppingListController.draft.items) {
      if (item.name.trim().toLowerCase() == itemName.trim().toLowerCase()) {
        return item;
      }
    }
    return null;
  }

  String _brandRuleLabel(ShoppingListItemDraft? item) {
    if (item == null || item.brandPreferenceMode == 'any') {
      return 'qualquer variante';
    }
    if (item.brandPreferenceMode == 'exact') {
      return 'variante exata: ${item.name}';
    }
    return 'qualquer variante';
  }

  String _distanceLabel(OptimizationSelection selection) {
    final distance = selection.distanceKm;
    if (distance == null) {
      return 'modo cidade';
    }
    return '${distance.toStringAsFixed(1)} km';
  }

  String _variantLabel(OptimizationSelection selection) {
    final variant = selection.selectedVariantName;
    if (variant == null || variant.isEmpty) {
      return '';
    }
    final package = selection.selectedPackageLabel;
    if (package == null || package.isEmpty || variant.contains(package)) {
      return 'Selecionado: $variant';
    }
    return 'Selecionado: $variant - $package';
  }

  String _trustEvidenceLabel(OptimizationSelection selection) {
    final source = selection.sourceLabel ?? 'fonte operacional';
    final trustFactor = selection.trustFactor;
    final trustText = trustFactor == null ? '' : ' - trust $trustFactor/100';
    final evidenceCount = selection.trustEvidenceCount ?? 0;
    final evidenceText = evidenceCount == 0
        ? 'sem nota fiscal aceita ainda'
        : evidenceCount == 1
            ? '1 nota fiscal aceita'
            : '$evidenceCount notas fiscais aceitas';
    final freshness = selection.trustFreshnessDays;
    final freshnessText = freshness == null
        ? ''
        : freshness == 0
            ? ' - validado hoje'
            : ' - validado ha ${freshness}d';

    return 'Confianca da oferta: $source$trustText - $evidenceText$freshnessText';
  }

  String _confidenceNoticeLabel(OptimizationSelection selection) {
    final notice = selection.confidenceNotice ?? selection.confidenceLabel;
    if (notice.toLowerCase().contains('low')) {
      return 'Alerta: evidencia de preco com baixa confianca.';
    }
    return 'Alerta: $notice';
  }
}
