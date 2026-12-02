import { z } from "zod";

const reply = z.union([z.string().email(), z.literal("")]).nullable().optional();

export const campaignWriteSchema = z.object({
  name: z.string().trim().min(1).max(200),
  subject: z.string().trim().min(1).max(300),
  bodyHtml: z.string().min(1).max(50000),
  preheader: z.string().max(200).nullable().optional(),
  destinationUrl: z.string().max(2000).nullable().optional(),
  legalBasis: z.enum(["CONSENT", "LEGITIMATE_INTEREST"]).optional(),
  listSource: z.string().max(300).nullable().optional(),
  audienceMode: z.enum(["LISTA", "CSV"]).optional(),
  batchSize: z.number().int().min(1).max(80).optional(),
  dailyCap: z.number().int().min(1).max(5000).optional(),
  sendWindowStart: z.number().int().min(0).max(23).optional(),
  sendWindowEnd: z.number().int().min(1).max(24).optional(),
  autoContinue: z.boolean().optional(),
  abSubject: z.string().max(300).nullable().optional(),
  abSampleSize: z.number().int().min(0).max(10000).optional(),
  fromName: z.string().max(80).nullable().optional(),
  replyTo: reply,
});

export const draftTestSchema = z.object({
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(1).max(300),
  bodyHtml: z.string().min(1).max(50000),
  preheader: z.string().max(200).nullable().optional(),
  destinationUrl: z.string().max(2000).nullable().optional(),
  fromName: z.string().max(80).nullable().optional(),
  replyTo: reply,
});

export const templateWriteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(300),
  bodyHtml: z.string().min(1).max(50000),
  preheader: z.string().max(200).nullable().optional(),
  destinationUrl: z.string().max(2000).nullable().optional(),
});
