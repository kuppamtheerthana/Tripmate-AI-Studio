import { GoogleGenAI } from '@google/genai';
import { ChatGroq } from '@langchain/groq';

let cachedGemini: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!cachedGemini) {
    cachedGemini = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGemini;
}

export interface JsonCallOptions {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium';
}

export interface JsonCallResult<T> {
  data: T;
  engine: string;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export async function generateStructuredJson<T>(
  options: JsonCallOptions,
): Promise<JsonCallResult<T>> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const preferredModel = process.env.GROQ_MODEL?.trim();
    const candidateModels = preferredModel
      ? [preferredModel]
      : ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

    for (const modelName of candidateModels) {
      try {
        const groq = new ChatGroq({
          apiKey: groqKey,
          model: modelName,
          temperature: 0.3,
        });

        const response = await groq.invoke(
          [
            {
              role: 'system',
              content: `${options.systemInstruction}\n\nRespond strictly with valid JSON matching this schema:\n${JSON.stringify(options.schema)}`,
            },
            {
              role: 'user',
              content: options.prompt,
            },
          ],
          {
            response_format: { type: 'json_object' },
          },
        );

        const text =
          typeof response.content === 'string'
            ? response.content
            : response.content
                .map((part) =>
                  typeof part === 'string' ? part : 'text' in part ? String(part.text) : '',
                )
                .join('');

        const parsed = JSON.parse(stripJsonFences(text)) as T;
        return { data: parsed, engine: `Groq (${modelName})` };
      } catch (err) {
        const status =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : undefined;
        const message = err instanceof Error ? err.message : String(err);
        const isModelNotFound =
          status === 404 || /model_not_found|does not exist|decommissioned/i.test(message);

        if (isModelNotFound && modelName !== candidateModels[candidateModels.length - 1]) {
          continue;
        }
        console.warn(`Groq (${modelName}) unavailable, switching to Gemini fallback.`);
        break;
      }
    }
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error(
      'AI model credentials are not configured on the server. Please check GEMINI_API_KEY in Settings > Secrets.',
    );
  }

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: options.systemInstruction,
    input: options.prompt,
    store: false,
    generation_config: {
      thinking_level: options.thinkingLevel ?? 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: options.schema,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI planner returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(stripJsonFences(rawText)) as T;
  return { data: parsed, engine: 'Gemini' };
}
