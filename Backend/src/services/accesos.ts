import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { pool } from "../db.js";
import type { ValidarAccesoDto } from "../dto/accesos.dto.js";
import { actualizarEstadosVencidos } from "./reservaciones.js";

// Los nombres de tabla y columna salen de este mapa, nunca del cliente
const CREDENCIALES = {
  qr: { tabla: "credenciales_qr", columna: "token_qr" },
  rfid: { tabla: "credenciales_rfid", columna: "uid_tarjeta" },
} as const;

type Decision = {
  resultado: "permitido" | "denegado";
  motivo: string | null;
  id_usuario: number | null;
  id_reservacion: number | null;
  activar?: boolean;
};

function denegar(
  motivo: string,
  id_usuario: number | null = null,
  id_reservacion: number | null = null
): Decision {
  return { resultado: "denegado", motivo, id_usuario, id_reservacion };
}

async function decidir(
  datos: ValidarAccesoDto,
  estadoEspacio: string
): Promise<Decision> {
  const c = CREDENCIALES[datos.metodo];

  const [creds] = await pool.query<RowDataPacket[]>(
    `SELECT cr.id_usuario, cr.activa, u.estatus
     FROM \`${c.tabla}\` cr
     LEFT JOIN usuarios u ON u.id_usuario = cr.id_usuario
     WHERE cr.\`${c.columna}\` = ?`,
    [datos.credencial]
  );
  const cred = creds[0];
  if (!cred || cred.id_usuario === null) return denegar("credencial_invalida");

  const id_usuario: number = cred.id_usuario;
  if (!cred.activa) return denegar("credencial_inactiva", id_usuario);
  if (cred.estatus !== "activo") return denegar("usuario_inactivo", id_usuario);
  if (estadoEspacio !== "activo") return denegar("espacio_no_disponible", id_usuario);

  // Reservación vigente de este usuario en este cubículo (incluye ventana previa de check-in)
  const [vigentes] = await pool.query<RowDataPacket[]>(
    `SELECT r.id_reservacion, r.estado_reservacion
     FROM reservaciones r
     JOIN configuracion_check_in c ON c.id = 1
     WHERE r.id_usuario = ? AND r.id_espacio = ?
       AND r.estado_reservacion IN ('creada', 'activa')
       AND TIMESTAMPADD(MINUTE, -c.minutos_antes, r.fecha_hora_inicio) <= NOW(3)
       AND r.fecha_hora_fin > NOW(3)
     ORDER BY r.fecha_hora_inicio DESC LIMIT 1`,
    [id_usuario, datos.id_espacio]
  );
  if (vigentes[0]) {
    const necesitaActivar = vigentes[0].estado_reservacion === "creada";
    return {
      resultado: "permitido",
      motivo: null,
      id_usuario,
      id_reservacion: vigentes[0].id_reservacion,
      activar: necesitaActivar,
    };
  }

  // ¿Tenía una reservación en este horario que se liberó por no presentarse?
  const [liberadas] = await pool.query<RowDataPacket[]>(
    `SELECT id_reservacion FROM reservaciones
     WHERE id_usuario = ? AND id_espacio = ? AND estado_reservacion = 'liberada'
       AND fecha_hora_inicio <= NOW(3) AND fecha_hora_fin > NOW(3)
     LIMIT 1`,
    [id_usuario, datos.id_espacio]
  );
  if (liberadas[0]) {
    return denegar("reservacion_liberada", id_usuario, liberadas[0].id_reservacion);
  }

  return denegar("sin_reservacion_vigente", id_usuario);
}

export async function validarAcceso(datos: ValidarAccesoDto) {
  const [espacios] = await pool.query<RowDataPacket[]>(
    "SELECT estado_espacio FROM espacios WHERE id_espacio = ?",
    [datos.id_espacio]
  );
  if (!espacios[0]) {
    return null;
  }

  await actualizarEstadosVencidos();
  const decision = await decidir(datos, espacios[0].estado_espacio);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [ins] = await conn.query<ResultSetHeader>(
      `INSERT INTO historial_accesos
         (resultado, metodo_utilizado, motivo_denegacion, id_espacio, id_usuario, id_reservacion)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        decision.resultado,
        datos.metodo,
        decision.motivo,
        datos.id_espacio,
        decision.id_usuario,
        decision.id_reservacion,
      ]
    );

    if (decision.activar) {
      await conn.query(
        `UPDATE reservaciones
         SET estado_reservacion = 'activa',
             check_in_en = COALESCE(check_in_en, NOW(3))
         WHERE id_reservacion = ?
           AND estado_reservacion = 'creada'`,
        [decision.id_reservacion]
      );
    }

    await conn.commit();

    return {
      acceso: decision.resultado === "permitido",
      resultado: decision.resultado,
      motivo: decision.motivo,
      id_acceso: ins.insertId,
      id_usuario: decision.id_usuario,
      id_reservacion: decision.id_reservacion,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}