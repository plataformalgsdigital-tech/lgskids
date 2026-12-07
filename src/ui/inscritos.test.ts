import { describe, expect, it } from "vitest";
import { inscritosDe, textoCupoCorto, textoCupoLargo, textoInscritos } from "./inscritos";

describe("inscritos y reservas", () => {
  it("inscritos = lo que ocupa el cupo menos las reservas", () => {
    expect(inscritosDe(10, 2)).toBe(8);
    expect(inscritosDe(0, 0)).toBe(0);
  });

  it("dice las reservas aparte solo si las hay", () => {
    expect(textoInscritos(8, 2)).toBe("8 inscritos + 2 en reserva");
    expect(textoInscritos(1, 0)).toBe("1 inscrito");
    expect(textoInscritos(0, 3)).toBe("0 inscritos + 3 en reserva");
  });

  it("el cupo sigue contando las reservas", () => {
    expect(textoCupoCorto(10, 2, 12)).toBe("8 + 2 res./12");
    expect(textoCupoCorto(8, 0, 12)).toBe("8/12");
    expect(textoCupoLargo(10, 2, 12)).toBe("8 inscritos + 2 en reserva · cupo 10/12");
  });
});
