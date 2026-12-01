import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { actualizarEstadosVencidos } from "./reservaciones.js";
import { buscarTarjeta, conCubiculoBloqueado } from "./cubiculo.js";

export async function consultarHoras(id: number, uid: string): Promise<string> {
  await actualizarEstadosVencidos();
  return conCubiculoBloqueado(id, async (conn) => {
    const tarjeta = await buscarTarjeta(uid, conn);
    if (!tarjeta?.activa || tarjeta.estatus !== "activo" || !tarjeta.id_usuario) return "denegado";
    const [espacios] = await conn.query<RowDataPacket[]>(
      "SELECT estado_espacio FROM espacios WHERE id_espacio = ?", [id],
    );
    if (espacios[0]?.estado_espacio !== "activo") return "denegado";

    const ahora = new Date();
    const [reservas] = await conn.query<RowDataPacket[]>(
      `SELECT fecha_hora_inicio FROM reservaciones
       WHERE id_espacio = ? AND estado_reservacion IN ('creada','activa')
         AND fecha_hora_fin > ? ORDER BY fecha_hora_inicio LIMIT 1`,
      [id, ahora],
    );
    const inicioSiguiente = reservas[0] ? new Date(reservas[0].fecha_hora_inicio).getTime() : Infinity;
    return [1, 2, 3].filter(horas => ahora.getTime() + horas * 3600000 <= inicioSiguiente).join(" ");
  });
}

export async function reservarDesdeNodo(id: number, uid: string, horas: number): Promise<string> {
  if (!Number.isInteger(horas) || horas < 1 || horas > 3) return "denegado";
  await actualizarEstadosVencidos();
  return conCubiculoBloqueado(id, async (conn) => {
    const tarjeta = await buscarTarjeta(uid, conn);
    if (!tarjeta?.activa || tarjeta.estatus !== "activo" || !tarjeta.id_usuario) return "denegado";
    const [espacios] = await conn.query<RowDataPacket[]>(
      "SELECT estado_espacio FROM espacios WHERE id_espacio = ?", [id],
    );
    if (espacios[0]?.estado_espacio !== "activo") return "denegado";
    const inicio = new Date();
    const fin = new Date(inicio.getTime() + horas * 3600000);
    const [empalmes] = await conn.query<RowDataPacket[]>(
      `SELECT id_reservacion FROM reservaciones
       WHERE id_espacio = ? AND estado_reservacion IN ('creada','activa')
         AND fecha_hora_inicio < ? AND fecha_hora_fin > ? LIMIT 1`,
      [id, fin, inicio],
    );
    if (empalmes.length) return "denegado";
    const [reserva] = await conn.execute<ResultSetHeader>(
      `INSERT INTO reservaciones (id_usuario,id_espacio,fecha_hora_inicio,fecha_hora_fin,estado_reservacion)
       VALUES (?,?,?,?,'activa')`,
      [tarjeta.id_usuario, id, inicio, fin],
    );
    await conn.execute(
      `INSERT INTO historial_accesos
       (resultado,metodo_utilizado,id_espacio,id_usuario,id_reservacion)
       VALUES ('permitido','rfid',?,?,?)`,
      [id, tarjeta.id_usuario, reserva.insertId],
    );
    return "ok";
  });
}
