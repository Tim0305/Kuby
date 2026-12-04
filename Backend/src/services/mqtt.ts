import { connect } from "mqtt";
import { pool } from "../db.js";
import {
  LecturaHumedadDto,
  LecturaTemperaturaDto,
} from "../dto/lecturas.dto.js";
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
  estadoSolicitud: "estado/solicitud",
  estado: "estado",
  puerta: "puerta",
  niveles: "niveles", // "<r> <g> <b> <brillo> <cortina>"
} as const;

type CredencialActiva = {
  id_usuario: number;
  activa: number | boolean;
  estatus: string | null;
};

type PreferenciasConfort = {
  color_hex: string;
  intensidad_luz: number;
  posicion_cortina: number;
  temperatura: number;
};

const PREFERENCIAS_DEFAULT: PreferenciasConfort = {
  color_hex: "#FFFFFF",
  intensidad_luz: 70,
  posicion_cortina: 0,
  temperatura: 24,
};

function temaPrefijado(prefijo: string, tema: string): string {
  return `${prefijo}/${tema}`;
}

function hexARgbMqtt(colorHex: string): string {
  const limpio = colorHex.replace("#", "");
  const r = Number.parseInt(limpio.slice(0, 2), 16);
  const g = Number.parseInt(limpio.slice(2, 4), 16);
  const b = Number.parseInt(limpio.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

// Payload del topico "niveles": "<r> <g> <b> <brillo> <cortina> <temperatura>".
function nivelesMqtt(niveles: PreferenciasConfort): string {
  return `${hexARgbMqtt(niveles.color_hex)} ${niveles.intensidad_luz} ${niveles.posicion_cortina} ${niveles.temperatura}`;
}

// Lee el color, brillo, cortina y temperatura guardados del espacio (para publicar los 6 valores).
async function obtenerNivelesEspacio(
  idEspacio: number,
): Promise<PreferenciasConfort> {
  const [filas] = await pool.query<RowDataPacket[]>(
    "SELECT color_hex, intensidad_luz, posicion_cortina, temperatura FROM espacios WHERE id_espacio = ?",
    [idEspacio],
  );
  const fila = filas[0];
  return {
    color_hex: fila?.color_hex ?? PREFERENCIAS_DEFAULT.color_hex,
    intensidad_luz: Number(fila?.intensidad_luz ?? PREFERENCIAS_DEFAULT.intensidad_luz),
    posicion_cortina: Number(fila?.posicion_cortina ?? PREFERENCIAS_DEFAULT.posicion_cortina),
    temperatura: Number(fila?.temperatura ?? PREFERENCIAS_DEFAULT.temperatura),
  };
}

async function resolverDeviceId(
  idEspacio: number,
  fallbackId: string,
  fallbackEspacio: number,
): Promise<string | null> {
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT mqtt_device_id FROM dispositivos_mqtt WHERE id_espacio = ? AND activo = TRUE LIMIT 1",
    [idEspacio],
  );
  if (rows[0]?.mqtt_device_id) {
    return rows[0].mqtt_device_id as string;
  }
  if (idEspacio === fallbackEspacio) {
    return fallbackId;
  }
  return null;
}

async function obtenerPreferenciasUsuario(
  idUsuario: number,
): Promise<PreferenciasConfort> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT color_hex, intensidad_luz, posicion_cortina, temperatura
     FROM preferencias_confort
     WHERE id_usuario = ?
     LIMIT 1`,
    [idUsuario],
  );
  if (!rows[0]) return { ...PREFERENCIAS_DEFAULT };
  return {
    color_hex: String(rows[0].color_hex ?? PREFERENCIAS_DEFAULT.color_hex),
    intensidad_luz: Number(
      rows[0].intensidad_luz ?? PREFERENCIAS_DEFAULT.intensidad_luz,
    ),
    posicion_cortina: Number(
      rows[0].posicion_cortina ?? PREFERENCIAS_DEFAULT.posicion_cortina,
    ),
    temperatura: Number(rows[0].temperatura ?? PREFERENCIAS_DEFAULT.temperatura),
  };
}

async function encontrarUsuarioRfid(
  credencial: string,
): Promise<CredencialActiva | null> {
  const [filas] = await pool.query<RowDataPacket[]>(
    `SELECT cr.id_usuario, cr.activa, u.estatus
     FROM credenciales_rfid cr
     LEFT JOIN usuarios u ON u.id_usuario = cr.id_usuario
     WHERE cr.uid_tarjeta = ?`,
    [credencial],
  );
  return (filas[0] as CredencialActiva | undefined) ?? null;
}

async function obtenerHorasDisponibles(
  espacio: number,
  credencial: string,
): Promise<string> {
  await actualizarEstadosVencidos();
  const [espacios] = await pool.query<RowDataPacket[]>(
    "SELECT estado_espacio FROM espacios WHERE id_espacio = ?",
    [espacio],
  );
  if (!espacios[0] || espacios[0].estado_espacio !== "activo")
    return "denegado";

  const usuario = await encontrarUsuarioRfid(credencial);
  if (!usuario || !usuario.activa || usuario.estatus !== "activo")
    return "denegado";

  const inicio = new Date();
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  const [reservaciones] = await pool.query<RowDataPacket[]>(
    `SELECT fecha_hora_inicio, fecha_hora_fin
     FROM reservaciones
     WHERE id_espacio = ?
       AND estado_reservacion IN ('creada', 'activa')
       AND fecha_hora_inicio < ? AND fecha_hora_fin > ?`,
    [espacio, fin, inicio],
  );

  const disponibles: number[] = [];
  for (let horas = 1; horas <= 24 && disponibles.length < 8; horas++) {
    const desde = inicio;
    const hasta = new Date(inicio.getTime() + horas * 60 * 60 * 1000);
    const ocupada = reservaciones.some(
      (r) =>
        new Date(r.fecha_hora_inicio).getTime() < hasta.getTime() &&
        new Date(r.fecha_hora_fin).getTime() > desde.getTime(),
    );
    if (!ocupada) disponibles.push(horas);
  }
  return disponibles.length ? disponibles.join(" ") : "";
}

async function crearReservacion(
  espacio: number,
  credencial: string,
  horas: number,
): Promise<"ok" | "denegado" | "error"> {
  await actualizarEstadosVencidos();
  const usuario = await encontrarUsuarioRfid(credencial);
  if (!usuario || !usuario.activa || usuario.estatus !== "activo")
    return "denegado";

  const [espacios] = await pool.query<RowDataPacket[]>(
    "SELECT estado_espacio FROM espacios WHERE id_espacio = ?",
    [espacio],
  );
  if (!espacios[0] || espacios[0].estado_espacio !== "activo")
    return "denegado";

  const inicio = new Date();
  const fin = new Date(inicio.getTime() + horas * 60 * 60 * 1000);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [traslapes] = await conn.query<RowDataPacket[]>(
      `SELECT id_reservacion FROM reservaciones
       WHERE id_espacio = ? AND estado_reservacion IN ('creada', 'activa')
         AND fecha_hora_inicio < ? AND fecha_hora_fin > ? LIMIT 1`,
      [espacio, fin, inicio],
    );
    if (traslapes[0]) {
      await conn.rollback();
      return "denegado";
    }
    // El usuario reserva estando frente al cubiculo y la ESP32 abre el seguro
    // al recibir "ok": la reservacion nace ya con check-in (activa).
    const [insertada] = await conn.query<ResultSetHeader>(
      `INSERT INTO reservaciones
         (id_usuario, id_espacio, fecha_hora_inicio, fecha_hora_fin, estado_reservacion, check_in_en)
       VALUES (?, ?, ?, ?, 'activa', NOW(3))`,
      [usuario.id_usuario, espacio, inicio, fin],
    );
    await conn.query(
      `INSERT INTO historial_accesos (resultado, metodo_utilizado, id_espacio, id_usuario, id_reservacion)
       VALUES ('permitido', 'rfid', ?, ?, ?)`,
      [espacio, usuario.id_usuario, insertada.insertId],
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
  respuesta: string,
): void {
  console.log("MQTT publish", { tema, valor: respuesta });
  cliente.publish(tema, respuesta, (error) => {
    if (error)
      console.error(
        `MQTT: no se pudo publicar la respuesta ${tema}`,
        error.message,
      );
  });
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
  const username = process.env.MQTT_USER;
  const password = process.env.MQTT_PASSWORD;
  if (
    !["mqtt:", "mqtts:", "ws:", "wss:"].includes(protocolo) ||
    !username ||
    !password
  ) {
    throw new Error("Revisa MQTT_URL, MQTT_USER y MQTT_PASSWORD");
  }
  if (
    !/^[a-zA-Z0-9_-]{1,32}$/.test(id) ||
    !Number.isSafeInteger(espacio) ||
    espacio < 1
  ) {
    throw new Error("Revisa MQTT_DEVICE_ID y MQTT_SPACE_ID");
  }

  const prefijo = `kuby/${id}`;
  const temas = {
    telemetria: temaPrefijado(prefijo, TEMAS.telemetria),
    accesoSolicitud: temaPrefijado(prefijo, TEMAS.accesoSolicitud),
    disponibilidadSolicitud: temaPrefijado(
      prefijo,
      TEMAS.disponibilidadSolicitud,
    ),
    reservacionSolicitud: temaPrefijado(prefijo, TEMAS.reservacionSolicitud),
    estadoSolicitud: temaPrefijado(prefijo, TEMAS.estadoSolicitud),
  };
  const cliente = connect(url, {
    clientId: username,
    username,
    password,
    keepalive: 30,
    connectTimeout: 10_000,
    reconnectPeriod: 5_000,
    queueQoSZero: false,
    resubscribe: true,
  });
  let listo = false;
  const estadosPublicados = new Map<number, string>();
  const sincronizandoEspacios = new Set<number>();
  const publicar = (tema: string, valor: string) => {
    console.log("MQTT publish", { tema, valor });
    return cliente.publishAsync(tema, valor);
  };

  async function aplicarConfortEnDispositivo(
    idEspacio: number,
    deviceId: string,
    prefs: PreferenciasConfort,
  ): Promise<void> {
    await pool.query(
      `UPDATE espacios
       SET color_hex = ?, intensidad_luz = ?, posicion_cortina = ?, temperatura = ?
       WHERE id_espacio = ?`,
      [prefs.color_hex, prefs.intensidad_luz, prefs.posicion_cortina, prefs.temperatura, idEspacio],
    );

    await publicar(
      temaPrefijado(`kuby/${deviceId}`, TEMAS.niveles),
      nivelesMqtt(prefs),
    );
  }

  async function sincronizarCubiculo(
    idEspacio: number,
    forzar = false,
  ): Promise<boolean> {
    if (!listo || !cliente.connected) return false;
    if (sincronizandoEspacios.has(idEspacio)) return false;
    sincronizandoEspacios.add(idEspacio);

    try {
      const deviceId = await resolverDeviceId(idEspacio, id, espacio);
      if (!deviceId) return false;

      await actualizarEstadosVencidos();

      const [filas] = await pool.query<RowDataPacket[]>(
        `SELECT r.id_reservacion, r.id_usuario, r.estado_reservacion
         FROM reservaciones r
         JOIN configuracion_check_in c ON c.id = 1
         WHERE r.id_espacio = ?
           AND r.estado_reservacion IN ('creada', 'activa')
           AND TIMESTAMPADD(MINUTE, -c.minutos_antes, r.fecha_hora_inicio) <= NOW(3)
           AND r.fecha_hora_fin > NOW(3)
         ORDER BY (r.estado_reservacion = 'activa') DESC, r.fecha_hora_inicio ASC
         LIMIT 1`,
        [idEspacio],
      );

      const actual = filas[0];
      const claveNueva = actual
        ? `${actual.estado_reservacion === "activa" ? "ocupado" : "reservado"}:${actual.id_reservacion}:${actual.id_usuario}`
        : "disponible";
      const claveAnterior = estadosPublicados.get(idEspacio);

      if (!forzar && claveNueva === claveAnterior) {
        return true;
      }

      const base = `kuby/${deviceId}`;

      if (!actual) {
        await publicar(temaPrefijado(base, TEMAS.estado), "disponible");
        if (claveAnterior && claveAnterior !== "disponible") {
          await aplicarConfortEnDispositivo(
            idEspacio,
            deviceId,
            PREFERENCIAS_DEFAULT,
          );
        }
        estadosPublicados.set(idEspacio, "disponible");
        return true;
      }

      const esOcupado = actual.estado_reservacion === "activa";
      await publicar(
        temaPrefijado(base, TEMAS.estado),
        esOcupado ? "ocupado" : "reservado",
      );

      const prefs = await obtenerPreferenciasUsuario(Number(actual.id_usuario));
      await aplicarConfortEnDispositivo(idEspacio, deviceId, prefs);

      estadosPublicados.set(idEspacio, claveNueva);
      return true;
    } catch (error) {
      console.error(
        `MQTT: no se pudo sincronizar el cubículo ${idEspacio}`,
        error,
      );
      return false;
    } finally {
      sincronizandoEspacios.delete(idEspacio);
    }
  }

  async function sincronizarTodosLosCubiculos(forzar = false): Promise<void> {
    if (!listo || !cliente.connected) return;
    try {
      const [dispositivos] = await pool.query<RowDataPacket[]>(
        "SELECT id_espacio FROM dispositivos_mqtt WHERE activo = TRUE",
      );
      const ids = new Set<number>(
        dispositivos.map((d) => Number(d.id_espacio)),
      );
      ids.add(espacio);
      for (const idEsp of ids) {
        await sincronizarCubiculo(idEsp, forzar);
      }
    } catch (error) {
      console.error("MQTT: error en sincronización periódica", error);
    }
  }

  cliente.on("connect", () => {
    const listaTemas = Object.values(temas);
    console.log("MQTT subscribe", { temas: listaTemas });
    cliente.subscribe(listaTemas, (error, suscripciones) => {
      listo =
        !error &&
        !!suscripciones &&
        suscripciones.length === listaTemas.length &&
        suscripciones.every(({ qos }) => qos === 0);
      if (listo) {
        console.log(`MQTT conectado para ${id} (cubículo ${espacio})`);
        void sincronizarTodosLosCubiculos(true);
      } else {
        console.error("MQTT: no se pudieron suscribir todos los temas");
      }
    });
  });
  cliente.on("close", () => {
    listo = false;
  });
  cliente.on("error", (error) => console.error("MQTT:", error.message));

  // Revisa cada 10 segundos si alguna reservación inició, venció o se liberó
  setInterval(() => {
    void sincronizarTodosLosCubiculos(false);
  }, 10_000).unref();

  cliente.on("message", async (tema, datos, paquete) => {
    const valor = datos.toString();
    const credencialEnSolicitud =
      tema === temas.accesoSolicitud ||
      tema === temas.disponibilidadSolicitud ||
      tema === temas.reservacionSolicitud;
    const partes = valor.split(" ");
    if (credencialEnSolicitud && partes.length > 1) {
      partes[1] = "[redacted]";
    }
    console.log("MQTT request", { tema, valor: partes.join(" ") });
    if (paquete.retain || datos.length > 128) return;

    if (tema === temas.estadoSolicitud) {
      await sincronizarCubiculo(espacio, true);
      return;
    }

    if (tema === temas.accesoSolicitud) {
      const mensaje = /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64})$/.exec(
        datos.toString(),
      );
      if (!mensaje) return;
      const [, idSolicitud, credencial] = mensaje;
      let resultado = "error";
      let permitido = false;
      try {
        const acceso = await validarAcceso({
          id_espacio: espacio,
          metodo: "rfid",
          credencial,
        });
        if (acceso) {
          permitido = acceso.acceso;
          resultado = acceso.acceso ? "ok" : "denegado";
        } else {
          console.error("MQTT: el cubículo configurado no existe");
        }
      } catch (error) {
        console.error(
          "MQTT: no se pudo validar el acceso",
          error instanceof Error ? error.name : "",
        );
      }
      publicarRespuesta(
        cliente,
        `${temaPrefijado(prefijo, TEMAS.accesoRespuesta)}/${idSolicitud}`,
        resultado,
      );
      if (permitido) {
        await sincronizarCubiculo(espacio, true);
      }
      return;
    }

    if (tema === temas.disponibilidadSolicitud) {
      const mensaje = /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64})$/.exec(
        datos.toString(),
      );
      if (!mensaje) return;
      const [, idSolicitud, credencial] = mensaje;
      try {
        const resultado = await obtenerHorasDisponibles(espacio, credencial);
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.disponibilidadRespuesta)}/${idSolicitud}`,
          resultado,
        );
      } catch (error) {
        console.error(
          "MQTT: no se pudieron obtener las horas disponibles",
          error,
        );
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.disponibilidadRespuesta)}/${idSolicitud}`,
          "error",
        );
      }
      return;
    }

    if (tema === temas.reservacionSolicitud) {
      const mensaje =
        /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64}) ([1-9]|[12][0-4])$/.exec(
          datos.toString(),
        );
      if (!mensaje) return;
      const [, idSolicitud, credencial, horasTexto] = mensaje;
      try {
        const resultado = await crearReservacion(
          espacio,
          credencial,
          Number(horasTexto),
        );
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.reservacionRespuesta)}/${idSolicitud}`,
          resultado,
        );
        if (resultado === "ok") {
          await sincronizarCubiculo(espacio, true);
        }
      } catch (error) {
        console.error("MQTT: no se pudo crear la reservacion", error);
        publicarRespuesta(
          cliente,
          `${temaPrefijado(prefijo, TEMAS.reservacionRespuesta)}/${idSolicitud}`,
          "error",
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
    const temperatura = LecturaTemperaturaDto.safeParse({
      id_espacio: espacio,
      valor: lectura?.temperatura,
    });
    const humedad = LecturaHumedadDto.safeParse({
      id_espacio: espacio,
      valor: lectura?.humedad,
    });
    if (!temperatura.success || !humedad.success) return;

    try {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        await conn.execute(
          "INSERT INTO lecturas_temperatura (valor_temperatura, id_espacio) VALUES (?, ?)",
          [temperatura.data.valor, espacio],
        );
        await conn.execute(
          "INSERT INTO lecturas_humedad (valor_humedad, id_espacio) VALUES (?, ?)",
          [humedad.data.valor, espacio],
        );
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
    sincronizarCubiculo,
    sincronizarTodosLosCubiculos,
    async publicarNiveles(
      idEspacio: number,
      luz: number,
      cortina: number,
    ): Promise<boolean> {
      const deviceId = await resolverDeviceId(idEspacio, id, espacio);
      if (!deviceId) return false;
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      const actuales = await obtenerNivelesEspacio(idEspacio);
      await publicar(
        temaPrefijado(`kuby/${deviceId}`, TEMAS.niveles),
        nivelesMqtt({ ...actuales, intensidad_luz: luz, posicion_cortina: cortina }),
      );
      return true;
    },
    async publicarRgb(idEspacio: number, colorHex: string): Promise<boolean> {
      const deviceId = await resolverDeviceId(idEspacio, id, espacio);
      if (!deviceId) return false;
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      const actuales = await obtenerNivelesEspacio(idEspacio);
      await publicar(
        temaPrefijado(`kuby/${deviceId}`, TEMAS.niveles),
        nivelesMqtt({ ...actuales, color_hex: colorHex }),
      );
      return true;
    },

    // Solo para pruebas (/api/test): publica el estado sin tocar la base de datos.
    async publicarEstado(
      idEspacio: number,
      estado: "disponible" | "ocupado" | "reservado",
    ): Promise<boolean> {
      const deviceId = await resolverDeviceId(idEspacio, id, espacio);
      if (!deviceId) return false;
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      await publicar(temaPrefijado(`kuby/${deviceId}`, TEMAS.estado), estado);
      return true;
    },

    // Solo para pruebas (/api/test): publica los 6 niveles sin tocar la base de datos.
    async publicarNivelesCompletos(
      idEspacio: number,
      colorHex: string,
      luz: number,
      cortina: number,
      temperatura: number,
    ): Promise<boolean> {
      const deviceId = await resolverDeviceId(idEspacio, id, espacio);
      if (!deviceId) return false;
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      await publicar(
        temaPrefijado(`kuby/${deviceId}`, TEMAS.niveles),
        nivelesMqtt({
          color_hex: colorHex,
          intensidad_luz: luz,
          posicion_cortina: cortina,
          temperatura,
        }),
      );
      return true;
    },

    async publicarApertura(idEspacio: number): Promise<boolean> {
      const deviceId = await resolverDeviceId(idEspacio, id, espacio);
      if (!deviceId) return false;
      if (!listo || !cliente.connected) throw new Error("Broker desconectado");
      await publicar(
        temaPrefijado(`kuby/${deviceId}`, TEMAS.puerta),
        "abrir",
      );
      return true;
    },
  };
}

export const dispositivoMqtt = iniciarMqtt();