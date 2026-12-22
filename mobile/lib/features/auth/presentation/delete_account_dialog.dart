import 'package:material_ui/material_ui.dart';

import '../application/auth_controller.dart';

/// Pede a senha e exclui a conta. Ao excluir, o AuthController desconecta e o app volta ao login.
Future<void> showDeleteAccountDialog(
  BuildContext context,
  AuthController authController,
) {
  return showDialog<void>(
    context: context,
    builder: (_) => _DeleteAccountDialog(authController: authController),
  );
}

class _DeleteAccountDialog extends StatefulWidget {
  const _DeleteAccountDialog({required this.authController});

  final AuthController authController;

  @override
  State<_DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<_DeleteAccountDialog> {
  final _password = TextEditingController();
  bool _sending = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _sending = true;
      _error = null;
    });
    final error = await widget.authController.deleteAccount(_password.text);
    if (!mounted) return;
    // Excluída, ou sessão expirada (o controller já desconectou): fecha e avisa.
    if (error == null || !widget.authController.isAuthenticated) {
      final messenger = ScaffoldMessenger.maybeOf(context);
      Navigator.of(context).pop();
      messenger?.showSnackBar(
        SnackBar(content: Text(error ?? 'Sua conta foi excluída.')),
      );
      return;
    }
    setState(() {
      _sending = false;
      _error = error;
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AlertDialog(
      title: const Text('Excluir conta'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Isso apaga a sua conta, listas, notas enviadas, localizações, '
            'preferências e aparelhos cadastrados. Não dá para desfazer. '
            'Para confirmar, digite a sua senha.',
          ),
          const SizedBox(height: 12),
          TextField(
            key: const Key('delete-account-password'),
            controller: _password,
            obscureText: true,
            autofillHints: const [AutofillHints.password],
            decoration: const InputDecoration(labelText: 'Senha atual'),
            onChanged: (_) => setState(() {}),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(
              _error!,
              style: TextStyle(color: theme.colorScheme.error),
            ),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _sending ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancelar'),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: theme.colorScheme.error,
          ),
          onPressed: _sending || _password.text.isEmpty ? null : _submit,
          child: Text(_sending ? 'Excluindo…' : 'Excluir minha conta'),
        ),
      ],
    );
  }
}
