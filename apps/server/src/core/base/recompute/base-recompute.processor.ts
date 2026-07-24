import { Logger, OnModuleDestroy } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';
import { IBaseFormulaRecomputeJob } from '../../../integrations/queue/constants/queue.interface';
import { BaseRecomputeService } from './base-recompute.service';

/**
 * Worker for the Bases formula-recompute queue (Work Unit C). Delegates each
 * job to {@link BaseRecomputeService.run}, which does the bounded, keyset-batched
 * recompute and emits the started/completed events. Kept thin on purpose — all
 * logic lives in the service so it stays unit-testable without a worker.
 */
@Processor(QueueName.BASE_QUEUE)
export class BaseRecomputeProcessor
  extends WorkerHost
  implements OnModuleDestroy
{
  private readonly logger = new Logger(BaseRecomputeProcessor.name);

  constructor(private readonly recomputeService: BaseRecomputeService) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case QueueJob.BASE_FORMULA_RECOMPUTE: {
        await this.recomputeService.run(job.data as IBaseFormulaRecomputeJob);
        break;
      }
    }
  }

  @OnWorkerEvent('failed')
  onError(job: Job) {
    this.logger.error(
      `Error processing ${job.name} job. Reason: ${job.failedReason}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }
}
