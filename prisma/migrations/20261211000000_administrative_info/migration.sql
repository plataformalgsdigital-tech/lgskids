-- Pestaña Administrative Info de la ficha del niño (Operación › Kids, 2026-12-11):
-- contrato, apoderado y resumen de matrícula con sus acciones. Opción de pantalla
-- con base `contratos.ver`: se concede a quien la tiene (producción no corre el seed).
-- Cada acción de la pestaña sigue pidiendo su propia opción `op.contratos.*`.
INSERT INTO access_permission (id, code, nombre, updated_at) VALUES
    (gen_random_uuid(), 'op.kids.administrative_info', 'Pestaña Administrative Info', now())
ON CONFLICT (code) DO NOTHING;

INSERT INTO access_role_permission (role_id, permission_id)
SELECT rp.role_id, po.id
  FROM access_role_permission rp
  JOIN access_permission pb ON pb.id = rp.permission_id AND pb.code = 'contratos.ver'
  JOIN access_permission po ON po.code = 'op.kids.administrative_info'
ON CONFLICT DO NOTHING;
