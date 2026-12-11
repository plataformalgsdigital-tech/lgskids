"use client";

import { useParams } from "next/navigation";
import { ResumenMatricula } from "./ResumenMatricula";

/**
 * Ficha del contrato: el titular arriba y sus beneficiarios en tarjetas, con
 * las acciones sobre CADA niño. Todo vive en `ResumenMatricula`, que también
 * usa la pestaña Administrative Info de la ficha del niño.
 */
export default function FichaContratoPage() {
  const params = useParams<{ id: string }>();
  return <ResumenMatricula contractId={params.id} />;
}
