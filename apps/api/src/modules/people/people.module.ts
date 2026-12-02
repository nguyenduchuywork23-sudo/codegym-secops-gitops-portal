import { Module } from '@nestjs/common';
import { AtsModule } from '../ats/ats.module';
import { DmsModule } from '../dms/dms.module';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';

@Module({
  imports: [AtsModule, DmsModule],
  controllers: [PeopleController],
  providers: [PeopleService],
  exports: [PeopleService],
})
export class PeopleModule {}
