-- Suspensiones (Académica › Sesiones › Suspensiones, 2026-12-07).
--
-- La suspensión sigue siendo una fila de `scheduling_suspension` (motivo obligatorio)
-- que la generación descuenta como un feriado del salón. Se le suma:
--  - quién la hizo (antes solo quedaba en la auditoría);
--  - si la clase suspendida ya había pasado sin dictarse (se borró esa sesión).
-- Y las dos opciones de pantalla (producción no corre el seed): suspender/reactivar
-- (a quien gestiona salones) y suspender clases PASADAS sin dictar (solo superadmin y
-- admin, como en MOSAICO; se abre a otro rol marcándola en Roles y permisos).
ALTER TABLE "scheduling_suspension"
  ADD COLUMN "creado_por" UUID REFERENCES "identity_user"("id") ON DELETE SET NULL,
  ADD COLUMN "pasada"     BOOLEAN NOT NULL DEFAULT false;

INSERT INTO access_permission (id, code, nombre, updated_at) VALUES
    (gen_random_uuid(), 'op.sesiones.suspender', 'Suspensiones: suspender y reactivar sesiones', now()),
    (gen_random_uuid(), 'op.sesiones.suspender_pasadas', 'Suspensiones: suspender clases pasadas que no se dictaron', now())
ON CONFLICT (code) DO NOTHING;

-- op.sesiones.suspender ← salones.gestionar
INSERT INTO access_role_permission (role_id, permission_id)
SELECT rp.role_id, po.id
  FROM access_role_permission rp
  JOIN access_permission pb ON pb.id = rp.permission_id AND pb.code = 'salones.gestionar'
  JOIN access_permission po ON po.code = 'op.sesiones.suspender'
ON CONFLICT DO NOTHING;

-- op.sesiones.suspender_pasadas → superadmin y admin
INSERT INTO access_role_permission (role_id, permission_id)
SELECT r.id, po.id
  FROM access_role r
  JOIN access_permission po ON po.code = 'op.sesiones.suspender_pasadas'
 WHERE r.code IN ('superadmin', 'admin')
ON CONFLICT DO NOTHING;
