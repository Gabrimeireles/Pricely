import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { type ConnectionOptions, Worker } from 'bullmq';

import { QUEUE_CONNECTION } from '../common/queue/queue.config';
import { type OptimizationJob } from '../common/queue/queue.tokens';
import { ProcessingJobsService } from '../processing/application/processing-jobs.service';
import { PrismaService } from '../persistence/prisma.service';
import { EntitlementsService } from '../users/entitlements.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OptimizationRunProcessor } from './optimization-run.processor';

@Injectable()
export class OptimizationWorkerService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(OptimizationWorkerService.name);
  private worker: Worker<OptimizationJob> | null = null;

  constructor(
    @Inject(QUEUE_CONNECTION)
    private readonly connection: ConnectionOptions,
    private readonly prisma: PrismaService,
    private readonly entitlementsService: EntitlementsService,
    private readonly processingJobsService: ProcessingJobsService,
    private readonly optimizationRunProcessor: OptimizationRunProcessor,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  onModuleInit() {
    if (
      process.env.JEST_WORKER_ID ||
      process.env.QUEUE_WORKERS_ENABLED === 'false'
    ) {
      this.logger.log(
        'Optimization worker bootstrap skipped for test or disabled environment',
      );
      return;
    }

    this.worker = new Worker<OptimizationJob>(
      'optimization',
      async (job) => {
        this.logger.log(
          `Starting optimization job ${job.id} for run ${job.data.optimizationRunId} attempt ${job.attemptsMade + 1}`,
        );
        if (!(await this.processingJobsService.markRunning(job.data.processingJobId))) {
          // Job apagado com a conta: a otimização também foi, não há o que processar.
          this.logger.warn(`Skipping optimization job ${job.id}: processing job no longer exists`);
          return;
        }
        await this.prisma.optimizationRun.update({
          where: {
            id: job.data.optimizationRunId,
          },
          data: {
            status: 'running',
          },
        });

        await this.optimizationRunProcessor.process(job.data.optimizationRunId);
      },
      {
        connection: this.connection,
        concurrency: 2,
      },
    );

    this.worker.on('completed', this.guarded('completed', async (job) => {
      this.logger.log(
        `Completed optimization job ${job.id} for run ${job.data.optimizationRunId}`,
      );
      await this.processingJobsService.markCompleted(job.data.processingJobId);
    }));

    this.worker.on('failed', this.guarded('failed', async (job, error) => {
      if (!job) {
        return;
      }

      const maxAttempts = job.opts.attempts ?? 1;
      const message = error?.message ?? 'Optimization job failed';

      if (job.attemptsMade < maxAttempts) {
        this.logger.warn(
          `Retrying optimization job ${job.id} for run ${job.data.optimizationRunId}: ${message}`,
        );
        await this.processingJobsService.markRetrying(
          job.data.processingJobId,
          message,
        );
        // updateMany: a otimização pode ter sido apagada com a conta durante o processamento.
        await this.prisma.optimizationRun.updateMany({
          where: {
            id: job.data.optimizationRunId,
          },
          data: {
            status: 'queued',
          },
        });
        return;
      }

      await this.processingJobsService.markFailed(
        job.data.processingJobId,
        message,
      );
      const optimizationRun = await this.prisma.optimizationRun.findUnique({
        where: {
          id: job.data.optimizationRunId,
        },
        select: {
          id: true,
          userId: true,
        },
      });
      await this.prisma.optimizationRun.updateMany({
        where: {
          id: job.data.optimizationRunId,
        },
        data: {
          status: 'failed',
          summary: message,
        },
      });
      if (optimizationRun) {
        await this.entitlementsService.refundOptimizationToken({
          userId: optimizationRun.userId,
          optimizationRunId: optimizationRun.id,
          reason: 'optimization_failed',
        });
        await this.notificationsService?.create({
          userId: optimizationRun.userId,
          type: 'optimization_failed',
          title: 'Nao foi possivel concluir a otimizacao',
          message:
            'O processamento falhou e o credito de otimizacao foi devolvido.',
          resourceType: 'optimization_run',
          resourceId: optimizationRun.id,
        });
      }
      this.logger.error(
        `Optimization worker failed for run ${job.data.optimizationRunId} after ${job.attemptsMade} attempts: ${message}`,
      );
    }));
  }

  // Erro dentro de um listener async do BullMQ vira rejeição sem tratamento e derruba o Node
  // (ex.: a conta excluída no meio do processamento). Registra e segue.
  private guarded<Args extends unknown[]>(
    event: string,
    handler: (...args: Args) => Promise<void>,
  ): (...args: Args) => Promise<void> {
    return (...args) =>
      handler(...args).catch((error: unknown) => {
        this.logger.error(
          `${event} handler failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }

  async onModuleDestroy() {
    if (this.worker) {
      await this.worker.close();
    }
  }
}
