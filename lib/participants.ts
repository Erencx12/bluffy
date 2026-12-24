export type ParticipantRole = "A" | "B";

export const PARTICIPANT_NAMES: Record<ParticipantRole, string> = {
  A: "Wrick",
  B: "Dia",
};

export function participantName(role: ParticipantRole | null | undefined): string {
  if (role === "A") return PARTICIPANT_NAMES.A;
  if (role === "B") return PARTICIPANT_NAMES.B;
  return "Unknown";
}
