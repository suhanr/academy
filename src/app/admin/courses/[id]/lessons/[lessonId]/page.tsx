import { redirect } from "next/navigation";
import { requireAdminPage } from "@/server/admin/page-guard";

/** Lessons open inside the course builder; reports and old bookmarks still link here. */
export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  await requireAdminPage();
  const { id, lessonId } = await params;
  redirect(`/admin/courses/${encodeURIComponent(id)}?lesson=${encodeURIComponent(lessonId)}`);
}
