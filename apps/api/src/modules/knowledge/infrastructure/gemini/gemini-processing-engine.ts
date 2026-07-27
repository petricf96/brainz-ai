import { Inject, Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import { sanitizeSensitiveError } from "../../../../infrastructure/sensitive-error/sanitize-sensitive-error";
import type { ProcessSourceInput } from "../../application/processing-execution/process-source.input";
import type { ProcessSourceResult } from "../../application/processing-execution/process-source.result";
import { validateExtractedKnowledgeProposal } from "../../application/processing-execution/process-source.result";
import {
  INVALID_PROCESSING_RESULT,
  InvalidProcessingResultError,
  ProcessingEngineMappedError,
} from "../../application/processing-execution/processing-execution.errors";
import type { ProcessingEngine } from "../../application/processing-execution/processing-engine";
import {
  GEMINI_INTERACTIONS_CLIENT,
  type GeminiCreateInteractionRequest,
  type GeminiInteractionsClient,
} from "./gemini-client.factory";
import { GEMINI_CONFIG, type GeminiConfig } from "./gemini.config";
import { mapGeminiError } from "./gemini-error-mapper";
import {
  buildGeminiExtractionUserInput,
  GEMINI_EXTRACTION_SYSTEM_INSTRUCTION,
} from "./gemini-extraction.prompt";
import { buildGeminiExtractionJsonSchema } from "./gemini-extraction.schema";
import { GeminiResponseBlockedError } from "./gemini.errors";

const proposalSchema = z
  .object({
    type: z.enum(["FACT", "DECISION", "PROCEDURE"]),
    title: z.string(),
    content: z.string(),
    confidence: z.union([z.number().finite(), z.null()]),
  })
  .strict();

function buildExtractionResultSchema(maxProposals: number) {
  return z
    .object({
      proposals: z.array(proposalSchema).max(maxProposals),
    })
    .strict();
}

@Injectable()
export class GeminiProcessingEngine implements ProcessingEngine {
  readonly provider = "gemini" as const;
  private readonly logger = new Logger(GeminiProcessingEngine.name);

  constructor(
    @Inject(GEMINI_CONFIG) private readonly config: GeminiConfig,
    @Inject(GEMINI_INTERACTIONS_CLIENT)
    private readonly client: GeminiInteractionsClient,
  ) {}

  async process(input: ProcessSourceInput): Promise<ProcessSourceResult> {
    const request = this.buildRequest(input);

    this.logger.log(
      `Gemini provider invoke runId=${input.processingRunId} sourceId=${input.sourceId} model=${this.config.model}`,
    );

    try {
      const response = await this.client.create(request);
      const proposals = this.parseAndValidateResponse(response);

      this.logger.log(
        `Gemini provider success runId=${input.processingRunId} model=${this.config.model} proposals=${proposals.length}`,
      );

      return {
        provider: this.provider,
        model: this.config.model,
        proposals,
      };
    } catch (error) {
      const errorCode =
        error instanceof ProcessingEngineMappedError
          ? error.code
          : error instanceof InvalidProcessingResultError
            ? INVALID_PROCESSING_RESULT
            : "GEMINI_PROVIDER_ERROR";

      this.logger.warn(
        `Gemini provider failure runId=${input.processingRunId} provider=${this.provider} errorCode=${errorCode}: ${sanitizeSensitiveError(error)}`,
      );

      if (
        error instanceof InvalidProcessingResultError ||
        error instanceof ProcessingEngineMappedError
      ) {
        throw error;
      }

      mapGeminiError(error);
    }
  }

  buildRequest(input: ProcessSourceInput): GeminiCreateInteractionRequest {
    return {
      model: this.config.model,
      store: false,
      system_instruction: GEMINI_EXTRACTION_SYSTEM_INSTRUCTION,
      input: buildGeminiExtractionUserInput(input.content),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: buildGeminiExtractionJsonSchema(this.config.maxProposals),
      },
      generation_config: {
        max_output_tokens: this.config.maxOutputTokens,
      },
    };
  }

  parseAndValidateResponse(response: {
    status: string;
    output_text?: string | null;
  }): ProcessSourceResult["proposals"] {
    if (
      response.status === "failed" ||
      response.status === "cancelled" ||
      response.status === "incomplete" ||
      response.status === "budget_exceeded"
    ) {
      throw new GeminiResponseBlockedError(
        `Gemini interaction ended with status ${response.status}`,
      );
    }

    if (response.output_text === undefined || response.output_text === null) {
      throw new InvalidProcessingResultError("Gemini response output is missing");
    }

    if (response.output_text.trim().length === 0) {
      throw new InvalidProcessingResultError("Gemini response output is empty");
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(response.output_text);
    } catch {
      throw new InvalidProcessingResultError(
        "Gemini response output is not valid JSON",
      );
    }

    const validated = buildExtractionResultSchema(
      this.config.maxProposals,
    ).safeParse(parsed);

    if (!validated.success) {
      throw new InvalidProcessingResultError(
        `Gemini response failed schema validation: ${validated.error.issues[0]?.message ?? "invalid"}`,
      );
    }

    try {
      return validated.data.proposals.map((proposal, index) =>
        validateExtractedKnowledgeProposal(proposal, index),
      );
    } catch (error) {
      throw new InvalidProcessingResultError(
        error instanceof Error ? error.message : "Invalid processing result",
      );
    }
  }
}
