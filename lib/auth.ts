import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";

const sameSiteValue = process.env.APP_COOKIE_SAMESITE;
const sameSite =
  sameSiteValue === "strict" || sameSiteValue === "lax" || sameSiteValue === "none"
    ? sameSiteValue
    : "lax";
const secureCookie =
  process.env.APP_COOKIE_SECURE === "true" ||
  (process.env.APP_COOKIE_SECURE !== "false" && process.env.NODE_ENV === "production");
const allowedOrigins = [
  ...(process.env.APP_ALLOWED_ORIGINS ?? "").split(","),
  process.env.BETTER_AUTH_URL ?? "",
  "https://bluffy-livid.vercel.app",
]
  .map((value) => value.trim())
  .filter(Boolean);

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || undefined,
  trustedOrigins: allowedOrigins,
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
    maxPasswordLength: 72,
    password: {
      hash: (password) => bcrypt.hash(password, 12),
      verify: ({ hash, password }) => bcrypt.compare(password, hash),
    },
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    defaultCookieAttributes: {
      sameSite,
      secure: secureCookie,
      httpOnly: true,
      path: "/",
    },
  },
});
