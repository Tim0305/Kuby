import { Router } from "express";
import { z } from "zod";
import { validarBody } from "../middleware/validar.js";
import { temperatura } from "../dto/preferencias.dto.js";
import { dispositivoMqtt } from "../services/mqtt.js";

// -----------------------------------------------------------------------------
// Endpoints SOLO de pruebas para el MQTT de la ESP32 (Postman / .http).
// No piden login y no modifican la base de datos: solo publican en el broker.
// Ojo: el estado forzado se mantiene hasta que cambie una reservación del
// cubículo o el backend se reconecte al broker (ahí se vuelve a sincronizar).
// -----------------------------------------------------------------------------

export const testRouter = Router();

const porcentaje = z.number().int().min(0).max(100);

const EstadoTestDto = z.strictObject({
  id_espacio: z.number().int().positive().default(1),
  estado: z.enum(["disponible", "ocupado", "reservado"]),
});

const NivelesTestDto = z.strictObject({
  id_espacio: z.number().int().positive().default(1),
  color_hex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "El color debe tener formato #RRGGBB"),
  luz: porcentaje,
  cortina: porcentaje,
  temperatura: temperatura.default(24),
});

// POST /api/test/estado  { "id_espacio": 1, "estado": "reservado" }
testRouter.post("/estado", validarBody(EstadoTestDto), async (req, res) => {
  const { id_espacio, estado } = req.body as z.infer<typeof EstadoTestDto>;
  if (!dispositivoMqtt) {
    res.status(503).json({ error: "MQTT no configurado (falta MQTT_URL)" });
    return;
  }
  try {
    const publicado = await dispositivoMqtt.publicarEstado(id_espacio, estado);
    res.json({ id_espacio, estado, publicado });
  } catch (error) {
    res.status(503).json({ error: String(error) });
  }
});

// POST /api/test/niveles  { "id_espacio": 1, "color_hex": "#FF0000", "luz": 80, "cortina": 50, "temperatura": 22 }
testRouter.post("/niveles", validarBody(NivelesTestDto), async (req, res) => {
  const { id_espacio, color_hex, luz, cortina, temperatura } = req.body as z.infer<
    typeof NivelesTestDto
  >;
  if (!dispositivoMqtt) {
    res.status(503).json({ error: "MQTT no configurado (falta MQTT_URL)" });
    return;
  }
  try {
    const publicado = await dispositivoMqtt.publicarNivelesCompletos(
      id_espacio,
      color_hex,
      luz,
      cortina,
      temperatura,
    );
    res.json({ id_espacio, color_hex, luz, cortina, temperatura, publicado });
  } catch (error) {
    res.status(503).json({ error: String(error) });
  }
});
