-- Token do aparelho cifrado (AES-256-GCM) para o envio pelo FCM; o hash continua sendo a chave única.
ALTER TABLE "UserPushDevice" ADD COLUMN "deviceTokenCiphertext" TEXT;
