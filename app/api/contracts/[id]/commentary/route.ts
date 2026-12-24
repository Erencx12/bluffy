import { NextResponse } from "next/server";
import { z } from "zod";
import { generateResultBanter } from "@/lib/ai";
import { prisma } from "@/lib/db";
import { routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser, ApiError } from "@/lib/security";

type RouteContext = { params: Promise<{ id: string }> };
type Commentary = { winner: string; loser: string };
const suppliedCommentarySchema = z.object({ winner: z.string().trim().min(1).max(280), loser: z.string().trim().min(1).max(280) });
const pendingGeneration = new Map<string, Promise<Commentary>>();

async function saveOnce(id: string, commentary: Commentary): Promise<Commentary> {
  await prisma.contract.updateMany({
    where: { id, winnerCommentary: null, loserCommentary: null },
    data: { winnerCommentary: commentary.winner, loserCommentary: commentary.loser },
  });
  const saved = await prisma.contract.findUnique({ where: { id }, select: { winnerCommentary: true, loserCommentary: true } });
  if (!saved?.winnerCommentary || !saved.loserCommentary) throw new ApiError(500, "COMMENTARY_SAVE_FAILED", "The result notes could not be saved.");
  return { winner: saved.winnerCommentary, loser: saved.loserCommentary };
}

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await authenticatedUser(request);
    const { id } = await context.params;
    const input = await request.json().catch(() => ({})) as unknown;
    const supplied = suppliedCommentarySchema.safeParse(input && typeof input === "object" && "commentary" in input ? input.commentary : undefined);
    const contract = await prisma.contract.findUnique({
      where: { id },
      select: { title: true, condition: true, stakes: true, status: true, winnerCommentary: true, loserCommentary: true, winner: { select: { name: true } }, loser: { select: { name: true } } },
    });
    if (!contract) throw new ApiError(404, "CONTRACT_NOT_FOUND", "That agreement could not be found.");
    if ((contract.status !== "fulfilled" && contract.status !== "not_fulfilled") || !contract.winner || !contract.loser) {
      throw new ApiError(409, "RESULT_NOT_FINAL", "The agreement does not have a confirmed result yet.");
    }
    if (contract.winnerCommentary && contract.loserCommentary) {
      return NextResponse.json({ commentary: { winner: contract.winnerCommentary, loser: contract.loserCommentary } });
    }
    if (supplied.success) {
      return NextResponse.json({ commentary: await saveOnce(id, supplied.data) });
    }
    const alreadyGenerating = pendingGeneration.get(id);
    if (alreadyGenerating) return NextResponse.json({ commentary: await alreadyGenerating });
    const generation = (async () => {
      const settledAgreements = await prisma.contract.count({ where: { status: { in: ["fulfilled", "not_fulfilled"] } } });
      const generated = await generateResultBanter({
        title: contract.title,
        condition: contract.condition,
        stakes: contract.stakes,
        winner: contract.winner!.name,
        loser: contract.loser!.name,
        settledAgreements,
      });
      return saveOnce(id, generated);
    })();
    pendingGeneration.set(id, generation);
    try {
      return NextResponse.json({ commentary: await generation });
    } finally {
      pendingGeneration.delete(id);
    }
  } catch (error) {
    return routeError(error);
  }
}
