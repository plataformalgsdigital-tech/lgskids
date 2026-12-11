// Estilos de las actividades nuevas (se suman a los del libro original).
export const ESTILO = `
.tarjetas{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tarjeta{border:1px solid var(--line);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px;align-items:flex-start;background:#f7fafc}
.tarjeta small{color:#526477}.tarjeta p{margin:0;font-size:14px}.tarjeta .visual{font-size:34px;line-height:1.2}
.tarjeta .bandera{width:64px;height:48px;border-radius:6px;border:1px solid var(--line)}
.letras .tarjeta{align-items:center}.letra{font-size:30px}
.muestra{width:42px;height:42px;border-radius:50%;border:2px solid #8aa3b5;display:inline-block}
.audio-par{display:flex;gap:6px}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.numeros{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:4px}.numeros button{padding:4px 0}
.bignum{font-size:24px;font-weight:bold;color:var(--cyan)}
.escena{font-size:30px;line-height:1.6;margin:6px 0;overflow-wrap:anywhere}
.revueltas{font-size:22px;font-weight:bold;letter-spacing:3px}
.visual{font-size:30px}.zona{display:flex;flex-direction:column;align-items:center;gap:4px}
.sala{min-height:80px;border:2px dashed #a1b8cb;border-radius:12px;font-size:40px;text-align:center;padding:12px;margin-bottom:12px;background:#fff8e8}
.mapa-paises{position:relative;margin:12px auto;background:#bfe0f2;border-radius:12px;overflow:hidden}
.mapa-paises svg{display:block;width:100%}.mapa-paises path{fill:#d9e8c3;stroke:#7f9c6a;stroke-width:.7;vector-effect:non-scaling-stroke}
.mapa-paises path.pais{fill:#f3cf7a;stroke:#9a6f1d}.mapa-paises path.toca{cursor:pointer}.mapa-paises path.toca:hover{fill:#f0b53d}
.recuadro{position:absolute;margin:0;padding:0;min-height:0;background:transparent;border:2px dashed #173a63;border-radius:8px;color:#173a63}.recuadro:hover{background:rgba(255,255,255,.25)}
.recuadro span{position:absolute;left:4px;bottom:4px;padding:1px 6px;border-radius:6px;background:#fff;font-size:11px;font-weight:700}
.punto{position:absolute;transform:translate(-50%,-50%);width:26px;height:26px;min-height:26px;padding:0;border-radius:50%;font-size:11px;border:2px solid #fff}
.parcial{font-size:90px;line-height:1;margin:8px 0}.parcial span{display:inline-block;clip-path:inset(0 42% 0 0)}
.requisitos{list-style:none;padding:0;display:grid;gap:8px}
.requisitos li{display:flex;gap:10px;align-items:center;padding:10px 14px;border:2px solid var(--line);border-radius:12px;flex-wrap:wrap}
.requisitos li.hecho{border-color:#9fd3b0;background:#f0faf3}
details>summary{min-height:32px}
@media(max-width:480px){.recuadro span{display:none}.numeros{grid-template-columns:repeat(5,minmax(0,1fr))}.tarjetas{grid-template-columns:repeat(2,minmax(0,1fr))}.punto{width:22px;height:22px;min-height:22px;font-size:10px}}
`;
