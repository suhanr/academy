import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logUnexpected } from "@/server/log";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    // `@/lib/env` parses the environment at module load and throws when it is invalid.
    // Importing it here (not at the top of the file) turns that into a 503 from this
    // check, instead of the route failing to load.
    await import("@/lib/env");
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (e) {
    logUnexpected("health", e);
    return NextResponse.json({ status: "error" }, { status: 503 });
  }
}
