import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

// AES-256-GCM com chave derivada do segredo; formato iv.tag.dados em base64url.
// Trocar o segredo invalida os tokens guardados até o app registrar de novo (ele registra a cada abertura).
function key() {
  const secret = process.env.PUSH_TOKEN_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new Error(
      'PUSH_TOKEN_SECRET ou JWT_ACCESS_SECRET precisa estar definido',
    );
  }
  return createHash('sha256').update(`push-token:${secret}`).digest();
}

export function encryptPushToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((part) => part.toString('base64url'))
    .join('.');
}

export function decryptPushToken(ciphertext: string) {
  const [iv, tag, data] = ciphertext
    .split('.')
    .map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    'utf8',
  );
}
