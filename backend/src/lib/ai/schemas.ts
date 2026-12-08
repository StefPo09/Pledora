import { z } from "zod";

export const agreementAnalysisSchema = z.object({
  parties: z.array(z.string()).min(1),
  obligations: z.array(z.string()).default([]),
  deliverables: z.array(z.string()).default([]),
  deadlines: z.array(z.string()).default([]),
});

export function parseAiJson(text: string) {
  return agreementAnalysisSchema.parse(JSON.parse(text));
}
