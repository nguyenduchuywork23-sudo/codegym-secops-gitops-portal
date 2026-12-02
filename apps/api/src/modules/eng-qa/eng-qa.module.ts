import { Module } from '@nestjs/common';
import { EngController } from './eng.controller';
import { EngQaService } from './eng-qa.service';
import { QaController } from './qa.controller';

@Module({
  controllers: [EngController, QaController],
  providers: [EngQaService],
  exports: [EngQaService],
})
export class EngQaModule {}
