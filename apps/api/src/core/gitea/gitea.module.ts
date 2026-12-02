import { Module } from '@nestjs/common';
import { GiteaBridgeService } from './gitea-bridge.service';
import { GiteaController } from './gitea.controller';

@Module({
  controllers: [GiteaController],
  providers: [GiteaBridgeService],
  exports: [GiteaBridgeService],
})
export class GiteaModule {}
