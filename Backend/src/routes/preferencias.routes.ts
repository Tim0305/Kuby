import { Router } from "express";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { PreferenciasConfortDto } from "../dto/preferencias.dto.js";

export const preferenciasRouter = Router();
preferenciasRouter.use(requireAuth);

const predeterminadas = {
  color_hex: "#FFFFFF",
  posicion_cortina: 1,
};

preferenciasRouter.get("/", async (req, res) => {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT color_hex, posicion_cortina
     FROM preferencias_confort
     WHERE id_usuario = ?`,
    [req.usuario!.id_usuario]
  );

  res.json(rows[0] ?? predeterminadas);
});

preferenciasRouter.put("/", async (req, res) => {
  const datos = PreferenciasConfortDto.safeParse(req.body);
  if (!datos.success) {
    res.status(400).json({
      error: "Color o posición de cortina inválidos",
      detalles: datos.error.issues.map((issue) => ({
        campo: issue.path.join("."),
        mensaje: issue.message,
      })),
    });
    return;
  }

  await pool.execute(
    `INSERT INTO preferencias_confort
       (id_usuario, color_hex, posicion_cortina)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       color_hex = VALUES(color_hex),
       posicion_cortina = VALUES(posicion_cortina)`,
    [
      req.usuario!.id_usuario,
      datos.data.color_hex.toUpperCase(),
      datos.data.posicion_cortina,
    ]
  );

  res.json(datos.data);
});