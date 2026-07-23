/**
 * Gated real Gemini integration check.
 * Skip unless RUN_GEMINI_INTEGRATION_TEST=true and GEMINI_API_KEY is set.
 */
import { GeminiProcessingEngine } from "../src/modules/knowledge/infrastructure/gemini/gemini-processing-engine";
import {
  createSdkGeminiInteractionsClient,
} from "../src/modules/knowledge/infrastructure/gemini/gemini-client.factory";
import { resolveGeminiConfig } from "../src/modules/knowledge/infrastructure/gemini/gemini.config";

const enabled = process.env.RUN_GEMINI_INTEGRATION_TEST === "true";

(enabled ? describe : describe.skip)("Gemini real integration (gated)", () => {
  it("performs one small extraction request", async () => {
    const config = resolveGeminiConfig(process.env, {
      requireApiKey: true,
      executionTimeoutMs: 120_000,
    });
    const client = createSdkGeminiInteractionsClient(config);
    expect(client).not.toBeNull();

    const engine = new GeminiProcessingEngine(config, client!);
    const result = await engine.process({
      processingRunId: "11111111-1111-4111-8111-111111111111",
      sourceId: "22222222-2222-4222-8222-222222222222",
      brainId: "33333333-3333-4333-8333-333333333333",
      sourceType: "PLAIN_TEXT",
      content:
        "The service stores data in PostgreSQL. The team decided to keep processing synchronous for now. To restart workers, drain the queue first.",
    });

    expect(result.provider).toBe("gemini");
    expect(result.model).toBe(config.model);
    expect(Array.isArray(result.proposals)).toBe(true);
    expect(result.proposals.length).toBeLessThanOrEqual(config.maxProposals);
    for (const proposal of result.proposals) {
      expect(["FACT", "DECISION", "PROCEDURE"]).toContain(proposal.type);
      expect(proposal.title.length).toBeGreaterThan(0);
      expect(proposal.content.length).toBeGreaterThan(0);
    }
  }, 120_000);
});
