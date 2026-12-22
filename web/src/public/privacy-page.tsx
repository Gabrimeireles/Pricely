import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

// shortcut: vazio até existir a caixa de contato; preencher antes de publicar o app na loja.
export const PRIVACY_CONTACT_EMAIL = '';

const UPDATED_AT = '22 de dezembro de 2026';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="font-heading text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function PrivacyPage() {
  const contact = PRIVACY_CONTACT_EMAIL ? (
    <a
      className="text-primary underline-offset-4 hover:underline"
      href={`mailto:${PRIVACY_CONTACT_EMAIL}`}
    >
      {PRIVACY_CONTACT_EMAIL}
    </a>
  ) : (
    'o e-mail de contato do Pricely'
  );

  return (
    <main className="bg-background px-4 py-10">
      <article className="mx-auto grid w-full max-w-2xl gap-6 text-sm leading-relaxed text-foreground">
        <header className="grid gap-1">
          <h1 className="font-heading text-2xl font-bold">
            Política de Privacidade
          </h1>
          <p className="text-muted-foreground">Atualizada em {UPDATED_AT}.</p>
        </header>

        <p>
          O Pricely compara preços de supermercado e monta a compra mais barata
          para a sua lista. Esta página explica quais dados o site e o app usam,
          para quê, com quem são compartilhados e como você controla tudo isso,
          conforme a Lei Geral de Proteção de Dados (LGPD).
        </p>

        <Section title="Dados que usamos">
          <ul className="grid list-disc gap-2 pl-5">
            <li>
              <strong>Conta:</strong> nome, e-mail e senha. A senha é guardada
              só como hash; ninguém do Pricely consegue lê-la.
            </li>
            <li>
              <strong>Localização:</strong> a cidade escolhida e, quando você
              pede lojas perto de você, o CEP ou a posição do aparelho
              (aproximada ou precisa, conforme a permissão que você der). Ela
              serve para mostrar lojas e preços na sua região e não é usada para
              mais nada.
            </li>
            <li>
              <strong>Notas fiscais:</strong> quando você envia uma nota, lemos
              o QR code ou a chave de acesso e guardamos a loja, o CNPJ, a data,
              os itens e os preços. Os preços passam a compor as ofertas que
              outras pessoas veem, sem o seu nome.
            </li>
            <li>
              <strong>Câmera:</strong> usada só para ler o QR code da nota. A
              imagem não sai do aparelho; apenas o texto do QR code é enviado.
            </li>
            <li>
              <strong>Listas e otimizações:</strong> as listas de compras que
              você cria e os resultados das otimizações.
            </li>
            <li>
              <strong>Notificações:</strong> o e-mail para avisos (depois que
              você o confirma), as categorias que você escolheu receber e, no
              app, o identificador do aparelho para notificações push, guardado
              criptografado.
            </li>
            <li>
              <strong>Pedidos e relatos:</strong> pedidos de nova cidade ou
              produto e avisos de preço errado, com o nome e o e-mail de contato
              quando você os informa.
            </li>
            <li>
              <strong>Dados técnicos:</strong> registros de acesso e de erro,
              usados para segurança e para corrigir problemas. Senhas e tokens
              são removidos desses registros.
            </li>
          </ul>
        </Section>

        <Section title="Cookies e armazenamento no navegador">
          <p>
            Usamos um único cookie, essencial, que mantém você conectado (
            <code>pricely_refresh</code>), e guardamos no navegador preferências
            de exibição, como o aviso de cidade dispensado. Não usamos cookies
            de publicidade nem de rastreamento.
          </p>
        </Section>

        <Section title="Com quem compartilhamos">
          <p>
            Não vendemos dados nem mostramos publicidade. Alguns serviços
            processam dados em nosso nome:
          </p>
          <ul className="grid list-disc gap-2 pl-5">
            <li>
              <strong>Resend:</strong> envio dos e-mails de confirmação e de
              aviso.
            </li>
            <li>
              <strong>Google Firebase:</strong> entrega das notificações push no
              app.
            </li>
            <li>
              <strong>OpenStreetMap (Nominatim):</strong> recebe só o CEP ou as
              coordenadas, sem nome nem e-mail, para encontrar a sua região.
            </li>
            <li>
              <strong>Cloudflare:</strong> rede que entrega o site e a API.
            </li>
          </ul>
        </Section>

        <Section title="Por quanto tempo guardamos">
          <p>
            Os dados da conta ficam enquanto a conta existir. As sessões expiram
            sozinhas. Quando a conta é excluída, apagamos com ela as listas,
            notas, localizações, preferências e aparelhos; os preços já
            incorporados às ofertas continuam, sem ligação com você.
          </p>
        </Section>

        <Section title="Seus direitos e como exercê-los">
          <p>
            Você pode pedir acesso, correção, cópia ou exclusão dos seus dados e
            revogar consentimentos. As notificações por e-mail e push se ajustam
            em{' '}
            <Link className="text-primary" to="/configuracoes">
              Configurações
            </Link>
            , e todo e-mail traz um link para descadastrar. A conta se exclui na
            hora em Configurações, no site ou no app (veja{' '}
            <Link className="text-primary" to="/excluir-conta">
              como excluir a conta
            </Link>
            ). Para os demais pedidos, escreva para {contact}; respondemos em
            até 15 dias.
          </p>
        </Section>

        <Section title="Mudanças nesta política">
          <p>
            Se esta política mudar, a data no topo é atualizada; mudanças
            importantes são avisadas no app ou por e-mail.
          </p>
        </Section>
      </article>
    </main>
  );
}
