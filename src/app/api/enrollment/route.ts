import type { NextRequest } from "next/server";
import { sincronizarUbicacionConLgs } from "@/modules/contracts";
import { matricularHandler, rosterHandler } from "@/modules/enrollment";
import { bootstrapIdentity } from "@/modules/identity";

bootstrapIdentity();

/**
 * Matricular a un niño en un salón. Si el contrato viene de LGS, al terminar se
 * le avisa a LGS su curso y salón (best-effort: nunca revierte la matrícula en
 * KIDS), igual que el cambio de salón. El aviso vive aquí y no en enrollment
 * para no crear un ciclo enrollment → contracts.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<Record<string, string>> },
) {
  const contractId = await request
    .clone()
    .json()
    .then((b: { contractId?: unknown }) =>
      typeof b?.contractId === "string" ? b.contractId : null,
    )
    .catch(() => null);
  const res = await matricularHandler(request, context);
  if (res.ok && contractId !== null) await sincronizarUbicacionConLgs(contractId, "matrícula");
  return res;
}
export const GET = rosterHandler;
