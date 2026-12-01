import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface TriageInput {
  symptomsOrNotes: string;
  serviceName: string;
  defaultDurationMinutes: number;
  locale?: 'en' | 'ar';
}

export interface TriageRecommendation {
  urgency: 'routine' | 'priority' | 'urgent';
  suggested_duration_minutes: number;
  suggested_buffer_minutes: number;
  red_flags: string[];
  rationale: string;
  rationale_ar: string;
  advisory_note: string;
}

export class AiServiceUnconfiguredError extends Error {
  constructor() {
    super('AI triage service is not configured. Set GEMINI_API_KEY in environment configuration.');
    this.name = 'AiServiceUnconfiguredError';
  }
}

export async function analyzeIntakeTriage(input: TriageInput): Promise<TriageRecommendation> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiServiceUnconfiguredError();
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    `Selected Service: ${input.serviceName} (standard duration: ${input.defaultDurationMinutes} minutes)`,
    `Patient Intake Symptoms / Notes: ${input.symptomsOrNotes}`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: [
        'You are an intake triage assistant for a Lebanese medical clinic reception desk.',
        'Analyze scheduling complexity strictly to recommend urgency level (routine, priority, or urgent) and suggested appointment duration in minutes plus optional buffer minutes.',
        'Never diagnose or prescribe treatment. Keep explanations concise and practical in both English (rationale) and Arabic (rationale_ar).',
      ].join(' '),
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          urgency: {
            type: Type.STRING,
            enum: ['routine', 'priority', 'urgent'],
          },
          suggested_duration_minutes: {
            type: Type.INTEGER,
          },
          suggested_buffer_minutes: {
            type: Type.INTEGER,
          },
          red_flags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          rationale: {
            type: Type.STRING,
          },
          rationale_ar: {
            type: Type.STRING,
          },
        },
        required: [
          'urgency',
          'suggested_duration_minutes',
          'suggested_buffer_minutes',
          'red_flags',
          'rationale',
          'rationale_ar',
        ],
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Empty response received from AI triage model');
  }

  const raw = JSON.parse(text) as {
    urgency?: string;
    suggested_duration_minutes?: number;
    suggested_buffer_minutes?: number;
    red_flags?: unknown[];
    rationale?: string;
    rationale_ar?: string;
  };

  const urgency: 'routine' | 'priority' | 'urgent' =
    raw.urgency === 'urgent' || raw.urgency === 'priority' ? raw.urgency : 'routine';

  const duration = Math.min(
    180,
    Math.max(10, Math.round(Number(raw.suggested_duration_minutes) || input.defaultDurationMinutes)),
  );
  const buffer = Math.min(30, Math.max(0, Math.round(Number(raw.suggested_buffer_minutes) || 0)));
  const redFlags = Array.isArray(raw.red_flags)
    ? raw.red_flags.filter((item): item is string => typeof item === 'string').slice(0, 5)
    : [];

  return {
    urgency,
    suggested_duration_minutes: duration,
    suggested_buffer_minutes: buffer,
    red_flags: redFlags,
    rationale: (raw.rationale || '').trim().slice(0, 400),
    rationale_ar: (raw.rationale_ar || raw.rationale || '').trim().slice(0, 400),
    advisory_note: 'AI recommendation only — reception staff confirmation required before updating schedule.',
  };
}
