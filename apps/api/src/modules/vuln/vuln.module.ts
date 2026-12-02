import { Module } from '@nestjs/common';
import { VulnController } from './vuln.controller';
import { VulnService } from './vuln.service';

@Module({
  controllers: [VulnController],
  providers: [VulnService],
  exports: [VulnService],
})
export class VulnModule {}
