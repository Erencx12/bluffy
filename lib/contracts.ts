import { Prisma, type Contract, type ContractStatus, type OutcomeStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ApiError, type AppUser } from "@/lib/security";
import type { ContractInput } from "@/lib/validation";

const contractView = {
  createdBy: { select: { id: true, name: true, role: true } },
  outcomeProposedBy: { select: { id: true, name: true, role: true } },
  disputedBy: { select: { id: true, name: true, role: true } },
  resolutionProposedBy: { select: { id: true, name: true, role: true } },
  resolutionApprovedBy: { select: { id: true, name: true, role: true } },
  winner: { select: { id: true, name: true, role: true } },
  loser: { select: { id: true, name: true, role: true } },
  signatures: { include: { user: { select: { id: true, name: true, role: true } } }, orderBy: { signedAt: "asc" as const } },
  events: { include: { actor: { select: { name: true, role: true } } }, orderBy: { createdAt: "asc" as const } },
};

function outcomeStatus(value: "fulfilled" | "not_fulfilled"): OutcomeStatus {
  return value;
}

function words(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function assertBodyLength(value: string): void {
  if (words(value) > 120) throw new ApiError(400, "BODY_TOO_LONG", "Keep the agreement body to 120 words or fewer.");
}

function toDeadline(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const parsed = new Date(`${value}T23:59:59.999Z`);
  if (Number.isNaN(parsed.getTime())) throw new ApiError(400, "INVALID_DEADLINE", "Enter a valid deadline.");
  return parsed;
}

async function appendEvent(
  tx: Prisma.TransactionClient,
  contractId: string,
  actorId: string,
  type: string,
  payload: Prisma.InputJsonObject,
): Promise<void> {
  await tx.event.create({ data: { contractId, actorId, type, payloadJson: payload } });
}

function requireBothSignatures(count: number): void {
  if (count !== 2) throw new ApiError(409, "SIGNATURES_REQUIRED", "Both participants must sign before this step.");
}

function winnerAndLoser(proposerId: string, proposedStatus: OutcomeStatus, signatures: Array<{ userId: string }>) {
  const otherId = signatures.find((signature) => signature.userId !== proposerId)?.userId;
  if (!otherId) throw new ApiError(409, "OTHER_PARTICIPANT_REQUIRED", "The other participant must sign before the result can be recorded.");
  return proposedStatus === "fulfilled"
    ? { winnerId: proposerId, loserId: otherId }
    : { winnerId: otherId, loserId: proposerId };
}

async function getContractOrThrow(tx: Prisma.TransactionClient, id: string) {
  const contract = await tx.contract.findUnique({ where: { id }, include: contractView });
  if (!contract) throw new ApiError(404, "NOT_FOUND", "That contract could not be found.");
  return contract;
}

export async function listContracts() {
  return prisma.contract.findMany({
    orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
    include: contractView,
  });
}

export async function getContract(id: string) {
  return prisma.contract.findUnique({ where: { id }, include: { ...contractView, events: { include: { actor: { select: { name: true, role: true } } }, orderBy: { createdAt: "asc" } } } });
}

export async function deleteContract(id: string) {
  try {
    await prisma.contract.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new ApiError(404, "NOT_FOUND", "That contract could not be found.");
    }
    throw error;
  }
}

export async function createContract(input: ContractInput, actor: AppUser) {
  assertBodyLength(input.body);
  const deadline = toDeadline(input.deadline) ?? null;
  return prisma.$transaction(async (tx) => {
    const contract = await tx.contract.create({ data: {
      title: input.title,
      body: input.body,
      condition: input.condition,
      stakes: input.stakes,
      deadline,
      createdById: actor.id,
      status: "pending",
    } });
    await appendEvent(tx, contract.id, actor.id, "CONTRACT_CREATED", {
      title: input.title,
      deadline: deadline?.toISOString() ?? null,
    });
    return tx.contract.findUniqueOrThrow({ where: { id: contract.id }, include: contractView });
  });
}

export async function editContract(id: string, input: Partial<ContractInput>, actor: AppUser) {
  if (actor.role !== "A") {
    throw new ApiError(403, "EDIT_FORBIDDEN", "Only Wrick can edit pending contracts.");
  }
  if (input.body !== undefined) assertBodyLength(input.body);
  return prisma.$transaction(async (tx) => {
    const contract = await getContractOrThrow(tx, id);
    if (contract.status !== "pending") throw new ApiError(409, "INVALID_TRANSITION", "Only pending contracts can be edited.");
    const data: Prisma.ContractUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.body !== undefined) data.body = input.body;
    if (input.condition !== undefined) data.condition = input.condition;
    if (input.stakes !== undefined) data.stakes = input.stakes;
    if (input.deadline !== undefined) data.deadline = toDeadline(input.deadline) ?? null;
    await tx.contract.update({ where: { id }, data });
    await appendEvent(tx, id, actor.id, "CONTRACT_EDITED", input as Prisma.InputJsonObject);
    return getContractOrThrow(tx, id);
  });
}

export async function signContract(id: string, actor: AppUser) {
  return prisma.$transaction(async (tx) => {
    const contract = await tx.contract.findUnique({
      where: { id },
      select: { id: true, status: true, signatures: { select: { userId: true } } },
    });
    if (!contract) throw new ApiError(404, "NOT_FOUND", "That contract could not be found.");
    if (contract.status !== "pending") throw new ApiError(409, "INVALID_TRANSITION", "This contract is no longer awaiting signatures.");
    if (contract.signatures.some((signature) => signature.userId === actor.id)) {
      throw new ApiError(409, "ALREADY_SIGNED", "You have already signed this contract.");
    }
    const signatureText = actor.name;
    await tx.signature.create({ data: { contractId: id, userId: actor.id, signatureText } });
    await appendEvent(tx, id, actor.id, "CONTRACT_SIGNED", { role: actor.role, signatureText });
    const signatures = await tx.signature.count({ where: { contractId: id } });
    if (signatures >= 2) {
      const activated = await tx.contract.updateMany({
        where: { id, status: "pending" },
        data: { status: "live" },
      });
      if (activated.count === 1) {
        await appendEvent(tx, id, actor.id, "CONTRACT_ACTIVATED", { signatures: 2, triggeredBy: actor.id });
      }
    }
    return getContractOrThrow(tx, id);
  });
}

export async function proposeOutcome(id: string, status: "fulfilled" | "not_fulfilled", actor: AppUser) {
  return prisma.$transaction(async (tx) => {
    const contract = await getContractOrThrow(tx, id);
    requireBothSignatures(contract.signatures.length);
    if (contract.status !== "live" || contract.outcomeProposedById) {
      throw new ApiError(409, "INVALID_TRANSITION", "This contract is not available for a new outcome proposal.");
    }
    const proposedStatus = outcomeStatus(status);
    await tx.contract.update({ where: { id }, data: {
      outcomeProposedById: actor.id,
      outcomeProposedStatus: proposedStatus,
      outcomeProposedAt: new Date(),
    } });
    await appendEvent(tx, id, actor.id, "OUTCOME_PROPOSED", { status: proposedStatus });
    return getContractOrThrow(tx, id);
  });
}

export async function confirmOutcome(id: string, actor: AppUser) {
  return prisma.$transaction(async (tx) => {
    const contract = await getContractOrThrow(tx, id);
    requireBothSignatures(contract.signatures.length);
    if (contract.status !== "live" || !contract.outcomeProposedById || !contract.outcomeProposedStatus) {
      throw new ApiError(409, "INVALID_TRANSITION", "There is no outcome awaiting confirmation.");
    }
    if (contract.outcomeProposedById === actor.id) {
      throw new ApiError(403, "SELF_CONFIRMATION", "The other participant must confirm this proposal.");
    }
    const result = winnerAndLoser(contract.outcomeProposedById, contract.outcomeProposedStatus, contract.signatures);
    await tx.contract.update({ where: { id }, data: { status: "fulfilled", ...result } });
    await appendEvent(tx, id, actor.id, "OUTCOME_CONFIRMED", {
      proposedById: contract.outcomeProposedById,
      claim: contract.outcomeProposedStatus,
      contractStatus: "fulfilled",
      ...result,
    });
    await appendEvent(tx, id, actor.id, "CONTRACT_RESOLVED", {
      outcome: "fulfilled",
      claim: contract.outcomeProposedStatus,
      proposedById: contract.outcomeProposedById,
      confirmedById: actor.id,
      ...result,
    });
    return getContractOrThrow(tx, id);
  });
}

export async function disputeOutcome(
  id: string,
  note: string,
  position: "fulfilled" | "not_fulfilled",
  actor: AppUser,
) {
  return prisma.$transaction(async (tx) => {
    const contract = await getContractOrThrow(tx, id);
    requireBothSignatures(contract.signatures.length);
    if (contract.status !== "live" || !contract.outcomeProposedById || !contract.outcomeProposedStatus) {
      throw new ApiError(409, "INVALID_TRANSITION", "There is no outcome available to dispute.");
    }
    if (contract.outcomeProposedById === actor.id) {
      throw new ApiError(403, "SELF_DISPUTE", "The other participant must respond to your proposal.");
    }
    if (position === contract.outcomeProposedStatus) {
      throw new ApiError(400, "POSITION_MUST_DIFFER", "Choose the outcome that reflects your disagreement.");
    }
    await tx.contract.update({ where: { id }, data: {
      status: "disputed",
      disputedById: actor.id,
      disputeNote: note,
      disputedPosition: outcomeStatus(position),
    } });
    await appendEvent(tx, id, actor.id, "OUTCOME_DISPUTED", {
      note,
      proposedOutcome: contract.outcomeProposedStatus,
      disputedPosition: position,
    });
    return getContractOrThrow(tx, id);
  });
}

export async function resolveDispute(
  id: string,
  action: "propose" | "agree",
  outcome: "fulfilled" | "not_fulfilled" | undefined,
  actor: AppUser,
) {
  return prisma.$transaction(async (tx) => {
    const contract = await getContractOrThrow(tx, id);
    requireBothSignatures(contract.signatures.length);
    if (contract.status !== "disputed") throw new ApiError(409, "INVALID_TRANSITION", "Only a disputed contract can be resolved.");

    if (action === "propose") {
      if (!outcome) throw new ApiError(400, "OUTCOME_REQUIRED", "Choose a proposed final outcome.");
      if (contract.resolutionProposedById === actor.id) {
        throw new ApiError(409, "WAIT_FOR_OTHER", "The other participant must agree or make a counterproposal.");
      }
      const status = outcomeStatus(outcome);
      await tx.contract.update({ where: { id }, data: {
        resolutionProposedById: actor.id,
        resolutionProposedStatus: status,
        resolutionProposedAt: new Date(),
        resolutionApprovedById: null,
      } });
      await appendEvent(tx, id, actor.id, "DISPUTE_RESOLUTION_PROPOSED", {
        outcome: status,
        supersedesProposalById: contract.resolutionProposedById,
      });
      return getContractOrThrow(tx, id);
    }

    if (!contract.resolutionProposedById || !contract.resolutionProposedStatus) {
      throw new ApiError(409, "PROPOSAL_REQUIRED", "One participant must propose a final outcome first.");
    }
    if (contract.resolutionProposedById === actor.id) {
      throw new ApiError(403, "SELF_CONFIRMATION", "The other participant must agree to the resolution.");
    }
    const result = winnerAndLoser(contract.resolutionProposedById, contract.resolutionProposedStatus, contract.signatures);
    await tx.contract.update({ where: { id }, data: {
      status: "fulfilled",
      resolutionApprovedById: actor.id,
      ...result,
    } });
    await appendEvent(tx, id, actor.id, "DISPUTE_RESOLUTION_APPROVED", {
      proposedById: contract.resolutionProposedById,
      agreedById: actor.id,
      claim: contract.resolutionProposedStatus,
      contractStatus: "fulfilled",
      ...result,
    });
    await appendEvent(tx, id, actor.id, "CONTRACT_RESOLVED", {
      outcome: "fulfilled",
      claim: contract.resolutionProposedStatus,
      proposedById: contract.resolutionProposedById,
      confirmedById: actor.id,
      dispute: true,
      ...result,
    });
    return getContractOrThrow(tx, id);
  });
}

export async function getScoreboard() {
  const people = await prisma.user.findMany({
    where: { role: { in: ["A", "B"] } },
    orderBy: { role: "asc" },
    select: { role: true, _count: { select: { wonContracts: true, lostContracts: true } } },
  });
  return people.map(({ role, _count }) => ({ role, wins: _count.wonContracts, losses: _count.lostContracts }));
}

export async function getDashboardSummary() {
  const [totalContracts, people] = await Promise.all([
    prisma.contract.count(),
    getScoreboard(),
  ]);
  return { totalContracts, people };
}

export type ContractWithRelations = Contract & {
  signatures: Array<{ userId: string; signatureText: string; signedAt: Date; user: { role: "A" | "B"; name: string } }>;
  status: ContractStatus;
};
