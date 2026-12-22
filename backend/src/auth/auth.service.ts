import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { type JwtUserPayload } from './auth.types';
import { UsersService } from '../users/users.service';
import { type LoginDto } from './dto/login.dto';
import { type RegisterDto } from './dto/register.dto';
import { PrismaService } from '../persistence/prisma.service';
import { PasswordAttemptLimiter } from './password-attempt-limiter';

const ACCESS_TOKEN_EXPIRES_IN_SECONDS = 15 * 60;
const REFRESH_TOKEN_EXPIRES_IN_DAYS = 30;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly attempts: PasswordAttemptLimiter = new PasswordAttemptLimiter(),
  ) {}

  async register(input: RegisterDto) {
    const passwordHash = await hash(input.password, 10);
    const user = await this.usersService.createCustomerAccount({
      email: input.email,
      passwordHash,
      displayName: input.displayName,
    });

    this.logger.log(`Registered shared account ${user.id} (${user.email})`);

    return this.buildSession(user);
  }

  async login(input: LoginDto) {
    // E-mail desconhecido também conta: senão o limite revelaria quais e-mails têm conta.
    const attemptKey = `login:${input.email.trim().toLowerCase()}`;
    this.attempts.consume(attemptKey);
    const user = await this.usersService.findByEmail(input.email);

    if (!user) {
      this.logger.warn(`Rejected login for unknown email ${input.email}`);
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await compare(input.password, user.passwordHash);

    if (!passwordMatches) {
      this.logger.warn(`Rejected login for user ${user.id}: invalid password`);
      throw new UnauthorizedException('Invalid credentials');
    }

    this.attempts.reset(attemptKey);

    const updatedUser = await this.usersService.markSuccessfulLogin(user.id);
    this.logger.log(`Authenticated user ${updatedUser.id}`);
    return this.buildSession(updatedUser);
  }

  async refresh(refreshToken?: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh session is required');
    }

    const tokenHash = this.hashRefreshToken(refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: {
        refreshTokenHash: tokenHash,
      },
      include: {
        user: true,
      },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now() ||
      session.user.status !== 'active'
    ) {
      throw new UnauthorizedException('Refresh session is no longer valid');
    }

    await this.prisma.userSession.update({
      where: {
        id: session.id,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    this.logger.log(`Rotated refresh session ${session.id} for user ${session.userId}`);
    return this.buildSession(session.user);
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) {
      return { status: 'ok' };
    }

    await this.prisma.userSession.updateMany({
      where: {
        refreshTokenHash: this.hashRefreshToken(refreshToken),
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    return { status: 'ok' };
  }

  // Exige a senha atual: um token roubado não basta para apagar a conta. O banco apaga em
  // cascata tudo que pertence ao usuário (sessões inclusive); ofertas vindas de notas ficam.
  async deleteAccount(userId: string, password: string) {
    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new UnauthorizedException('The provided session is no longer valid');
    }

    const attemptKey = `delete:${user.id}`;
    this.attempts.consume(attemptKey);
    // 403, não 401: o cliente trata 401 como sessão expirada e desconectaria a pessoa.
    if (!(await compare(password, user.passwordHash))) {
      throw new ForbiddenException('Senha incorreta.');
    }

    if (user.role === 'admin') {
      throw new ForbiddenException(
        'Conta de administrador não pode ser excluída por aqui.',
      );
    }

    // ProcessingJob não aponta para o usuário: os jobs das notas e otimizações dele sairiam
    // órfãos. Apaga junto, na mesma transação. deleteMany: duas exclusões simultâneas não
    // viram 500 na segunda.
    await this.prisma.$transaction(async (tx) => {
      const owned = { where: { userId: user.id, jobId: { not: null } }, select: { jobId: true } };
      const [receipts, runs] = await Promise.all([
        tx.receiptRecord.findMany(owned),
        tx.optimizationRun.findMany(owned),
      ]);
      const jobIds = [...receipts, ...runs].map((row) => row.jobId as string);
      await tx.processingJob.deleteMany({ where: { id: { in: jobIds } } });
      await tx.userAccount.deleteMany({ where: { id: user.id } });
    }, { timeout: 30_000 }); // a cascata de uma conta com muitos dados passa dos 5 s padrão
    this.logger.log(`Deleted account ${user.id}`);
  }

  async getCurrentUser(userId: string) {
    return this.usersService.getProfileById(userId);
  }

  async updatePreferredRegion(userId: string, regionSlug: string) {
    this.logger.log(`Updating preferred region for user ${userId} to ${regionSlug}`);
    return this.usersService.updatePreferredRegionBySlug(userId, regionSlug);
  }

  private async buildSession(user: {
    id: string;
    email: string;
    displayName: string;
    role: 'customer' | 'admin';
    status: 'active' | 'suspended';
    preferredRegionId?: string | null;
    lastLoginAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const payload: JwtUserPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const refreshToken = this.createRefreshToken();
    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: this.hashRefreshToken(refreshToken),
        expiresAt: this.refreshTokenExpiresAt(),
      },
    });

    return {
      accessToken: await this.jwtService.signAsync(payload, {
        expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
      }),
      accessTokenExpiresInSeconds: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
      refreshToken,
      user: await this.usersService.getProfileById(user.id),
    };
  }

  private createRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashRefreshToken(refreshToken: string): string {
    return createHash('sha256').update(refreshToken).digest('hex');
  }

  private refreshTokenExpiresAt(): Date {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRES_IN_DAYS);
    return expiresAt;
  }
}
