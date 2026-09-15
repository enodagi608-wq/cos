import { describe, it, expect } from 'vitest';
import {
  sendNotificationSchema,
  reminderSettingsSchema,
  scheduleRemindersSchema,
  createConversationSchema,
  sendMessageSchema,
  jobRetrySchema,
} from '../communication';

describe('sendNotificationSchema', () => {
  it('accepts valid payload', () => {
    const result = sendNotificationSchema.safeParse({
      patient_id: '00000000-0000-0000-0000-000000000001',
      channel: 'whatsapp',
      template_id: '00000000-0000-0000-0000-000000000002',
      variables: { patient_name: 'Ali' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid channel', () => {
    const result = sendNotificationSchema.safeParse({
      patient_id: '00000000-0000-0000-0000-000000000001',
      channel: 'fax',
      template_id: '00000000-0000-0000-0000-000000000002',
    });
    expect(result.success).toBe(false);
  });

  it('rejects non-uuid patient', () => {
    const result = sendNotificationSchema.safeParse({
      patient_id: 'not-a-uuid',
      channel: 'email',
      template_id: '00000000-0000-0000-0000-000000000002',
    });
    expect(result.success).toBe(false);
  });
});

describe('reminderSettingsSchema', () => {
  it('accepts valid settings', () => {
    const result = reminderSettingsSchema.safeParse({
      reminder_enabled: true,
      reminder_lead_times: [1440, 120],
      reminder_channels: ['email', 'whatsapp'],
      send_confirmation: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty lead times', () => {
    const result = reminderSettingsSchema.safeParse({ reminder_lead_times: [] });
    expect(result.success).toBe(false);
  });

  it('rejects lead time out of range', () => {
    const result = reminderSettingsSchema.safeParse({ reminder_lead_times: [2] });
    expect(result.success).toBe(false);
  });

  it('rejects more than 3 channels', () => {
    const result = reminderSettingsSchema.safeParse({
      reminder_channels: ['email', 'sms', 'whatsapp', 'email'],
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid channel name', () => {
    const result = reminderSettingsSchema.safeParse({ reminder_channels: ['pigeon'] });
    expect(result.success).toBe(false);
  });

  it('rejects more than 5 lead times', () => {
    const result = reminderSettingsSchema.safeParse({ reminder_lead_times: [60, 120, 240, 480, 960, 1920] });
    expect(result.success).toBe(false);
  });
});

describe('scheduleRemindersSchema', () => {
  it('requires appointment uuid', () => {
    expect(scheduleRemindersSchema.safeParse({}).success).toBe(false);
    expect(scheduleRemindersSchema.safeParse({ appointment_id: '00000000-0000-0000-0000-000000000001' }).success).toBe(true);
  });
});

describe('createConversationSchema', () => {
  it('requires patient uuid', () => {
    expect(createConversationSchema.safeParse({}).success).toBe(false);
    expect(createConversationSchema.safeParse({ patient_id: '00000000-0000-0000-0000-000000000001' }).success).toBe(true);
  });
});

describe('sendMessageSchema', () => {
  it('accepts valid message', () => {
    const result = sendMessageSchema.safeParse({
      conversation_id: '00000000-0000-0000-0000-000000000001',
      content: 'Hello',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty content', () => {
    const result = sendMessageSchema.safeParse({
      conversation_id: '00000000-0000-0000-0000-000000000001',
      content: '',
    });
    expect(result.success).toBe(false);
  });

  it('rejects content over 4000 chars', () => {
    const result = sendMessageSchema.safeParse({
      conversation_id: '00000000-0000-0000-0000-000000000001',
      content: 'a'.repeat(4001),
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid message type', () => {
    const result = sendMessageSchema.safeParse({
      conversation_id: '00000000-0000-0000-0000-000000000001',
      content: 'x',
      message_type: 'hologram',
    });
    expect(result.success).toBe(false);
  });
});

describe('jobRetrySchema', () => {
  it('requires job uuid', () => {
    expect(jobRetrySchema.safeParse({}).success).toBe(false);
    expect(jobRetrySchema.safeParse({ job_id: '00000000-0000-0000-0000-000000000001' }).success).toBe(true);
  });
});
