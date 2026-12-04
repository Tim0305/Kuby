import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import { esAdministrador, requireAdmin, requireAuth } from "../middleware/auth.js";
import { validarBody, validarId } from "../middleware/validar.js";
import { ActualizarNivelesDto, ActualizarRgbDto } from "../dto/preferencias.dto.js";
import { dispositivoMqtt } from "../services/mqtt.js";

export const dispositivosRouter = Router();

async function puedeControlarEspacio(
  idEspacio: number,
  idUsuario: number,
  rol: string
): Promise<boolean> {
  if (esAdministrador(rol)) return true;
  const [activas] = await pool.query<RowDataPacket[]>(
    `SELECT id_reservacion
     FROM reservaciones
     WHERE id_usuario = ?
       AND id_espacio = ?
       AND estado_reservacion = 'activa'
       AND fecha_hora_inicio <= NOW(3)
       AND fecha_hora_fin > NOW(3)
     LIMIT 1`,
    [idUsuario, idEspacio]
  );
  return !!activas[0];
}

dispositivosRouter.get("/:id/dispositivo", requireAuth, requireAdmin, (req, res) => {
  const configurado = !!dispositivoMqtt && String(dispositivoMqtt.espacio) === req.params.id;
  res.json({ configurado, brokerConectado: configurado && !!dispositivoMqtt?.conectado() });
});

// ---------- Consultar todas las preferencias actuales del espacio (RGB + luz + cortina) ----------
dispositivosRouter.get("/:id/dispositivo/preferencias", requireAuth, validarId, async (req, res) => {
  const idEspacio = Number(req.params.id);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id_espacio, color_hex, intensidad_luz AS luz, posicion_cortina AS cortina, temperatura
     FROM espacios
     WHERE id_espacio = ?`,
    [idEspacio]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Espacio no encontrado" });
    return;
  }
  res.json(rows[0]);
});

// ---------- Consultar niveles actuales de luz y cortina del espacio ----------
dispositivosRouter.get("/:id/dispositivo/niveles", requireAuth, validarId, async (req, res) => {
  const idEspacio = Number(req.params.id);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id_espacio, intensidad_luz AS luz, posicion_cortina AS cortina
     FROM espacios
     WHERE id_espacio = ?`,
    [idEspacio]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Espacio no encontrado" });
    return;
  }
  res.json(rows[0]);
});

// ---------- Guardar y enviar niveles de luz y cortina del espacio ----------
dispositivosRouter.put(
  "/:id/dispositivo/niveles",
  requireAuth,
  validarId,
  validarBody(ActualizarNivelesDto),
  async (req, res) => {
    const idEspacio = Number(req.params.id);
    const { id_usuario, rol } = req.usuario!;
    const { luz, cortina } = req.body as ActualizarNivelesDto;

    // 1. Verificar que el espacio exista y esté disponible
    const [espacios] = await pool.query<RowDataPacket[]>(
      "SELECT id_espacio, estado_espacio FROM espacios WHERE id_espacio = ?",
      [idEspacio]
    );
    if (!espacios[0]) {
      res.status(404).json({ error: "Espacio no encontrado" });
      return;
    }
    if (espacios[0].estado_espacio !== "activo" && !esAdministrador(rol)) {
      res.status(409).json({ error: "El espacio no está disponible" });
      return;
    }

    // 2. Permisos: admin/superadmin o usuario con reservación 'activa' vigente en este cubículo
    if (!(await puedeControlarEspacio(idEspacio, id_usuario, rol))) {
      res.status(403).json({
        error: "Solo puedes ajustar la luz y cortina si tienes una reservación activa en este cubículo",
      });
      return;
    }

    // 3. Guardar en espacios y en preferencias_confort dentro de una transacción
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        "UPDATE espacios SET intensidad_luz = ?, posicion_cortina = ? WHERE id_espacio = ?",
        [luz, cortina, idEspacio]
      );
      await conn.query(
        `INSERT INTO preferencias_confort (id_usuario, intensidad_luz, posicion_cortina)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
           intensidad_luz = VALUES(intensidad_luz),
           posicion_cortina = VALUES(posicion_cortina)`,
        [id_usuario, luz, cortina]
      );
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }

    // 4. Publicar por MQTT hacia la ESP32 del cubículo
    let publicado = false;
    if (dispositivoMqtt) {
      try {
        publicado = await dispositivoMqtt.publicarNiveles(idEspacio, luz, cortina);
      } catch (error) {
        console.error("MQTT: no se pudieron publicar los niveles de luz y cortina", error);
      }
    }

    res.json({
      id_espacio: idEspacio,
      luz,
      cortina,
      publicado,
    });
  }
);

// ---------- Consultar color RGB actual del espacio ----------
dispositivosRouter.get("/:id/dispositivo/rgb", requireAuth, validarId, async (req, res) => {
  const idEspacio = Number(req.params.id);
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT id_espacio, color_hex FROM espacios WHERE id_espacio = ?",
    [idEspacio]
  );
  if (!rows[0]) {
    res.status(404).json({ error: "Espacio no encontrado" });
    return;
  }

  res.json({
    id_espacio: rows[0].id_espacio,
    color_hex: rows[0].color_hex,
  });
});

// ---------- Guardar y enviar color RGB hexadecimal del espacio ----------
dispositivosRouter.put(
  "/:id/dispositivo/rgb",
  requireAuth,
  validarId,
  validarBody(ActualizarRgbDto),
  async (req, res) => {
    const idEspacio = Number(req.params.id);
    const { id_usuario, rol } = req.usuario!;
    const { color_hex } = req.body as ActualizarRgbDto;

    // 1. Verificar que el espacio exista y esté disponible
    const [espacios] = await pool.query<RowDataPacket[]>(
      "SELECT id_espacio, estado_espacio FROM espacios WHERE id_espacio = ?",
      [idEspacio]
    );
    if (!espacios[0]) {
      res.status(404).json({ error: "Espacio no encontrado" });
      return;
    }
    if (espacios[0].estado_espacio !== "activo" && !esAdministrador(rol)) {
      res.status(409).json({ error: "El espacio no está disponible" });
      return;
    }

    // 2. Permisos: admin/superadmin o usuario con reservación 'activa' vigente en este cubículo
    if (!(await puedeControlarEspacio(idEspacio, id_usuario, rol))) {
      res.status(403).json({
        error: "Solo puedes cambiar la luz RGB si tienes una reservación activa en este cubículo",
      });
      return;
    }

    // 3. Guardar en espacios y en preferencias_confort dentro de una transacción
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query(
        "UPDATE espacios SET color_hex = ? WHERE id_espacio = ?",
        [color_hex, idEspacio]
      );
      await conn.query(
        `INSERT INTO preferencias_confort (id_usuario, color_hex)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE color_hex = VALUES(color_hex)`,
        [id_usuario, color_hex]
      );
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }

    // 4. Publicar por MQTT hacia la ESP32 del cubículo (sin revertir DB si el broker está caído)
    let publicado = false;
    if (dispositivoMqtt) {
      try {
        publicado = await dispositivoMqtt.publicarRgb(idEspacio, color_hex);
      } catch (error) {
        console.error("MQTT: no se pudo publicar el color RGB", error);
      }
    }

    res.json({
      id_espacio: idEspacio,
      color_hex,
      publicado,
    });
  }
);