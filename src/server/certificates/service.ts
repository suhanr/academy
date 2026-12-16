import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { courseProgress } from "@/server/learning/progress";

// No 0/O/1/I/L: the code is read off a printed page and typed back in.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function newCertificateCode(): string {
  const chars = Array.from(randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `ACD-${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** Codes are shown upper-case; accept any case and stray spaces when checking one. */
export function normalizeCode(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, "");
}

export type CertificateView = {
  code: string;
  issuedAt: Date;
  holderName: string;
  courseTitle: string;
  instructorName: string;
};

const certSelect = {
  code: true,
  issuedAt: true,
  user: { select: { name: true } },
  course: { select: { title: true, instructorName: true } },
} as const;

function toView(row: {
  code: string;
  issuedAt: Date;
  user: { name: string };
  course: { title: string; instructorName: string };
}): CertificateView {
  return {
    code: row.code,
    issuedAt: row.issuedAt,
    holderName: row.user.name,
    courseTitle: row.course.title,
    instructorName: row.course.instructorName,
  };
}

/**
 * The student's certificate for a course, issued on first request once every lesson is done.
 * Returns null when the student is not enrolled or has not finished (callers check the enrollment first).
 */
export async function getOrIssueCertificate(userId: string, courseId: string): Promise<CertificateView | null> {
  const existing = await db.certificate.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: certSelect,
  });
  if (existing) return toView(existing);
  const progress = await courseProgress(userId, courseId);
  if (progress.total === 0 || progress.completed < progress.total) return null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await db.certificate.create({
        data: { userId, courseId, code: newCertificateCode() },
        select: certSelect,
      });
      return toView(created);
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      // Either a concurrent request issued it, or the random code collided: re-read, else retry.
      const again = await db.certificate.findUnique({
        where: { userId_courseId: { userId, courseId } },
        select: certSelect,
      });
      if (again) return toView(again);
    }
  }
  return null;
}

export async function findCertificateByCode(input: string): Promise<CertificateView | null> {
  const code = normalizeCode(input);
  if (code === "" || code.length > 40) return null;
  const row = await db.certificate.findUnique({ where: { code }, select: certSelect });
  return row ? toView(row) : null;
}
