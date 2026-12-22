-- Resesos (Académica › Sesiones › Suspensiones › Resesos, 2026-12-22).
--
-- Un receso es una suspensión de clases con NOMBRE (referencia) que además corre el
-- final del contrato de los niños de los salones elegidos tantos días como dura el
-- receso (del "Desde" al "Hasta", inclusive).
--  - `contracts_receso`: el receso (referencia, motivo, rango, días y el resultado por
--    salón en `salones`, que es el que devolvió la suspensión de cada uno).
--  - `contracts_receso_contrato`: qué contrato se extendió, de qué fecha a cuál, o por
--    qué no (ERROR). Las clases suspendidas siguen en `scheduling_suspension`.
CREATE TABLE "contracts_receso" (
    "id"         UUID PRIMARY KEY,
    "referencia" TEXT NOT NULL,
    "motivo"     TEXT NOT NULL,
    "desde"      DATE NOT NULL,
    "hasta"      DATE NOT NULL,
    "dias"       INTEGER NOT NULL CHECK ("dias" > 0),
    "salones"    JSONB NOT NULL DEFAULT '[]',
    "creado_por" UUID REFERENCES "identity_user"("id") ON DELETE SET NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "contracts_receso_created_at_idx" ON "contracts_receso"("created_at" DESC);

CREATE TABLE "contracts_receso_contrato" (
    "id"             UUID PRIMARY KEY,
    "receso_id"      UUID NOT NULL REFERENCES "contracts_receso"("id") ON DELETE CASCADE,
    "contract_id"    UUID NOT NULL REFERENCES "contracts_contract"("id") ON DELETE CASCADE,
    "classroom_id"   UUID,
    "final_anterior" DATE NOT NULL,
    "final_nuevo"    DATE,
    "estado"         TEXT NOT NULL CHECK ("estado" IN ('EXTENDIDO', 'ERROR')),
    "error"          TEXT
);
CREATE INDEX "contracts_receso_contrato_receso_idx" ON "contracts_receso_contrato"("receso_id");
CREATE INDEX "contracts_receso_contrato_contract_idx" ON "contracts_receso_contrato"("contract_id");

-- Opciones de pantalla (producción no corre el seed).
INSERT INTO access_permission (id, code, nombre, updated_at) VALUES
    (gen_random_uuid(), 'op.sesiones.resesos', 'Resesos: ver', now()),
    (gen_random_uuid(), 'op.sesiones.resesos_crear', 'Resesos: crear (suspende clases y corre el final del contrato)', now())
ON CONFLICT (code) DO NOTHING;

-- op.sesiones.resesos ← salones.gestionar
INSERT INTO access_role_permission (role_id, permission_id)
SELECT rp.role_id, po.id
  FROM access_role_permission rp
  JOIN access_permission pb ON pb.id = rp.permission_id AND pb.code = 'salones.gestionar'
  JOIN access_permission po ON po.code = 'op.sesiones.resesos'
ON CONFLICT DO NOTHING;

-- op.sesiones.resesos_crear ← salones.gestionar Y contratos.gestionar (toca contratos)
INSERT INTO access_role_permission (role_id, permission_id)
SELECT rp.role_id, po.id
  FROM access_role_permission rp
  JOIN access_permission pb ON pb.id = rp.permission_id AND pb.code = 'salones.gestionar'
  JOIN access_permission po ON po.code = 'op.sesiones.resesos_crear'
 WHERE EXISTS (
   SELECT 1 FROM access_role_permission rp2
     JOIN access_permission p2 ON p2.id = rp2.permission_id AND p2.code = 'contratos.gestionar'
    WHERE rp2.role_id = rp.role_id)
ON CONFLICT DO NOTHING;
