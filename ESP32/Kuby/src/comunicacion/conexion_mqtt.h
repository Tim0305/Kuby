#pragma once

#include <Arduino.h>

// Conexion Wi-Fi y MQTT (las peticiones al backend estan en peticiones.h). Si no hay Wi-Fi configurado, el resto del cubiculo
// sigue funcionando sin red.

void initMqtt();
void updateMqtt(); // Llamar en loop(): reconecta y recibe mensajes

bool isMqttConnected();
bool isTimeToSendReading(); // true cuando toca enviar la telemetria
void publishReading(float temperature, float humidity);

// Publica en "kuby/<id>/<topicName>". Devuelve false si MQTT esta desconectado.
bool publishMessage(const char *topicName, const String &message);
