import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { organization, twoFactor } from "better-auth/plugins";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { sendTransactionalEmail } from "@/lib/email";
import { ensurePersonalOrganizationForUser } from "@/modules/organizations/service";

function getAppUrl(): string {
  return (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  );
}

export function createAuthInstance() {
  return betterAuth({
    appName: "Mentalisty",
    baseURL: getAppUrl(),
    secret:
      process.env.BETTER_AUTH_SECRET ||
      "mentalisty-dev-only-secret-change-in-production-32chars",
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        twoFactor: schema.twoFactor,
        organization: schema.organization,
        member: schema.member,
        invitation: schema.invitation,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      async sendResetPassword({ user: targetUser, url }) {
        await sendTransactionalEmail({
          to: targetUser.email,
          subject: "Mentalisty — Redefinição de senha",
          actionUrl: url,
          text: `Olá ${targetUser.name}, clique no link abaixo para redefinir sua senha no Mentalisty:\n\n${url}`,
          html: `<p>Olá <strong>${targetUser.name}</strong>,</p><p>Recebemos uma solicitação para redefinir sua senha no <strong>Mentalisty</strong>.</p><p><a href="${url}">Redefinir minha senha</a></p><p>Se você não solicitou esta alteração, ignore este e-mail.</p>`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      async sendVerificationEmail({ user: targetUser, url }) {
        await sendTransactionalEmail({
          to: targetUser.email,
          subject: "Mentalisty — Confirme seu e-mail",
          actionUrl: url,
          text: `Olá ${targetUser.name}, confirme seu e-mail no Mentalisty acessando:\n\n${url}`,
          html: `<p>Olá <strong>${targetUser.name}</strong>,</p><p>Confirme seu endereço de e-mail para proteger sua conta no <strong>Mentalisty</strong>.</p><p><a href="${url}">Confirmar e-mail</a></p>`,
        });
      },
    },
    databaseHooks: {
      user: {
        create: {
          after: async (createdUser) => {
            await ensurePersonalOrganizationForUser({
              userId: createdUser.id,
              userName: createdUser.name,
              userEmail: createdUser.email,
            });
          },
        },
      },
      session: {
        create: {
          before: async (sessionData) => {
            if (sessionData.activeOrganizationId) {
              return { data: sessionData };
            }
            const { organizationId } = await ensurePersonalOrganizationForUser({
              userId: sessionData.userId,
              userName: "",
            });
            return {
              data: {
                ...sessionData,
                activeOrganizationId: organizationId,
              },
            };
          },
        },
      },
    },
    plugins: [
      organization({
        allowUserToCreateOrganization: true,
      }),
      twoFactor({
        issuer: "Mentalisty",
        totpOptions: {
          digits: 6,
          period: 30,
        },
        backupCodeOptions: {
          amount: 8,
          length: 8,
        },
      }),
      nextCookies(),
    ],
  });
}

declare global {
  var __mentalistyAuth: ReturnType<typeof createAuthInstance> | undefined;
}

export function getAuth() {
  if (!globalThis.__mentalistyAuth) {
    globalThis.__mentalistyAuth = createAuthInstance();
  }
  return globalThis.__mentalistyAuth;
}
