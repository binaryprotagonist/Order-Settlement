import { jsonOk, withAuth } from "@/lib/api";

export const GET = withAuth(async ({ session }) =>
  jsonOk({ user: { id: session.userId, email: session.email } }),
);
