import { Global, Module } from '@nestjs/common';
import { ApprovalController } from './approval.controller';
import { ApprovalEngineService } from './approval.service';

@Global()
@Module({
  controllers: [ApprovalController],
  providers: [ApprovalEngineService],
  exports: [ApprovalEngineService],
})
export class ApprovalModule {}
