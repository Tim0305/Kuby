import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { pool } from "../db.js";

export async function conCubiculoBloqueado<T>(
  id: number,
  ejecutar: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("SELECT id_espacio FROM espacios WHERE id_espacio = ? FOR UPDATE", [id]);
    const resultado = await ejecutar(conn);
    await conn.commit();
    return resultado;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function buscarTarjeta(uid: string, conn: PoolConnection) {
  const compacta = uid.replace(/[:\s-]/g, "");
  const hexadecimal = /^(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{14})$/.test(compacta);
  const condicion = hexadecimal
    ? "UPPER(REPLACE(REPLACE(REPLACE(cr.uid_tarjeta, ':', ''), '-', ''), ' ', '')) = ?"
    : "cr.uid_tarjeta = ?";
  const [filas] = await conn.query<RowDataPacket[]>(
    `SELECT cr.id_usuario, cr.activa, u.estatus
     FROM credenciales_rfid cr LEFT JOIN usuarios u ON u.id_usuario = cr.id_usuario
     WHERE ${condicion} LIMIT 2`,
    [hexadecimal ? compacta.toUpperCase() : uid],
  );
  return filas.length === 1 ? filas[0] : undefined;
}
