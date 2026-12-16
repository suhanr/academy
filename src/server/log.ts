/**
 * Logs only the error's name and the first line of its message: never stacks, SQL, tokens,
 * form values or Prisma `args` dumps (which can contain password hashes) from later lines.
 */
export function logUnexpected(action: string, e: unknown): void {
  if (e instanceof Error) {
    const firstLine = e.message.trim().split("\n")[0]?.slice(0, 200) ?? "";
    console.error(`${action}: unexpected error: ${e.name}: ${firstLine}`);
  } else {
    console.error(`${action}: unexpected error: non-Error value thrown`);
  }
}
