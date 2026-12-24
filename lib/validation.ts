import { z } from "zod";

export const roleSchema = z.enum(["A", "B"]);
export const outcomeSchema = z.enum(["fulfilled", "not_fulfilled"]);
const isoDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Use a valid calendar date.").nullable();
const bodySchema = z.string().trim().min(1).max(1200).refine(
  (value) => value.split(/\s+/).filter(Boolean).length <= 120,
  "Keep the agreement body to 120 words or fewer.",
);

export const setupSchema = z.object({
  role: roleSchema,
  passcode: z.string().min(8).max(72),
});

export const passcodeEnrollmentSchema = z.object({
  role: roleSchema,
  setupCode: z.string().trim().min(20).max(40),
  passcode: z.string().min(8).max(72),
  confirmPasscode: z.string().min(8).max(72),
}).refine((value) => value.passcode === value.confirmPasscode, {
  message: "The new passcodes do not match.",
  path: ["confirmPasscode"],
});

export const contractInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: bodySchema,
  condition: z.string().trim().min(1).max(1200),
  stakes: z.string().trim().min(1).max(500),
  deadline: isoDate,
});

export const contractEditSchema = contractInputSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  "Include at least one editable field.",
);

export const draftSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(2000),
  })).min(1).max(12),
  message: z.string().trim().min(1).max(2000),
});

export const signatureSchema = z.object({ signatureText: z.string().trim().min(1).max(120) });
export const proposalSchema = z.object({ status: outcomeSchema });
export const disputeSchema = z.object({
  note: z.string().trim().min(1).max(1000),
  position: outcomeSchema,
});
export const resolutionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("propose"), outcome: outcomeSchema }),
  z.object({ action: z.literal("agree") }),
]);

export type ContractInput = z.infer<typeof contractInputSchema>;
