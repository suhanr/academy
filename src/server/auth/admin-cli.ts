export const CREATE_ADMIN_USAGE = "Usage: ADMIN_PASSWORD='…' npm run create-admin -- \"<name>\" <email>";

export type CreateAdminInput =
  | { ok: true; name: string; email: string; password: string }
  | { ok: false; message: string };

/**
 * Pure parser for the create-admin CLI. The password comes from ADMIN_PASSWORD only, so it never
 * lands in shell history or the process list. Rejection messages never contain any argument value.
 * `argv` is the argument list without the node binary and script path.
 */
export function parseCreateAdminInput(argv: string[], env: Record<string, string | undefined>): CreateAdminInput {
  if (argv.length > 2) {
    return {
      ok: false,
      message: `Do not pass the password as an argument. Set the ADMIN_PASSWORD environment variable instead.\n${CREATE_ADMIN_USAGE}`,
    };
  }
  const [name, email] = argv;
  if (!name?.trim() || !email?.trim()) return { ok: false, message: CREATE_ADMIN_USAGE };
  const password = env.ADMIN_PASSWORD;
  if (!password) {
    return { ok: false, message: `The ADMIN_PASSWORD environment variable is required.\n${CREATE_ADMIN_USAGE}` };
  }
  return { ok: true, name, email, password };
}
