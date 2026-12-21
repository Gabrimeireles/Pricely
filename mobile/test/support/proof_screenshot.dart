import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// Salva um PNG da tela atual em $PROOF_DIR/<nome>.png, em tamanho de celular (Pixel 7).
/// [focus] é rolado até ficar visível antes da captura. Fora do modo prova não faz nada,
/// então pode ficar dentro dos widget tests normais marcando os estados que valem prova.
Future<void> proofScreenshot(WidgetTester tester, String name, {Finder? focus}) async {
  final dir = Platform.environment['PROOF_DIR'];
  if (dir == null) return;

  tester.view.physicalSize = const Size(1080, 2400);
  tester.view.devicePixelRatio = 2.625;
  addTearDown(tester.view.reset);
  await tester.pumpAndSettle();
  if (focus != null) {
    await tester.ensureVisible(focus);
    await tester.pumpAndSettle();
  }

  final view = tester.binding.renderViews.first;
  final layer = view.debugLayer! as OffsetLayer;
  // A camada raiz está em pixels físicos (tamanho lógico × devicePixelRatio).
  final size = view.size * view.flutterView.devicePixelRatio;
  await tester.runAsync(() async {
    final image = await layer.toImage(Offset.zero & size, pixelRatio: 1);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final file = File('$dir/$name.png');
    await file.parent.create(recursive: true);
    await file.writeAsBytes(bytes!.buffer.asUint8List());
  });
}
