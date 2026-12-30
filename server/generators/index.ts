import type { GeneratorProvider } from '../types.ts';
import { GeminiTextGenerator } from './geminiGenerator.ts';
import { TemplateTextGenerator } from './templateGenerator.ts';
import type { TextGenerator } from './types.ts';

const templateInstance = new TemplateTextGenerator();
const geminiInstance = new GeminiTextGenerator();

export function isGeminiConfigured(): boolean {
  return geminiInstance.isAvailable();
}

export function getTextGenerator(requested?: GeneratorProvider): TextGenerator {
  if (requested === 'gemini') {
    if (!geminiInstance.isAvailable()) {
      throw new Error(
        'Gemini LLM provider is not configured. Set GEMINI_API_KEY in the server environment or use the offline template provider.'
      );
    }
    return geminiInstance;
  }
  return templateInstance;
}

export function getProviderStatus(): {
  defaultProvider: GeneratorProvider;
  providers: Array<{ id: GeneratorProvider; label: string; available: boolean; note: string }>;
} {
  const geminiReady = isGeminiConfigured();
  return {
    defaultProvider: 'template',
    providers: [
      {
        id: 'template',
        label: 'Offline Template',
        available: true,
        note: 'Deterministic generator that works completely offline.',
      },
      {
        id: 'gemini',
        label: 'Gemini LLM',
        available: geminiReady,
        note: geminiReady
          ? 'Connected via server GEMINI_API_KEY.'
          : 'Requires GEMINI_API_KEY in server environment.',
      },
    ],
  };
}
