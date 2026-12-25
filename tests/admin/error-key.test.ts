import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { adminErrorKey } from "@/server/admin/error-key";
import { CourseError } from "@/server/courses/errors";
import { OrderError } from "@/server/payments/errors";

describe("adminErrorKey", () => {
  it("maps every CourseError and OrderError code to a specific admin key", () => {
    expect(adminErrorKey(new CourseError("NO_LESSONS"))).toBe("admin.error.noLessons");
    expect(adminErrorKey(new CourseError("HAS_ENROLLMENTS"))).toBe("admin.error.hasEnrollments");
    expect(adminErrorKey(new CourseError("NOT_READY"))).toBe("builder.error.notReady");
    expect(adminErrorKey(new CourseError("CONFLICT"))).toBe("builder.error.conflict");
    expect(adminErrorKey(new CourseError("NOT_FOUND"))).toBe("admin.error.notFound");
    expect(adminErrorKey(new CourseError("INVALID_INPUT"))).toBe("admin.error.invalidInput");
    expect(adminErrorKey(new OrderError("ALREADY_PAID"))).toBe("admin.error.alreadyPaid");
    expect(adminErrorKey(new OrderError("ORDER_CANCELLED"))).toBe("admin.error.orderCancelled");
    expect(adminErrorKey(new OrderError("NOT_FOUND"))).toBe("admin.error.notFound");
  });

  it("treats a Prisma transaction timeout (P2028) as a retryable busy error", () => {
    const e = new Prisma.PrismaClientKnownRequestError("Transaction already closed", {
      code: "P2028",
      clientVersion: "test",
    });
    expect(adminErrorKey(e)).toBe("error.busy");
  });

  it("maps anything else to the generic key", () => {
    expect(adminErrorKey(new Error("boom"))).toBe("error.generic");
    expect(adminErrorKey("weird")).toBe("error.generic");
  });
});
