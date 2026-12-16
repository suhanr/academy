import { isCategory } from "@/lib/catalog-meta";
import type { IconName } from "./Icon";

/** Icon drawn on a course cover and next to a topic name. */
export function categoryIcon(category: string): IconName {
  return isCategory(category) ? category : "book";
}
