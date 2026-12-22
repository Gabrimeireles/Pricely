const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function layout(
  paragraphs: string[],
  action: { label: string; url: string },
  footer?: string,
) {
  const html = [
    '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2933;max-width:520px">',
    ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
    `<p><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">${escapeHtml(action.label)}</a></p>`,
    footer
      ? `<p style="font-size:12px;color:#6b7280">${escapeHtml(footer)}</p>`
      : '',
    '</div>',
  ].join('');
  const text = [...paragraphs, `${action.label}: ${action.url}`, footer ?? '']
    .filter(Boolean)
    .join('\n\n');
  return { html, text };
}

export function confirmationEmail(confirmUrl: string) {
  return {
    subject: 'Confirme seu e-mail de notificações do Pricely',
    ...layout(
      [
        'Você pediu para receber as notificações do Pricely neste e-mail.',
        'Se não foi você, ignore esta mensagem: nada será enviado sem a confirmação.',
      ],
      { label: 'Confirmar e-mail', url: confirmUrl },
    ),
  };
}

export function notificationEmail(input: {
  title: string;
  message: string;
  unsubscribeUrl: string;
  appUrl: string;
}) {
  return {
    subject: input.title,
    ...layout(
      [input.message],
      { label: 'Abrir o Pricely', url: input.appUrl },
      `Para parar de receber estes e-mails: ${input.unsubscribeUrl}`,
    ),
  };
}
