import { dispositivoMqtt } from "./mqtt.js";

export async function sincronizarMqtt(): Promise<void> {
  if (!dispositivoMqtt) return;

  try {
    await dispositivoMqtt.sincronizarEstado();
  } catch (error) {
    // La operación en la base ya pudo haberse confirmado; registrar el fallo.
    console.error(
      "MQTT: no se pudo sincronizar el estado del cubículo",
      error instanceof Error ? error.message : error
    );
  }
}