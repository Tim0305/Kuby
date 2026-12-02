import { connect } from "mqtt";
import { pool } from "../db.js";
import { LecturaHumedadDto, LecturaTemperaturaDto } from "../dto/lecturas.dto.js";
import { validarAcceso } from "./accesos.js";
import { actualizarEstadosVencidos } from "./reservaciones.js";
import type { ResultSetHeader, RowDataPacket } from "mysql2";

const TEMAS = {
  telemetria: "telemetria",
  accesoSolicitud: "auth/solicitud",
  accesoRespuesta: "auth/respuesta",
  disponibilidadSolicitud: "disponibilidad/solicitud",
  disponibilidadRespuesta: "disponibilidad/respuesta",
  reservacionSolicitud: "reservacion/solicitud",
  reservacionRespuesta: "reservacion/respuesta",
  niveles: "niveles",
  rgb: "rgb",
  estado: "estado",
  reservado: "reservado",
} as const;

type CredencialActiva = {
  id_usuario: number;
  activa: number | boolean;
  estatus: string | null;
};

function temaPrefijado(prefijo: string, tema: string): string {
  return `${prefijo}/${tema}`;
}

async function encontrarUsuarioRfid(credencial: string): Promise<CredencialActiva | null> {
  const [filas] = await pool.query<RowDataPacket[]>(
    `SELECT cr.id_usuario, cr.activa, u.estatus
     FROM credenciales_rfid cr
     LEFT JOIN usuarios u ON u.id_usuario = cr.id_usuario
     WHERE cr.uid_tarjeta = ?`,
    [credencial]
  );
  return (filas[0] as CredencialActiva | undefined) ?? null;
}

async function obtenerHorasDisponibles(espacio: number, credencial: string): Promise<string> {
  await actualizarEstadosVencidos();
  const [espacios] = await pool.query<RowDataPacket[]>(
    "SELECT estado_espacio FROM espacios WHERE id_espacio = ?",
    [espacio]
  );
  if (!espacios[0] || espacios[0].estado_espacio !== "activo") return "denegado";

  const usuario = await encontrarUsuarioRfid(credencial);
  if (!usuario || !usuario.activa || usuario.estatus !== "activo") return "denegado";

  const inicio = new Date();
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  const [reservaciones] = await pool.query<RowDataPacket[]>(
    `SELECT fecha_hora_inicio, fecha_hora_fin
     FROM reservaciones
     WHERE id_espacio = ?
       AND estado_reservacion IN ('creada', 'activa')
       AND fecha_hora_inicio < ? AND fecha_hora_fin > ?`,
    [espacio, fin, inicio]
  );

  const disponibles: number[] = [];
  for (let horas = 1; horas <= 24 && disponibles.length < 8; horas++) {
    const desde = inicio;
    const hasta = new Date(inicio.getTime() + horas * 60 * 60 * 1000);
    const ocupada = reservaciones.some((r) =>
      new Date(r.fecha_hora_inicio).getTime() < hasta.getTime()
      && new Date(r.fecha_hora_fin).getTime() > desde.getTime()
    );
    if (!ocupada) disponibles.push(horas);
  }
  return disponibles.length ? disponibles.join(" ") : "";
}

async function crearReservacion(espacio: number, credencial: string, horas: number): Promise<"ok" | "denegado" | "error"> {
  await actualizarEstadosVencidos();
  const usuario = await encontrarUsuarioRfid(credencial);
  if (!usuario || !usuario.activa || usuario.estatus !== "activo") return "denegado";

  const [espacios] = await pool.query<RowDataPacket[]>(
    "SELECT estado_espacio FROM espacios WHERE id_espacio = ?",
    [espacio]
  );
  if (!espacios[0] || espacios[0].estado_espacio !== "activo") return "denegado";

  const inicio = new Date();
  const fin = new Date(inicio.getTime() + horas * 60 * 60 * 1000);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [traslapes] = await conn.query<RowDataPacket[]>(
      `SELECT id_reservacion FROM reservaciones
       WHERE id_espacio = ? AND estado_reservacion IN ('creada', 'activa')
         AND fecha_hora_inicio < ? AND fecha_hora_fin > ? LIMIT 1`,
      [espacio, fin, inicio]
    );
    if (traslapes[0]) {
      await conn.rollback();
      return "denegado";
    }
    await conn.query<ResultSetHeader>(
      `INSERT INTO reservaciones (id_usuario, id_espacio, fecha_hora_inicio, fecha_hora_fin)
       VALUES (?, ?, ?, ?)`,
      [usuario.id_usuario, espacio, inicio, fin]
    );
    await conn.commit();
    return "ok";
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

function publicarRespuesta(
  cliente: ReturnType<typeof connect>,
  tema: string,
  respuesta: string
): void {
  cliente.publish(tema, respuesta, (error) => {
    if (error) console.error(`MQTT: no se pudo publicar la respuesta ${tema}`, error.message);
  });
}

function rgbDesdeHex(color: string): [number, number, number] {
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ];
}

function iniciarMqtt() {
  const url = process.env.MQTT_URL;
  if (!url) return;

  let protocolo: string;
  try {
    protocolo = new URL(url).protocol;
  } catch {
    throw new Error("MQTT_URL no es una URL valida");
  }
  const id = process.env.MQTT_DEVICE_ID || "kuby-1";
  const espacio = Number(process.env.MQTT_SPACE_ID || "1");
  const clientId = process.env.MQTT_CLIENT_ID || "kuby-backend";
  const username = process.env.MQTT_USER;
  const password = process.env.MQTT_PASSWORD;
  if (!["mqtt:", "mqtts:", "ws:", "wss:"].includes(protocolo) || !username || !password) {
    throw new Error("Revisa MQTT_URL, MQTT_USER y MQTT_PASSWORD");
  }
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id) || !Number.isSafeInteger(espacio) || espacio < 1) {
    throw new Error("Revisa MQTT_DEVICE_ID y MQTT_SPACE_ID");
  }

  const prefijo = `kuby/${id}`;
  const temas = {
    telemetria: temaPrefijado(prefijo, TEMAS.telemetria),
    accesoSolicitud: temaPrefijado(prefijo, TEMAS.accesoSolicitud),
    disponibilidadSolicitud: temaPrefijado(prefijo, TEMAS.disponibilidadSolicitud),
    reservacionSolicitud: temaPrefijado(prefijo, TEMAS.reservacionSolicitud),
  };
  const cliente = connect(url, {
    clientId,
    username,
    password,
    keepalive: 30,
    connectTimeout: 10_000,
    reconnectPeriod: 5_000,
    queueQoSZero: false,
    resubscribe: true,
  });
  let listo = false;

  async function publicar(tema: string, mensaje: string): Promise<void> {
    if (!listo || !cliente.connected) {
      throw new Error("Broker desconectado");
    }

    await cliente.publishAsync(temaPrefijado(prefijo, tema), mensaje, {
      qos: 1,
    });
  }

  async function publicarPreferencias(
    colorHex: string,
    posicionCortina: number
  ): Promise<void> {
    const [red, green, blue] = rgbDesdeHex(colorHex);

    // Brillo fijo al 100: la intensidad final queda representada en el RGB.
    await publicar(TEMAS.niveles, `100 ${posicionCortina}`);
    await publicar(TEMAS.rgb, `${red} ${green} ${blue}`);
  }

  async function sincronizarEstado(): Promise<void> {
    if (!listo || !cliente.connected) {
      throw new Error("Broker desconectado");
    }

    await actualizarEstadosVencidos();

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT r.id_usuario, r.estado_reservacion,
              p.color_hex, p.posicion_cortina
       FROM reservaciones r
       LEFT JOIN preferencias_confort p ON p.id_usuario = r.id_usuario
       WHERE r.id_espacio = ?
         AND r.estado_reservacion IN ('creada', 'activa')
         AND r.fecha_hora_inicio <= NOW(3)
         AND r.fecha_hora_fin > NOW(3)
       ORDER BY CASE WHEN r.estado_reservacion = 'activa' THEN 0 ELSE 1 END,
                r.fecha_hora_inicio
       LIMIT 1`,
      [espacio]
    );

    const reservacion = rows[0];

    if (reservacion?.estado_reservacion === "activa") {
      // La ESP ignora "reservado" mientras está ocupada: primero liberar,
      // luego publicar el estado ocupado.
      await publicar(TEMAS.reservado, "false");
      await publicar(TEMAS.estado, "ocupado");

      await publicarPreferencias(
        reservacion.color_hex ?? "#FFFFFF",
        Number(reservacion.posicion_cortina ?? 1)
      );
      return;
    }

    if (reservacion?.estado_reservacion === "creada") {
      await publicar(TEMAS.estado, "disponible");
      await publicar(TEMAS.reservado, "true");
      return;
    }

    await publicar(TEMAS.reservado, "false");
    await publicar(TEMAS.estado, "disponible");
  }

  cliente.on("connect", () => {
    cliente.subscribe(Object.values(temas), (error, suscripciones) => {
      listo = !error && !!suscripciones && suscripciones.length === 4
        && suscripciones.every(({ qos }) => qos === 0);
            if (listo) {
        console.log(`MQTT conectado para ${id} (cubículo ${espacio})`);
        void sincronizarEstado().catch((error) => {
          console.error(
            "MQTT: no se pudo sincronizar el cubículo al reconectar",
            error instanceof Error ? error.message : error
          );
        });
      } else {
        console.error("MQTT: no se pudieron suscribir todos los temas");
      }
    });
  });
  cliente.on("close", () => { listo = false; });
  cliente.on("error", (error) => console.error("MQTT:", error.message));
  cliente.on("message", async (tema, datos, paquete) => {
    if (paquete.retain || datos.length > 128) return;

    if (tema === temas.accesoSolicitud) {
      const mensaje = /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64})$/.exec(datos.toString());
      if (!mensaje) return;
      const [, idSolicitud, credencial] = mensaje;
      let resultado = "error";
      try {
        const acceso = await validarAcceso({ id_espacio: espacio, metodo: "rfid", credencial });
        if (acceso) resultado = acceso.acceso ? "ok" : "denegado";
        else console.error("MQTT: el cubículo configurado no existe");
      } catch (error) {
        console.error("MQTT: no se pudo validar el acceso", error instanceof Error ? error.name : "");
      }
      publicarRespuesta(
        cliente,
        `${temaPrefijado(prefijo, TEMAS.accesoRespuesta)}/${idSolicitud}`,
        resultado
      );
      return;
    }

    if (tema === temas.disponibilidadSolicitud) {
      const mensaje = /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64})$/.exec(datos.toString());
      if (!mensaje) return;
      const [, idSolicitud, credencial] = mensaje;
      try {
        const resultado = await obtenerHorasDisponibles(espacio, credencial);
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.disponibilidadRespuesta)}/${idSolicitud}`,
          resultado
        );
      } catch (error) {
        console.error("MQTT: no se pudieron obtener las horas disponibles", error);
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.disponibilidadRespuesta)}/${idSolicitud}`,
          "error"
        );
      }
      return;
    }

    if (tema === temas.reservacionSolicitud) {
      const mensaje = /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64}) ([1-9]|[12][0-4])$/.exec(datos.toString());
      if (!mensaje) return;
      const [, idSolicitud, credencial, horasTexto] = mensaje;
      try {
        const resultado = await crearReservacion(espacio, credencial, Number(horasTexto));
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.reservacionRespuesta)}/${idSolicitud}`,
          resultado
        );
      } catch (error) {
        console.error("MQTT: no se pudo crear la reservacion", error);
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.reservacionRespuesta)}/${idSolicitud}`,
          "error"
        );
      }
      return;
    }

    if (tema !== temas.telemetria) return;
    let lectura: { temperatura?: unknown; humedad?: unknown } | null;
    try {
      lectura = JSON.parse(datos.toString());
    } catch {
      return;
    }
    const temperatura = LecturaTemperaturaDto.safeParse({ id_espacio: espacio, valor: lectura?.temperatura });
    const humedad = LecturaHumedadDto.safeParse({ id_espacio: espacio, valor: lectura?.humedad });
    if (!temperatura.success || !humedad.success) return;

    try {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.execute("INSERT INTO lecturas_temperatura (valor_temperatura, id_espacio) VALUES (?, ?)", [temperatura.data.valor, espacio]);
        await conn.execute("INSERT INTO lecturas_humedad (valor_humedad, id_espacio) VALUES (?, ?)", [humedad.data.valor, espacio]);
        await conn.commit();
      } catch (error) {
        await conn.rollback();
        throw error;
      } finally {
        conn.release();
      }
    } catch (error) {
      console.error("MQTT: no se pudo guardar la telemetría", error);
    }
  });

  return {
    espacio,
    conectado: () => listo && cliente.connected,
    sincronizarEstado,
    async publicarNiveles(luz: number, cortina: number) {
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      await cliente.publishAsync(temaPrefijado(prefijo, TEMAS.niveles), `${luz} ${cortina}`);
    },
    async publicarRgb(red: number, green: number, blue: number) {
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      await cliente.publishAsync(temaPrefijado(prefijo, TEMAS.rgb), `${red} ${green} ${blue}`);
    },
  };
}

export const dispositivoMqtt = iniciarMqtt();
