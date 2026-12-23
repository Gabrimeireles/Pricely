const LOCAL_DEFAULT = 'changeme-local-secret';

// O padrão local está no repositório: em produção ele permitiria forjar o token de qualquer usuário.
export function resolveJwtSecret(): string {
  const secret = process.env.JWT_ACCESS_SECRET?.trim();

  if (
    process.env.NODE_ENV === 'production' &&
    (!secret || secret === LOCAL_DEFAULT)
  ) {
    throw new Error(
      'JWT_ACCESS_SECRET é obrigatório em produção e não pode ser o valor padrão local',
    );
  }

  return secret || LOCAL_DEFAULT;
}
