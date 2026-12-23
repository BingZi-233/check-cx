import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import {
  authAccount,
  authSession,
  authUser,
  authVerification,
  bindAdminAuth,
  findAdminByEmail,
  getDb,
} from "@check-cx/db";
import type { Actor } from "@check-cx/domain";

function authAllowedHosts(): string[] {
  const hosts = new Set(["localhost:*", "127.0.0.1:*", "192.168.*.*", "10.*.*.*"]);
  const configured = process.env.BETTER_AUTH_URL;
  if (configured) {
    try {
      hosts.add(new URL(configured).host);
    } catch {
      // 配错的 BETTER_AUTH_URL 仍走 fallback，启动时由后续请求暴露。
    }
  }
  return [...hosts];
}

function createAuth() {
  return betterAuth({
    baseURL: {
      allowedHosts: authAllowedHosts(),
      protocol: process.env.BETTER_AUTH_URL?.startsWith("https://") ? "https" : "http",
      fallback: process.env.BETTER_AUTH_URL,
    },
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: authUser,
        session: authSession,
        account: authAccount,
        verification: authVerification,
      },
    }),
    socialProviders: {
      github: {
        clientId: process.env.GITHUB_CLIENT_ID ?? "",
        clientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const invite = await findAdminByEmail(user.email);
            if (!invite?.isActive || invite.role !== "admin") {
              throw new APIError("FORBIDDEN", { message: "这个邮箱不在邀请名单里" });
            }
            return { data: user };
          },
          after: async (user) => {
            await bindAdminAuth(user.email, user.id);
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

let cached: ReturnType<typeof createAuth> | null = null;

export function getAuth() {
  cached ??= createAuth();
  return cached;
}

export async function resolveActor(headers: Headers): Promise<Actor | null> {
  const session = await getAuth().api.getSession({ headers });
  const email = session?.user.email;
  if (!email) return null;
  const invite = await findAdminByEmail(email);
  if (!invite?.isActive || invite.role !== "admin") return null;
  return {
    id: invite.id,
    email: invite.email,
    role: "admin",
    groupName: invite.groupName,
  };
}
