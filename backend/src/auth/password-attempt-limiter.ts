import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

type Window = { attempts: number; resetAt: number };

export const PASSWORD_ATTEMPT_LIMIT = 10;
export const PASSWORD_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
export const PASSWORD_ATTEMPT_MAX_KEYS = 10_000;

// Conta tentativas de senha por conta (e-mail no login, usuário na exclusão), não por IP: atrás do
// Cloudflare Tunnel o IP do socket é o mesmo para todos, e um limite por IP travaria todo mundo.
// shortcut: em memória, vale por instância e zera ao reiniciar; mover para o Redis se o backend
// passar a rodar em mais de uma instância.
@Injectable()
export class PasswordAttemptLimiter {
  private readonly windows = new Map<string, Window>();

  // Campo, não parâmetro do construtor: a injeção do Nest tentaria resolver o tipo Function.
  now: () => number = Date.now;

  // Confere e conta no mesmo passo síncrono, antes do bcrypt: tentativas simultâneas não passam
  // todas pela checagem antes de a primeira falha ser contada. O acerto chama reset().
  consume(key: string): void {
    const window = this.current(key);
    if (window && window.attempts >= PASSWORD_ATTEMPT_LIMIT) {
      const retryAfterSeconds = Math.ceil((window.resetAt - this.now()) / 1000);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Muitas tentativas com senha errada. Tente de novo em ${Math.ceil(retryAfterSeconds / 60)} min.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (window) {
      window.attempts += 1;
      return;
    }
    this.makeRoom();
    this.windows.set(key, {
      attempts: 1,
      resetAt: this.now() + PASSWORD_ATTEMPT_WINDOW_MS,
    });
  }

  reset(key: string): void {
    this.windows.delete(key);
  }

  private current(key: string): Window | undefined {
    const window = this.windows.get(key);
    if (window && window.resetAt <= this.now()) {
      this.windows.delete(key);
      return undefined;
    }
    return window;
  }

  // Teto de memória contra uma enxurrada de e-mails aleatórios. O Map guarda a ordem de
  // inserção, e com janela fixa a primeira chave é também a que vence primeiro.
  private makeRoom(): void {
    const now = this.now();
    for (const [key, window] of this.windows) {
      if (this.windows.size < PASSWORD_ATTEMPT_MAX_KEYS && window.resetAt > now)
        return;
      this.windows.delete(key);
    }
  }
}
