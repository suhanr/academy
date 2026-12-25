import { db } from "@/lib/db";

/** Questions the trainer has not answered yet (the sidebar badge). */
export async function countOpenQuestions(): Promise<number> {
  return db.lessonQuestion.count({ where: { answeredAt: null } });
}
