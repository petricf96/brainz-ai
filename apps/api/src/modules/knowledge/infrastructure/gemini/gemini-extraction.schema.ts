export function buildGeminiExtractionJsonSchema(maxProposals: number): {
  type: "object";
  additionalProperties: false;
  properties: {
    proposals: {
      type: "array";
      maxItems: number;
      items: {
        type: "object";
        additionalProperties: false;
        properties: {
          type: {
            type: "string";
            enum: ["FACT", "DECISION", "PROCEDURE"];
          };
          title: {
            type: "string";
            minLength: number;
            maxLength: number;
          };
          content: {
            type: "string";
            minLength: number;
            maxLength: number;
          };
          confidence: {
            type: Array<"number" | "null">;
            minimum: number;
            maximum: number;
          };
        };
        required: ["type", "title", "content", "confidence"];
      };
    };
  };
  required: ["proposals"];
} {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      proposals: {
        type: "array",
        maxItems: maxProposals,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            type: {
              type: "string",
              enum: ["FACT", "DECISION", "PROCEDURE"],
            },
            title: {
              type: "string",
              minLength: 1,
              maxLength: 240,
            },
            content: {
              type: "string",
              minLength: 1,
              maxLength: 10_000,
            },
            confidence: {
              type: ["number", "null"],
              minimum: 0,
              maximum: 1,
            },
          },
          required: ["type", "title", "content", "confidence"],
        },
      },
    },
    required: ["proposals"],
  };
}
