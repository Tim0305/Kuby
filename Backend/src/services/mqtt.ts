import { connect } from "mqtt";
import { pool } from "../db.js";
import { LecturaHumedadDto, LecturaTemperaturaDto } from "../dto/lecturas.dto.js";
import { validarAcceso } from "./accesos.js";
import type { RowDataPacket } from "mysql2";
import { actualizarEstadosVencidos } from "./reservaciones.js";
import { consultarHoras, reservarDesdeNodo } from "./reservas_nodo.js";
import crypto from "node:crypto";

function iniciarMqtt() {
  const url = process.env.MQTT_URL;
  if (!url) return;

  const protocolo = new URL(url).protocol;
  const id = process.env.MQTT_DEVICE_ID || "kuby-1";
  const espacio = Number(process.env.MQTT_SPACE_ID || "1");
  const username = process.env.MQTT_USER;
  const password = process.env.MQTT_PASSWORD;
  if (!["mqtt:", "mqtts:"].includes(protocolo) || !username || !password) {
    throw new Error("Revisa MQTT_URL, MQTT_USER y MQTT_PASSWORD");
  }
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id) || !Number.isSafeInteger(espacio) || espacio < 1) {
    throw new Error("Revisa MQTT_DEVICE_ID y MQTT_SPACE_ID");
  }

  const prefijo = `kuby/${id}`;
  const telemetria = `${prefijo}/telemetria`;
  const solicitud = `${prefijo}/auth/solicitud`;
  const horas = `${prefijo}/disponibilidad/solicitud`;
  const reserva = `${prefijo}/reservacion/solicitud`;
  const estadoSolicitado = `${prefijo}/estado/solicitud`;
  const confirmacionSeguro = `${prefijo}/seguro/confirmacion`;
  const suscripciones = [telemetria, solicitud, horas, reserva, estadoSolicitado, confirmacionSeguro];
  const cliente = connect(url, { username, password, queueQoSZero: false, resubscribe: false });
  let listo = false;
  let estadoAnterior = "";
  let sincronizando = false;
  const respuestas = new Map<string, { mensaje: string; resultado: Promise<string>; vence: number }>();
  const aperturasPendientes = new Map< string, { resolve: (resultado: "ok" | "error") => void; timer: NodeJS.Timeout; }>();


  async function sincronizarEstado(forzar = false) {
    if (!listo || !cliente.connected || sincronizando) return;
    sincronizando = true;
    try {
      await actualizarEstadosVencidos();
      const [filas] = await pool.query<RowDataPacket[]>(
        `SELECT estado_reservacion FROM reservaciones
         WHERE id_espacio = ? AND estado_reservacion IN ('creada','activa')
           AND fecha_hora_inicio <= ? AND fecha_hora_fin > ?
         ORDER BY estado_reservacion = 'activa' DESC LIMIT 1`,
        [espacio, new Date(), new Date()],
      );
      const estado = filas[0]?.estado_reservacion ?? "disponible";
      if (!forzar && estado === estadoAnterior) return;
      if (estado === "creada") {
        await cliente.publishAsync(`${prefijo}/estado`, "disponible");
        await cliente.publishAsync(`${prefijo}/reservado`, "true");
      } else {
        await cliente.publishAsync(`${prefijo}/estado`, estado === "activa" ? "ocupado" : "disponible");
        await cliente.publishAsync(`${prefijo}/reservado`, "false");
      }
      estadoAnterior = estado;
    } catch (error) {
      console.error("MQTT: no se pudo sincronizar el cubículo", error);
    } finally {
      sincronizando = false;
    }
  }

  cliente.on("connect", () => {
    cliente.subscribe(suscripciones, (error, temas) => {
      listo = !error && !!temas && temas.length === suscripciones.length && temas.every(({ qos }) => qos === 0);
      if (listo) {
        console.log(`MQTT conectado para ${id} (cubículo ${espacio})`);
        void sincronizarEstado(true);
      }
      else console.error("MQTT: no se pudo suscribir a telemetría y solicitudes RFID");
    });
  });
  cliente.on("close", () => { listo = false; });
  cliente.on("error", (error) => console.error("MQTT:", error.message));
  setInterval(() => { void sincronizarEstado(); }, 5000).unref();
  cliente.on("message", async (tema, datos, paquete) => {
    if (paquete.retain || datos.length > 128) return;

    if (tema === estadoSolicitado) {
      await sincronizarEstado(true);
      return;
    }
    if ([solicitud, horas, reserva].includes(tema)) {
      const mensaje = /^([a-f0-9]{16}) ([A-Za-z0-9._:-]{1,64})(?: ([1-3]))?$/.exec(datos.toString());
      if (!mensaje) return;
      const [, idSolicitud, credencial, duracion] = mensaje;
      if ((tema === reserva) !== !!duracion) return;
      const clave = `${tema}/${idSolicitud}`;
      const texto = datos.toString();
      for (const [key, valor] of respuestas) {
        if (valor.vence < Date.now()) respuestas.delete(key);
      }
      if (!respuestas.has(clave)) {
        const resultado = (async () => {
          if (tema === horas) return consultarHoras(espacio, credencial);
          if (tema === reserva) return reservarDesdeNodo(espacio, credencial, Number(duracion));
          const acceso = await validarAcceso({ id_espacio: espacio, metodo: "rfid", credencial });
          return acceso ? (acceso.acceso ? "ok" : "denegado") : "error";
        })().catch(error => {
          console.error("MQTT: no se pudo atender la solicitud", error);
          return "error";
        });
        respuestas.set(clave, { mensaje: texto, resultado, vence: Date.now() + 60000 });
        if (respuestas.size > 500) respuestas.delete(respuestas.keys().next().value!);
      }
      const respuesta = respuestas.get(clave)!;
      let resultado = "error";
      if (respuesta.mensaje === texto) resultado = await respuesta.resultado;
      const tipo = tema === horas ? "disponibilidad" : tema === reserva ? "reservacion" : "auth";
      cliente.publish(`${prefijo}/${tipo}/respuesta/${idSolicitud}`, resultado, (error) => {
        if (error) console.error("MQTT: no se pudo responder al ESP32");
      });
      await sincronizarEstado();
      return;
    }

    // <--- AQUÍ SE AGREGÓ EL BLOQUE DE CONFIRMACIÓN DE SEGURO --->
    if (tema === confirmacionSeguro) {
      const mensaje = /^([0-9a-f-]{36}) (ok|error)$/.exec(
        datos.toString()
      );

      if (!mensaje) return;

      const [, id, resultado] = mensaje;
      const pendiente = aperturasPendientes.get(id);

      if (!pendiente) return;

      clearTimeout(pendiente.timer);
      aperturasPendientes.delete(id);

      pendiente.resolve(resultado as "ok" | "error");
      return;
    }
    // <--- FIN DEL BLOQUE AGREGADO --->

    if (tema !== telemetria) return;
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

    async publicarNiveles(luz: number, cortina: number) {
      if (!listo || !cliente.connected) {
        throw new Error("Broker desconectado");
      }

      await cliente.publishAsync(
        `${prefijo}/niveles`,
        `${luz} ${cortina}`
      );
    },

    async abrirPuerta(): Promise<void> {
    if (!listo || !cliente.connected) {
      throw new Error("Broker desconectado");
    }

    const id = crypto.randomUUID();

    const resultado = new Promise<"ok" | "error">(
      async (resolve, reject) => {
        const timer = setTimeout(() => {
          aperturasPendientes.delete(id);
          reject(new Error("El ESP32 no confirmó la apertura"));
        }, 5000);

        aperturasPendientes.set(id, { resolve, timer });

        try {
          await cliente.publishAsync(
            `${prefijo}/seguro/abrir`,
            id,
            { qos: 1, retain: false }
          );
        } catch (error) {
          clearTimeout(timer);
          aperturasPendientes.delete(id);
          reject(error);
        }
    }
  );

  const confirmacion = await resultado;

  if (confirmacion !== "ok") {
    throw new Error("El ESP32 reportó un error al abrir el seguro");
  }
}
  };
}

export const dispositivoMqtt = iniciarMqtt();