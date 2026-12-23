import { tickerBorrarHandler, tickerEstadoHandler, tickerGuardarHandler } from "@/modules/catalog";
import { bootstrapIdentity } from "@/modules/identity";

bootstrapIdentity();

export const GET = tickerEstadoHandler;
export const PUT = tickerGuardarHandler;
export const DELETE = tickerBorrarHandler;
