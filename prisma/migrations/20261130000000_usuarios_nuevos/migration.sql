-- Operación › Usuarios Nuevos (antes "Gestión de Reservas", 2026-11-30): la pestaña
-- "Reservas confirmadas (Aprobados)" lista a los niños aprobados en LGS y manda el
-- enlace de creación de perfil con Welcome, uno por uno o en masa. Su opción se da a
-- quien tiene sus DOS bases: contratos.ver y personas.ver.
INSERT INTO access_permission (id, code, nombre, updated_at) VALUES
    (gen_random_uuid(), 'op.reservas.confirmadas', 'Reservas confirmadas (Aprobados)', now())
ON CONFLICT (code) DO NOTHING;

INSERT INTO access_role_permission (role_id, permission_id)
SELECT rp.role_id, po.id
  FROM access_role_permission rp
  JOIN access_permission pb ON pb.id = rp.permission_id AND pb.code = 'contratos.ver'
  JOIN access_permission po ON po.code = 'op.reservas.confirmadas'
 WHERE EXISTS (SELECT 1 FROM access_role_permission rp2
                 JOIN access_permission p2 ON p2.id = rp2.permission_id
                WHERE rp2.role_id = rp.role_id AND p2.code = 'personas.ver')
ON CONFLICT DO NOTHING;

UPDATE access_permission SET nombre = 'Usuarios Nuevos', updated_at = now()
 WHERE code = 'menu.reservas';
