import { Link } from 'react-router-dom';

import { PRIVACY_CONTACT_EMAIL } from './privacy-page';

// Página pública que a ficha da Play Store aponta: explica como excluir a conta sem instalar o app.
export function DeleteAccountPage() {
  return (
    <main className="bg-background px-4 py-10">
      <article className="mx-auto grid w-full max-w-2xl gap-5 text-sm leading-relaxed text-foreground">
        <h1 className="font-heading text-2xl font-bold">
          Excluir a sua conta do Pricely
        </h1>
        <ol className="grid list-decimal gap-2 pl-5">
          <li>
            <Link className="text-primary" to="/entrar">
              Entre na sua conta
            </Link>{' '}
            no site (ou abra o app Pricely).
          </li>
          <li>
            Vá em <strong>Configurações</strong> → <strong>Perfil</strong> →{' '}
            <strong>Excluir conta</strong>.
          </li>
          <li>Digite a sua senha para confirmar.</li>
        </ol>
        <section className="grid gap-2">
          <h2 className="font-heading text-lg font-bold">O que é apagado</h2>
          <p>
            Na hora, apagamos a conta e tudo ligado a ela: listas de compras,
            notas fiscais enviadas, localizações, preferências de notificação,
            e-mail de avisos, aparelhos cadastrados e sessões. Os preços que
            vieram das suas notas continuam nas ofertas, sem nenhum vínculo com
            você. Não dá para desfazer.
          </p>
        </section>
        <section className="grid gap-2">
          <h2 className="font-heading text-lg font-bold">
            Sem acesso à conta?
          </h2>
          <p>
            Se você esqueceu a senha ou não consegue entrar,{' '}
            {PRIVACY_CONTACT_EMAIL ? (
              <>
                escreva para{' '}
                <a
                  className="text-primary"
                  href={`mailto:${PRIVACY_CONTACT_EMAIL}`}
                >
                  {PRIVACY_CONTACT_EMAIL}
                </a>
              </>
            ) : (
              'escreva para o e-mail de contato do Pricely'
            )}{' '}
            a partir do e-mail da conta, pedindo a exclusão. Veja também a{' '}
            <Link className="text-primary" to="/privacidade">
              Política de Privacidade
            </Link>
            .
          </p>
        </section>
      </article>
    </main>
  );
}
