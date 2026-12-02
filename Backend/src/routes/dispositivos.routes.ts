import { Router } from "express";
import { z } from "zod";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import { esAdministrador, requireAdmin, requireAuth } from "../middleware/auth.js";
import { validarBody, validarId } from "../middleware/validar.js";
import { ActualizarRgbDto } from "../dto/preferencias.dto.js";
import { dispositivoMqtt } from "../services/mqtt.js";

export const dispositivosRouter = Router();
const porcentaje = z.number().int().min(0).max(100);
const niveles = z.strictObject({ luz: porcentaje, cortina: porcentaje });

dispositivosRouter.get("/:id/dispositivo", requireAuth, requireAdmin, (req, res) => {
  const configurado = !!dispositivoMqtt && String(dispositivoMqtt.espacio) === req.params.id;
  res.json({ configurado, brokerConectado: configurado && !!dispositivoMqtt?.conectado() });
});

dispositivosRouter.put("/:id/dispositivo/niveles", requireAuth, requireAdmin, async (req, res) => {
  if (!dispositivoMqtt || String(dispositivoMqtt.espacio) !== req.params.id) {
    res.status(404).json({ error: "Este cubículo no tiene un dispositivo MQTT configurado" });
    return;
  }
  const datos = niveles.safeParse(req.body);
  if (!datos.success) {
    res.status(400).json({ error: "Luz y cortina deben ser enteros de 0 a 100" });
    return;
  }
  try {
    await dispositivoMqtt.publicarNiveles(datos.data.luz, datos.data.cortina);
    res.status(202).json({ publicado: true });
  } catch {
    res.status(503).json({ error: "El backend no pudo publicar la orden por MQTT" });
  }
});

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
    if (!esAdministrador(rol)) {
      const [activas] = await pool.query<RowDataPacket[]>(
        `SELECT id_reservacion
         FROM reservaciones
         WHERE id_usuario = ?
           AND id_espacio = ?
           AND estado_reservacion = 'activa'
           AND fecha_hora_inicio <= NOW(3)
           AND fecha_hora_fin > NOW(3)
         LIMIT 1`,
        [id_usuario, idEspacio]
      );
      if (!activas[0]) {
        res.status(403).json({
          error: "Solo puedes cambiar la luz RGB si tienes una reservación activa en este cubículo",
        });
        return;
      }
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