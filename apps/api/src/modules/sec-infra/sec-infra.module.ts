import { Module } from '@nestjs/common';
import { InfraController } from './infra.controller';
import { SecInfraService } from './sec-infra.service';
import { SecController } from './sec.controller';

@Module({
  controllers: [SecController, InfraController],
  providers: [SecInfraService],
  exports: [SecInfraService],
})
export class SecInfraModule {}
