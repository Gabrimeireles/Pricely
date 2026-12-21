import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';

// Em modo prova (PROOF_DIR definido por scripts/proof.sh) carrega Roboto e os ícones do SDK:
// sem isso o flutter_test desenha todo texto como caixas (fonte Ahem). Fora do modo prova nada muda,
// para não alterar a métrica de texto dos testes normais.
Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  final flutterRoot = Platform.environment['FLUTTER_ROOT'];
  if (Platform.environment['PROOF_DIR'] != null && flutterRoot != null) {
    final fonts = '$flutterRoot/bin/cache/artifacts/material_fonts';
    Future<void> load(String family, List<String> files) async {
      final loader = FontLoader(family);
      for (final file in files) {
        final bytes = File('$fonts/$file').readAsBytesSync();
        loader.addFont(Future.value(ByteData.sublistView(bytes)));
      }
      await loader.load();
    }

    await load('Roboto', ['Roboto-Regular.ttf', 'Roboto-Medium.ttf', 'Roboto-Bold.ttf']);
    await load('MaterialIcons', ['MaterialIcons-Regular.otf']);
  }
  await testMain();
}
