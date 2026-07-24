import { Logger, OnModuleDestroy } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';
import {
  IBaseFormulaRecomputeJob,
  IBasePropertyConvertJob,
} from '../../../integrations/queue/constants/queue.interface';
import { BaseRecomputeService } from './base-recompute.service';
import { BaseConversionService } from '../conversion/base-conversion.service';

/**
 * Single WorkerHost for the Bases queue. Delegates each job to the owning
 * service by name — {@link BaseRecomputeService.run} for the bounded formula
 * recompute (Work Unit C), {@link BaseConversionService.run} for the property
 * type-conversion cell rewrite (Work Unit H). Kept thin on purpose — all logic
 * lives in the services so they stay unit-testable without a worker. There is
 * exactly one WorkerHost bound to BASE_QUEUE; new job kinds add a `case` here.
 */
@Processor(QueueName.BASE_QUEUE)
export class BaseRecomputeProcessor
  extends WorkerHost
  implements OnModuleDestroy
{
  private readonly logger = new Logger(BaseRecomputeProcessor.name);

  constructor(
    private readonly recomputeService: BaseRecomputeService,
    private readonly conversionService: BaseConversionService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case QueueJob.BASE_FORMULA_RECOMPUTE: {
        await this.recomputeService.run(job.data as IBaseFormulaRecomputeJob);
        break;
      }
      case QueueJob.BASE_PROPERTY_CONVERT: {
        await this.conversionService.run(job.data as IBasePropertyConvertJob);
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
