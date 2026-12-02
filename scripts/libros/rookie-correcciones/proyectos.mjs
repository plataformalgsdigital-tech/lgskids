// Parches sobre el script de proyectos escritos del libro (`LGS written projects v1`).
//
// Decisión aprobada: el estudiante puede CONTINUAR a la siguiente unidad mientras el advisor
// revisa su proyecto, si cumple lo demás. Cuatro estados distintos, que nunca se mezclan:
//   1. proyecto enviado (pendiente de revisión)   2. siguiente unidad habilitada
//   3. proyecto aprobado                          4. unidad cerrada y souvenir disponible
// Aprobar y cerrar siguen siendo del advisor (rúbrica): ni el souvenir ni el passport se
// entregan solos.
import { reemplazarUno } from "./html.mjs";

export const CAPA_PROYECTOS_ESTILO = `
.lgs-estados{list-style:none;margin:12px 0;padding:0;display:grid;gap:8px}
.lgs-estados li{display:flex;gap:10px;align-items:flex-start;padding:10px 14px;border-radius:14px;border:2px solid #d8e6ee;background:#fff}
.lgs-estados li.hecho{border-color:#9fd3b0;background:#f0faf3}
.lgs-estados li.espera{border-color:#f0d27a;background:#fff8e1}
.lgs-estados .marca{font-size:1.2rem;flex:none}
.lgs-aviso-envio{margin:14px 0;padding:14px 16px;border-radius:14px;background:#edf5ff;border-left:5px solid #6752a8}
.lgs-aviso-envio.ok{background:#f0faf3;border-left-color:#2e9e4f}
.lgs-aviso-envio.mal{background:#fdecee;border-left-color:#b3261e}
`;

export function parchearProyectos(texto) {
  let t = texto;

  // 1) Los cuatro estados, a la vista (tarjeta de la unidad y página del proyecto).
  t = reemplazarUno(
    t,
    "function card(u){",
    `function estados(u){
 const n=entries(u).length,st=status(u),pend=st==='pending_review',cambios=st==='changes_requested',ok=approved(u),cerrada=typeof complete==='function'&&complete(u);
 const sig=u<4?(allowed(u+1)?'habilitada':'por habilitar'):'esta es la última unidad';
 const fila=(clase,marca,titulo,texto)=>'<li class="'+clase+'"><span class="marca" aria-hidden="true">'+marca+'</span><span><strong>'+titulo+'</strong> '+texto+'</span></li>';
 return '<ol class="lgs-estados" aria-label="Estado de la unidad '+u+'">'
  +fila(n?(pend||cambios||ok?'hecho':'hecho'):'','1.',(n?'Proyecto enviado':'Proyecto por entregar'),n?(pend?'· pendiente de revisión del advisor.':cambios?'· tu advisor pidió cambios: revisa sus observaciones.':'· revisado.'):'· escríbelo y entrégalo cuando esté listo.')
  +fila(u<4&&allowed(u+1)?'hecho':'espera','2.','Siguiente unidad',u<4?(allowed(u+1)?'· '+sig+'. Puedes seguir mientras tu advisor revisa.':'· '+sig+'. '+(typeof guideAuthorization!=='undefined'&&guideAuthorization!==null?'Tu guía la abrirá en clase.':'Antes aprueba la evaluación, completa el juego y entrega este proyecto.')):'· '+sig+'.')
  +fila(ok?'hecho':'espera','3.','Proyecto aprobado',ok?'· ¡aprobado por tu advisor!':'· lo decide tu advisor con la rúbrica.')
  +fila(cerrada?'hecho':'espera','4.','Unidad cerrada y '+(u===4?'premio final':'souvenir'),cerrada?'· disponible.':'· se entrega al aprobar la evaluación, el juego y el proyecto.')
  +'</ol>';
}
function card(u){`,
    "función estados",
  );
  t = reemplazarUno(
    t,
    '<p>Evaluación aprobada → juego → proyecto aprobado por el guía → recompensa. Puedes jugar mientras esperas la revisión.</p><button onclick="LGSProjects.open(${u})"',
    '${estados(u)}<button onclick="LGSProjects.open(${u})"',
    "texto de la tarjeta",
  );
  t = reemplazarUno(
    t,
    "${status(u)==='pending_review'?'<p>Tu entrega está guardada y espera revisión. Puedes continuar estudiando y jugar después de aprobar la evaluación.</p>':''}",
    "${estados(u)}",
    "mensaje de entrega en revisión",
  );

  // 2) El texto del envío ya no promete lo que aún no se confirmó: lo cuenta la capa
  //    (`LGSProjects.send`), que espera la confirmación del servidor.
  t = reemplazarUno(
    t,
    "send(u){try{saveDraft(u,document.getElementById('lgsProjectText').value);submit(u);open(u);message('Proyecto entregado. Tu guía podrá revisarlo en la plataforma.')}catch(e){message(e.message)}}",
    "send(u){try{saveDraft(u,document.getElementById('lgsProjectText').value);const id=submit(u);open(u);return id}catch(e){message(e.message)}}",
    "send",
  );

  // 3) La capa necesita un par de piezas internas.
  t = reemplazarUno(
    t,
    "window.LGSProjects={open,overview,refresh:overview,status,approved,limit,student,saveDraft,submit,entries,review,",
    "window.LGSProjects={open,overview,refresh:overview,status,approved,limit,student,saveDraft,submit,entries,review,estados,message,",
    "exportación",
  );
  return t;
}
