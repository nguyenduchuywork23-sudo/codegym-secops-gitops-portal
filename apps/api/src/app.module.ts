import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { CoreModule } from './core/core.module';
import { AtsModule } from './modules/ats/ats.module';
import { DmsModule } from './modules/dms/dms.module';
import { EngQaModule } from './modules/eng-qa/eng-qa.module';
import { ExecModule } from './modules/exec/exec.module';
import { PeopleModule } from './modules/people/people.module';
import { SecInfraModule } from './modules/sec-infra/sec-infra.module';
import { VulnModule } from './modules/vuln/vuln.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    CoreModule,
    DmsModule,
    VulnModule,
    AtsModule,
    ExecModule,
    EngQaModule,
    SecInfraModule,
    PeopleModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
