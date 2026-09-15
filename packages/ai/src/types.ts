export interface AIRequest {
  prompt: string;
  context?: Record<string, unknown>;
}

export interface AIResponse {
  recommendation: string;
  confidence: number;
  explanation?: string;
}

export interface AIPrompt {
  id: string;
  name: string;
  systemPrompt: string;
  userPromptTemplate: string;
}
