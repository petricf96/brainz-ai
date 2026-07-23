import { GoogleGenAI } from "@google/genai";
import type { GeminiConfig } from "./gemini.config";

export const GEMINI_INTERACTIONS_CLIENT = Symbol("GEMINI_INTERACTIONS_CLIENT");

export type GeminiCreateInteractionRequest = {
  model: string;
  store: false;
  system_instruction: string;
  input: string;
  response_format: {
    type: "text";
    mime_type: "application/json";
    schema: Record<string, unknown>;
  };
  generation_config: {
    max_output_tokens: number;
  };
};

export type GeminiInteractionResponse = {
  status: string;
  output_text?: string | null;
};

export interface GeminiInteractionsClient {
  create(
    request: GeminiCreateInteractionRequest,
  ): Promise<GeminiInteractionResponse>;
}

export function createGeminiClient(config: GeminiConfig): GoogleGenAI {
  if (!config.apiKey) {
    throw new Error("Cannot create Gemini client without GEMINI_API_KEY");
  }

  return new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      timeout: config.requestTimeoutMs,
      retryOptions: {
        attempts: 1,
      },
    },
  });
}

export class SdkGeminiInteractionsClient implements GeminiInteractionsClient {
  constructor(private readonly ai: GoogleGenAI) {}

  async create(
    request: GeminiCreateInteractionRequest,
  ): Promise<GeminiInteractionResponse> {
    const interaction = await this.ai.interactions.create(
      {
        model: request.model,
        store: false,
        system_instruction: request.system_instruction,
        input: request.input,
        response_format: request.response_format,
        generation_config: {
          max_output_tokens: request.generation_config.max_output_tokens,
        },
      },
      {
        maxRetries: 0,
        timeout: undefined,
      },
    );

    return {
      status: interaction.status,
      output_text: interaction.output_text,
    };
  }
}

export function createSdkGeminiInteractionsClient(
  config: GeminiConfig,
): GeminiInteractionsClient | null {
  if (!config.apiKey) {
    return null;
  }

  return new SdkGeminiInteractionsClient(createGeminiClient(config));
}
