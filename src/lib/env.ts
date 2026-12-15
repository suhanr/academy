import { z } from "zod";

const schema = z
  .object({
    DATABASE_URL: z.string().min(1),
    APP_URL: z.string().url(),
    MAIL_TRANSPORT: z.enum(["console", "smtp"]).default("console"),
    SMTP_URL: z.string().min(1).optional(),
    MAIL_FROM: z.string().min(1),
    NODE_ENV: z.string().default("development"),
  })
  .refine((v) => v.MAIL_TRANSPORT !== "smtp" || Boolean(v.SMTP_URL), {
    path: ["SMTP_URL"],
    message: "SMTP_URL is required when MAIL_TRANSPORT=smtp",
  });

export type Env = z.infer<typeof schema>;

// Throws on startup (module load) if the environment is invalid.
export const env: Env = schema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  APP_URL: process.env.APP_URL,
  MAIL_TRANSPORT: process.env.MAIL_TRANSPORT || undefined,
  SMTP_URL: process.env.SMTP_URL || undefined,
  MAIL_FROM: process.env.MAIL_FROM,
  NODE_ENV: process.env.NODE_ENV,
});
