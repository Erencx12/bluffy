import { NextResponse } from "next/server";
import { generateEditorialWelcomeBanter, type WelcomeBanterTarget, type WelcomeLanguageMode } from "@/lib/ai";
import { routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser } from "@/lib/security";

const CACHE_MS = 3 * 60 * 1000;
const CACHE_REVISION = 7;
const targets: WelcomeBanterTarget[] = ["Wrick", "Dia", "both"];
type GeneratedBanter = { tagline: string; target: WelcomeBanterTarget; languageMode: WelcomeLanguageMode; generationCount: number; recentTaglines: string[] };
let cachedTagline: (GeneratedBanter & { expiresAt: number; revision: number }) | null = null;
let pendingGeneration: Promise<GeneratedBanter> | null = null;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await authenticatedUser(request);
    const input = await request.json().catch(() => ({})) as {
      previousTarget?: unknown;
      generationCount?: unknown;
      recentTaglines?: unknown;
    };
    if (cachedTagline && cachedTagline.revision === CACHE_REVISION && cachedTagline.expiresAt > Date.now()) {
      return NextResponse.json({ ...cachedTagline });
    }

    const suppliedHistory = Array.isArray(input.recentTaglines)
      ? input.recentTaglines.filter((line): line is string => typeof line === "string" && line.length <= 180).slice(0, 8)
      : [];
    const recentTaglines = (cachedTagline?.recentTaglines.length ? cachedTagline.recentTaglines : suppliedHistory).slice(0, 8);
    const previousTarget = cachedTagline?.target ?? (targets.includes(input.previousTarget as WelcomeBanterTarget) ? input.previousTarget as WelcomeBanterTarget : undefined);
    const targetIndex = previousTarget ? (targets.indexOf(previousTarget) + 1) % targets.length : 0;
    const target = targets[targetIndex];
    const suppliedCount = typeof input.generationCount === "number" && Number.isInteger(input.generationCount) && input.generationCount >= 0 ? input.generationCount : 0;
    const generationCount = Math.max(cachedTagline?.generationCount ?? 0, suppliedCount) + 1;
    const languageMode: WelcomeLanguageMode = generationCount % 5 === 0 ? "english" : "hinglish";

    pendingGeneration ??= generateEditorialWelcomeBanter(target, languageMode, recentTaglines).then((generated) => ({
      ...generated,
      target,
      languageMode,
      generationCount,
    }));
    try {
      const generated = await pendingGeneration;
      cachedTagline = { ...generated, expiresAt: Date.now() + CACHE_MS, revision: CACHE_REVISION };
      return NextResponse.json({ ...cachedTagline });
    } finally {
      pendingGeneration = null;
    }
  } catch (error) {
    return routeError(error);
  }
}
