import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { findCertificateByCode, getOrIssueCertificate, newCertificateCode, normalizeCode } from "@/server/certificates/service";
import { completeLesson } from "@/server/learning/progress";
import { makeCourse, makeUser, resetDb } from "../helpers/db";

beforeEach(resetDb);

async function setup(lessons = 2) {
  const user = await makeUser({ name: "Rahim Uddin" });
  const course = await makeCourse({ status: "PUBLISHED", lessons });
  await db.enrollment.create({ data: { userId: user.id, courseId: course.id, source: "ADMIN" } });
  const rows = await db.lesson.findMany({ where: { module: { courseId: course.id } }, select: { id: true } });
  return { user, course, lessonIds: rows.map((r) => r.id) };
}

describe("codes", () => {
  it("are readable, unambiguous and normalised on lookup", () => {
    const code = newCertificateCode();
    expect(code).toMatch(/^ACD-[2-9A-HJKMNP-Z]{5}-[2-9A-HJKMNP-Z]{5}$/);
    expect(normalizeCode("  acd-abcde-fghjk ")).toBe("ACD-ABCDE-FGHJK");
  });
});

describe("getOrIssueCertificate", () => {
  it("is not issued until every lesson is complete", async () => {
    const { user, course, lessonIds } = await setup();
    expect(await getOrIssueCertificate(user.id, course.id)).toBeNull();
    await completeLesson(user.id, lessonIds[0]!);
    expect(await getOrIssueCertificate(user.id, course.id)).toBeNull();
    expect(await db.certificate.count()).toBe(0);
  });

  it("is issued once, then returned unchanged", async () => {
    const { user, course, lessonIds } = await setup();
    for (const id of lessonIds) await completeLesson(user.id, id);
    const first = await getOrIssueCertificate(user.id, course.id);
    expect(first).toMatchObject({ holderName: "Rahim Uddin", courseTitle: course.title });
    const again = await getOrIssueCertificate(user.id, course.id);
    expect(again?.code).toBe(first?.code);
    expect(await db.certificate.count()).toBe(1);
  });

  it("survives two simultaneous first requests", async () => {
    const { user, course, lessonIds } = await setup();
    for (const id of lessonIds) await completeLesson(user.id, id);
    const [a, b] = await Promise.all([getOrIssueCertificate(user.id, course.id), getOrIssueCertificate(user.id, course.id)]);
    expect(a?.code).toBe(b?.code);
    expect(await db.certificate.count()).toBe(1);
  });

  it("a course without lessons never yields a certificate", async () => {
    const { user, course } = await setup(0);
    expect(await getOrIssueCertificate(user.id, course.id)).toBeNull();
  });
});

describe("findCertificateByCode", () => {
  it("finds by code in any case and reveals only holder, course and date", async () => {
    const { user, course, lessonIds } = await setup();
    for (const id of lessonIds) await completeLesson(user.id, id);
    const cert = await getOrIssueCertificate(user.id, course.id);
    const found = await findCertificateByCode(` ${cert!.code.toLowerCase()} `);
    expect(found?.holderName).toBe("Rahim Uddin");
    expect(Object.keys(found!).sort()).toEqual(["code", "courseTitle", "holderName", "instructorName", "issuedAt"]);
  });

  it("returns null for unknown, empty and oversized codes", async () => {
    expect(await findCertificateByCode("ACD-NOPE0-NOPE0")).toBeNull();
    expect(await findCertificateByCode("   ")).toBeNull();
    expect(await findCertificateByCode("A".repeat(500))).toBeNull();
  });
});
