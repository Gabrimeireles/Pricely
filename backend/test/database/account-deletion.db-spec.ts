import { randomUUID } from 'node:crypto';

import { ForbiddenException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcryptjs';

import { AuthService } from '../../src/auth/auth.service';
import { PrismaService } from '../../src/persistence/prisma.service';
import { UsersService } from '../../src/users/users.service';

// Roda contra o Postgres de DATABASE_URL (npm run test:db): prova a cascata real do banco,
// que um mock não mostra. Excluir a conta apaga o que é do usuário; a oferta da nota fica.
jest.setTimeout(60_000);

const prisma = new PrismaService();
const auth = new AuthService(
  new UsersService(prisma),
  new JwtService({ secret: 'test' }),
  prisma,
);
const tag = `deletion-${randomUUID().slice(0, 8)}`;
const regionId = randomUUID();
const storeId = randomUUID();
const productId = randomUUID();
const variantId = randomUUID();
const offerId = randomUUID();
const userIds: string[] = [];
const jobIds: string[] = [];

async function seedUser(role: 'customer' | 'admin') {
  const user = await prisma.userAccount.create({
    data: {
      email: `${tag}-${role}-${userIds.length}@example.test`,
      passwordHash: await hash('senha-certa-123', 4),
      displayName: 'Pessoa Teste',
      role,
    },
  });
  userIds.push(user.id);
  return user;
}

beforeAll(async () => {
  jest.spyOn(Logger.prototype, 'log').mockImplementation();
  await prisma.region.create({
    data: { id: regionId, slug: tag, name: 'Exclusão', stateCode: 'SP' },
  });
  await prisma.establishment.create({
    data: {
      id: storeId,
      brandName: 'Loja',
      unitName: 'Centro',
      cnpj: tag,
      cityName: 'São Paulo',
      neighborhood: 'Centro',
      regionId,
    },
  });
  await prisma.catalogProduct.create({
    data: {
      id: productId,
      slug: tag,
      name: 'Café',
      category: 'mercearia',
      defaultUnit: tag,
    },
  });
  await prisma.productVariant.create({
    data: {
      id: variantId,
      catalogProductId: productId,
      slug: tag,
      displayName: 'Café 500g',
    },
  });
});

afterAll(async () => {
  await prisma.productOffer.deleteMany({ where: { id: offerId } });
  await prisma.userAccount.deleteMany({ where: { id: { in: userIds } } });
  await prisma.processingJob.deleteMany({ where: { id: { in: jobIds } } });
  await prisma.productVariant.deleteMany({ where: { id: variantId } });
  await prisma.catalogProduct.deleteMany({ where: { id: productId } });
  await prisma.establishment.deleteMany({ where: { id: storeId } });
  await prisma.region.deleteMany({ where: { id: regionId } });
  await prisma.$disconnect();
});

it('apaga a conta e tudo que é dela, mantendo a oferta da nota sem o vínculo', async () => {
  const user = await seedUser('customer');
  const userId = user.id;
  await prisma.userSession.create({
    data: {
      userId,
      refreshTokenHash: `${tag}-session`,
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  await prisma.shoppingList.create({ data: { userId, name: 'Semana' } });
  await prisma.userLocationPreference.create({
    data: { userId, regionId, label: 'Casa' },
  });
  await prisma.userNotificationPreference.create({ data: { userId } });
  await prisma.userPushDevice.create({
    data: {
      userId,
      platform: 'android',
      deviceTokenHash: `${tag}-device`,
      deviceTokenTail: 'abcd',
    },
  });
  const job = await prisma.processingJob.create({
    data: {
      queueName: 'receipt-processing',
      jobType: 'receipt_processing',
      resourceType: 'receipt_record',
      resourceId: randomUUID(),
    },
  });
  const otherJob = await prisma.processingJob.create({
    data: {
      queueName: 'receipt-processing',
      jobType: 'receipt_processing',
      resourceType: 'receipt_record',
      resourceId: randomUUID(),
    },
  });
  jobIds.push(job.id, otherJob.id);
  const receipt = await prisma.receiptRecord.create({
    data: {
      userId,
      sourceType: 'qr_code_url',
      establishmentId: storeId,
      jobId: job.id,
    },
  });
  await prisma.productOffer.create({
    data: {
      id: offerId,
      catalogProductId: productId,
      productVariantId: variantId,
      establishmentId: storeId,
      displayName: 'Café 500g',
      packageLabel: '500g',
      priceAmount: '19.90',
      availabilityStatus: 'available',
      confidenceLevel: 'high',
      sourceType: 'receipt',
      observedAt: new Date(),
      receiptRecordId: receipt.id,
    },
  });

  await auth.deleteAccount(userId, 'senha-certa-123');

  const where = { where: { userId } };
  expect(
    await prisma.userAccount.findUnique({ where: { id: userId } }),
  ).toBeNull();
  expect(
    await Promise.all([
      prisma.userSession.count(where),
      prisma.shoppingList.count(where),
      prisma.userLocationPreference.count(where),
      prisma.userNotificationPreference.count(where),
      prisma.userPushDevice.count(where),
      prisma.receiptRecord.count(where),
    ]),
  ).toEqual([0, 0, 0, 0, 0, 0]);
  const offer = await prisma.productOffer.findUnique({
    where: { id: offerId },
  });
  expect(offer?.receiptRecordId).toBeNull();
  // O job da nota sai junto; job sem ligação com a conta fica.
  expect(
    await prisma.processingJob.findUnique({ where: { id: job.id } }),
  ).toBeNull();
  expect(
    await prisma.processingJob.findUnique({ where: { id: otherJob.id } }),
  ).not.toBeNull();
});

it('recusa senha errada e conta de administrador sem apagar nada', async () => {
  const customer = await seedUser('customer');
  const admin = await seedUser('admin');

  await expect(
    auth.deleteAccount(customer.id, 'senha-errada-99'),
  ).rejects.toBeInstanceOf(ForbiddenException);
  await expect(
    auth.deleteAccount(admin.id, 'senha-certa-123'),
  ).rejects.toBeInstanceOf(ForbiddenException);

  expect(
    await prisma.userAccount.count({
      where: { id: { in: [customer.id, admin.id] } },
    }),
  ).toBe(2);
});
