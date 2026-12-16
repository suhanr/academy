import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logUnexpected } from "@/server/log";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    // `@/lib/env` and `@/lib/db` throw at module load when DATABASE_URL or another
    // variable is missing or invalid. Importing them here (not at the top of the file)
    // turns that into a 503 from this check, instead of the route failing to load (500).
    await import("@/lib/env");
    const { db } = await import("@/lib/db");
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (e) {
    if (e instanceof ZodError) {
      // Names only: never the zod messages, which can echo values.
      const names = [...new Set(e.issues.map((i) => i.path.join(".") || "(root)"))];
      console.error(`health: invalid environment: ${names.join(", ")}`);
    } else {
      logUnexpected("health", e);
    }
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
