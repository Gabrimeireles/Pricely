/// O que o app precisa do serviço de push; a implementação real é o Firebase.
abstract class PushMessagingClient {
  /// Pede permissão para mostrar notificações; false quando a pessoa nega.
  Future<bool> requestPermission();

  /// Pede o registro; o identificador chega por [onRegistered].
  Future<void> register();

  /// Identificador de envio desta instalação, a cada registro ou troca.
  Stream<String> get onRegistered;

  /// Dados das notificações tocadas, incluindo a que abriu o app.
  Stream<Map<String, String>> get onOpened;

  Future<void> unregister();
}
