import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { authAccount, authSession, authUser, authVerification, bindAdminAuth, findAdminByEmail, getDb } from "@check-cx/db";
import type { Actor } from "@check-cx/domain";
import { authAllowedHosts, authSecret } from "./config.ts";
function createAuth() {
  const secret = authSecret(process.env.BETTER_AUTH_SECRET, process.env.NODE_ENV);
  return betterAuth({
    baseURL: { allowedHosts: authAllowedHosts(process.env.BETTER_AUTH_URL, process.env.NODE_ENV), protocol: process.env.BETTER_AUTH_URL?.startsWith("https://") ? "https" : "http", fallback: process.env.BETTER_AUTH_URL },
    secret,
    database: drizzleAdapter(getDb(), { provider: "pg", schema: { user: authUser, session: authSession, account: authAccount, verification: authVerification } }),
    socialProviders: { github: { clientId: process.env.GITHUB_CLIENT_ID ?? "", clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "" } },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            const invite = await findAdminByEmail(user.email);
            if (invite?.isActive && invite.role === "admin") await bindAdminAuth(user.email, user.id);
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}
let cached: ReturnType<typeof createAuth> | null = null;
export function getAuth() { cached ??= createAuth(); return cached; }
export async function resolveActor(headers: Headers): Promise<Actor | null> {
  const email = (await getAuth().api.getSession({ headers }))?.user.email;
  if (!email) return null;
  const invite = await findAdminByEmail(email);
  if (!invite?.isActive || invite.role !== "admin") return null;
  return { id: invite.id, email: invite.email, role: "admin", groupName: invite.groupName };
}
export async function resolveApplicant(headers: Headers): Promise<{ id: string; email: string; name: string; image: string | null } | null> {
  const user = (await getAuth().api.getSession({ headers }))?.user;
  if (!user?.id || !user.email) return null;
  return { id: user.id, email: user.email, name: user.name, image: user.image ?? null };
}
