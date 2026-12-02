import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CalendarSyncStatus } from '@prisma/client';
import { randomUUID } from 'crypto';

export interface CalendarInterviewSyncInput {
  title: string;
  description?: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  timezone: string;
  location?: string | null;
  meetingUrl?: string | null;
  candidateName: string;
  candidateEmail: string;
  interviewerName: string;
  interviewerEmail: string;
}

export interface CalendarInterviewSyncResult {
  calendarSyncStatus: CalendarSyncStatus;
  googleEventId: string;
  meetingUrl: string;
  calendarSyncMeta: Record<string, any>;
}

@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);

  constructor(private readonly configService: ConfigService) {}

  async syncInterviewEvent(
    input: CalendarInterviewSyncInput,
  ): Promise<CalendarInterviewSyncResult> {
    const accessToken = this.configService
      .get<string>('GOOGLE_CALENDAR_ACCESS_TOKEN', '')
      ?.trim();
    const calendarId =
      this.configService.get<string>('GOOGLE_CALENDAR_ID', 'primary')?.trim() || 'primary';

    const attendeeEmails = Array.from(
      new Set([input.candidateEmail, input.interviewerEmail].filter(Boolean)),
    );

    if (!accessToken) {
      const mockUuid = randomUUID();
      const googleEventId = `gcal-mock-${mockUuid}`;
      const meetingUrl = input.meetingUrl || 'https://meet.google.com/sec-ops-mock';

      return {
        calendarSyncStatus: CalendarSyncStatus.MOCK_SYNCED,
        googleEventId,
        meetingUrl,
        calendarSyncMeta: {
          provider: 'google_calendar',
          mode: 'mock_fallback',
          reason: 'GOOGLE_CALENDAR_ACCESS_TOKEN not configured; using deterministic mock sync',
          calendarId,
          syncedAt: new Date().toISOString(),
          summary: input.title,
          scheduledStart: input.scheduledStart.toISOString(),
          scheduledEnd: input.scheduledEnd.toISOString(),
          timezone: input.timezone,
          attendees: attendeeEmails,
        },
      };
    }

    const endpoint = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId,
    )}/events?conferenceDataVersion=1`;

    const requestId = randomUUID();
    const gcalPayload = {
      summary: input.title,
      description:
        input.description ??
        `SEC-OPS Interview with ${input.candidateName} (${input.candidateEmail}) conducted by ${input.interviewerName}.`,
      location: input.location ?? 'Google Meet',
      start: {
        dateTime: input.scheduledStart.toISOString(),
        timeZone: input.timezone || 'UTC',
      },
      end: {
        dateTime: input.scheduledEnd.toISOString(),
        timeZone: input.timezone || 'UTC',
      },
      attendees: attendeeEmails.map((email) => ({ email })),
      conferenceData: {
        createRequest: {
          requestId,
          conferenceSolutionKey: { type: 'hangoutsMeet' },
        },
      },
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(gcalPayload),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        this.logger.warn(
          `Google Calendar sync failed with HTTP ${response.status}: ${errorText}`,
        );
        return {
          calendarSyncStatus: CalendarSyncStatus.FAILED,
          googleEventId: `gcal-failed-${requestId}`,
          meetingUrl: input.meetingUrl || 'https://meet.google.com/sec-ops-mock',
          calendarSyncMeta: {
            provider: 'google_calendar',
            mode: 'live',
            calendarId,
            statusCode: response.status,
            error: errorText || `HTTP ${response.status}`,
            attemptedAt: new Date().toISOString(),
            attendees: attendeeEmails,
          },
        };
      }

      const data = (await response.json()) as Record<string, any>;
      const resolvedMeetUrl =
        data?.hangoutLink ||
        data?.conferenceData?.entryPoints?.find((ep: any) => ep?.entryPointType === 'video')?.uri ||
        input.meetingUrl ||
        'https://meet.google.com/sec-ops-live';

      return {
        calendarSyncStatus: CalendarSyncStatus.SYNCED,
        googleEventId: data?.id || `gcal-live-${requestId}`,
        meetingUrl: resolvedMeetUrl,
        calendarSyncMeta: {
          provider: 'google_calendar',
          mode: 'live',
          calendarId,
          htmlLink: data?.htmlLink ?? null,
          syncedAt: new Date().toISOString(),
          attendees: attendeeEmails,
        },
      };
    } catch (error) {
      const errMsg = (error as Error)?.message || 'Network error calling Google Calendar API';
      this.logger.warn(`Google Calendar sync exception: ${errMsg}`);
      return {
        calendarSyncStatus: CalendarSyncStatus.FAILED,
        googleEventId: `gcal-failed-${requestId}`,
        meetingUrl: input.meetingUrl || 'https://meet.google.com/sec-ops-mock',
        calendarSyncMeta: {
          provider: 'google_calendar',
          mode: 'live',
          calendarId,
          error: errMsg,
          attemptedAt: new Date().toISOString(),
          attendees: attendeeEmails,
        },
      };
    }
  }
}
