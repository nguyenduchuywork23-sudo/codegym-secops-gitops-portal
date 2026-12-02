import { Module } from '@nestjs/common';
import { AtsController } from './ats.controller';
import { AtsService } from './ats.service';
import { GoogleCalendarService } from './google-calendar.service';

@Module({
  controllers: [AtsController],
  providers: [AtsService, GoogleCalendarService],
  exports: [AtsService, GoogleCalendarService],
})
export class AtsModule {}
