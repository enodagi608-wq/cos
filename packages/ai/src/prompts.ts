import type { AIPrompt } from './types';

export const PROMPTS: Record<string, AIPrompt> = {
  findSlots: {
    id: 'find-slots',
    name: 'Find Available Slots',
    systemPrompt: 'You are a scheduling assistant. Given doctor availability and constraints, suggest optimal appointment slots. You can only recommend — never modify appointments directly.',
    userPromptTemplate: 'Find available slots for doctor on {date} between {start_time} and {end_time} for a {duration} minute appointment.',
  },
  predictDelays: {
    id: 'predict-delays',
    name: 'Predict Schedule Delays',
    systemPrompt: 'You are a clinic operations analyst. Analyze the current day schedule and predict potential delays based on historical patterns.',
    userPromptTemplate: 'Analyze today schedule for clinic {clinic_id} and predict which appointments are likely to be delayed.',
  },
  optimizeSchedule: {
    id: 'optimize-schedule',
    name: 'Optimize Daily Schedule',
    systemPrompt: 'You are a scheduling optimization expert. Suggest schedule improvements to minimize patient wait times and maximize doctor utilization.',
    userPromptTemplate: 'Optimize the schedule for doctor {doctor_id} on {date} to reduce gaps and minimize patient wait times.',
  },
};
