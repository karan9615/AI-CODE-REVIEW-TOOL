export const mrContentSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
  },
  required: ["title", "description"],
  additionalProperties: false,
};

// The root is an object because OpenAI's strict mode and Mistral's json_object
// mode do not return a top-level array.
export const inlineReviewSchema = {
  type: "object",
  properties: {
    comments: {
      type: "array",
      items: {
        type: "object",
        properties: {
          filePath: { type: "string" },
          lineId: { type: "string" },
          code: { type: "string" },
          category: { type: "string" },
          severity: { type: "string" },
          comment: { type: "string" },
          fix: {
            type: ["object", "null"],
            properties: {
              original: { type: "string" },
              replacement: { type: "string" },
            },
            required: ["original", "replacement"],
            additionalProperties: false,
          },
        },
        required: ["filePath", "lineId", "code", "category", "severity", "comment", "fix"],
        additionalProperties: false,
      },
    },
  },
  required: ["comments"],
  additionalProperties: false,
};
