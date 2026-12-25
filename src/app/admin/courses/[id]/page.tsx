import { notFound } from "next/navigation";
import { Builder } from "@/components/admin/builder/Builder";
import { CATEGORIES, LEVELS } from "@/lib/catalog-meta";
import { getLang, getT, type MessageKey } from "@/lib/i18n";
import { builderEn } from "@/lib/i18n/areas/builder.en";
import { adminErrors } from "@/server/admin/form-messages";
import { mediaLabels } from "@/server/admin/media-labels";
import { requireAdminPage } from "@/server/admin/page-guard";
import { getBuilderCourse } from "@/server/builder/course";

const WORDS = [...Object.keys(builderEn), ...CATEGORIES.map((c) => `category.${c}`), ...LEVELS.map((l) => `level.${l}`)] as MessageKey[];

export default async function CourseBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const course = await getBuilderCourse(id);
  if (!course) notFound();
  const lang = await getLang();
  const t = getT(lang);
  return <Builder key={course.id} course={course} labels={{ ...adminErrors(t), ...Object.fromEntries(WORDS.map((k) => [k, t(k)])) }} media={mediaLabels(t)} lang={lang} />;
}
