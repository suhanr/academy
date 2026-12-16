import { z } from "zod";

const schema = z
  .object({
    DATABASE_URL: z.string().min(1),
    APP_URL: z.string().url(),
    MAIL_TRANSPORT: z.enum(["console", "smtp", "disabled"]).default("console"),
    SMTP_URL: z.string().min(1).optional(),
    MAIL_FROM: z.string().min(1),
    NODE_ENV: z.string().default("development"),
    // Where lesson videos live (originals while uploading, encrypted HLS afterwards).
    VIDEO_DIR: z.string().min(1).optional(),
    FFMPEG_PATH: z.string().min(1).default("ffmpeg"),
    FFPROBE_PATH: z.string().min(1).default("ffprobe"),
    // Only the exact string "1" enables the opt-in.
    ALLOW_CONSOLE_MAIL: z
      .string()
      .optional()
      .transform((v) => v === "1"),
  })
  .refine((v) => v.MAIL_TRANSPORT !== "smtp" || Boolean(v.SMTP_URL), {
    path: ["SMTP_URL"],
    message: "SMTP_URL is required when MAIL_TRANSPORT=smtp",
  })
  .refine(
    (v) =>
      v.NODE_ENV !== "production" ||
      v.MAIL_TRANSPORT === "smtp" ||
      v.MAIL_TRANSPORT === "disabled" ||
      v.ALLOW_CONSOLE_MAIL,
    {
      path: ["MAIL_TRANSPORT"],
      message:
        "MAIL_TRANSPORT must be smtp or disabled in production (set ALLOW_CONSOLE_MAIL=1 only for local builds/e2e)",
    },
  );

export type Env = z.infer<typeof schema>;

// Throws on startup (module load) if the environment is invalid.
export const env: Env = schema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  APP_URL: process.env.APP_URL,
  MAIL_TRANSPORT: process.env.MAIL_TRANSPORT || undefined,
  SMTP_URL: process.env.SMTP_URL || undefined,
  MAIL_FROM: process.env.MAIL_FROM,
  NODE_ENV: process.env.NODE_ENV,
  VIDEO_DIR: process.env.VIDEO_DIR || undefined,
  FFMPEG_PATH: process.env.FFMPEG_PATH || undefined,
  FFPROBE_PATH: process.env.FFPROBE_PATH || undefined,
  ALLOW_CONSOLE_MAIL: process.env.ALLOW_CONSOLE_MAIL || undefined,
});
