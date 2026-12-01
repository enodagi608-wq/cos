import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  generateContent: vi.fn(),
  lastConstructorArgs: null as unknown,
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = {
      generateContent: mocks.generateContent,
    };
    constructor(args: unknown) {
      mocks.lastConstructorArgs = args;
    }
  },
  ThinkingLevel: {
    LOW: 'LOW',
    MEDIUM: 'MEDIUM',
    HIGH: 'HIGH',
    MINIMAL: 'MINIMAL',
    XHIGH: 'XHIGH',
  },
  Type: {
    OBJECT: 'OBJECT',
    STRING: 'STRING',
    INTEGER: 'INTEGER',
    ARRAY: 'ARRAY',
  },
}));

import { analyzeIntakeTriage, AiServiceUnconfiguredError } from '../triage';

describe('analyzeIntakeTriage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = 'test-gemini-api-key';
  });

  it('throws AiServiceUnconfiguredError when GEMINI_API_KEY is missing', async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(
      analyzeIntakeTriage({
        symptomsOrNotes: 'Severe migraine with aura',
        serviceName: 'Neurology Consult',
        defaultDurationMinutes: 30,
      }),
    ).rejects.toThrow(AiServiceUnconfiguredError);
  });

  it('calls gemini-4-hydrogen with User-Agent telemetry header and clamps duration/buffer cleanly', async () => {
    mocks.generateContent.mockResolvedValue({
      text: JSON.stringify({
        urgency: 'urgent',
        suggested_duration_minutes: 250,
        suggested_buffer_minutes: 60,
        red_flags: ['Acute migraine with visual disturbance', 'Photophobia'],
        rationale: 'Urgent neurological intake required.',
        rationale_ar: 'يتطلب تقييماً عصبياً عاجلاً.',
      }),
    });

    const result = await analyzeIntakeTriage({
      symptomsOrNotes: 'Sudden severe migraine with aura and vomiting',
      serviceName: 'Neurology Consult',
      defaultDurationMinutes: 30,
      locale: 'en',
    });

    expect(mocks.lastConstructorArgs).toEqual({
      apiKey: 'test-gemini-api-key',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    expect(mocks.generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gemini-4-hydrogen',
        config: expect.objectContaining({
          thinkingConfig: { thinkingLevel: 'LOW' },
          responseMimeType: 'application/json',
        }),
      }),
    );
    expect(result.urgency).toBe('urgent');
    expect(result.suggested_duration_minutes).toBe(180);
    expect(result.suggested_buffer_minutes).toBe(30);
    expect(result.red_flags).toHaveLength(2);
  });
});
