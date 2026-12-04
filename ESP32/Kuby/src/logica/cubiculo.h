#pragma once

#include "Kuby.h"

// -----------------------------------------------------------------------------
// Acciones del cubiculo: aqui esta la logica que junta los modulos (seguro,
// buzzer, OLED, tira LED, cortina) y cambia el estado en "kuby".
//
// Quien detecta que algo paso solo llama una de estas funciones:
//   comandos.cpp -> comandos de MQTT y del monitor serial
//   acceso.cpp   -> tarjeta NFC, reservacion en la OLED y respuestas del backend
//   voz.cpp      -> comandos de voz
// -----------------------------------------------------------------------------

// Estado
// "estado disponible/reservado/ocupado". RESERVED cierra el seguro y se ignora
// si el cubiculo esta ocupado (alguien esta dentro).
void setCubicleStatus(KubyStatus status);

// Entrada del usuario. Si screenMessage no es nullptr, tambien se muestra en la OLED.
void letUserIn(const char *screenMessage = nullptr);                      // Pitido, abre el seguro y OCCUPIED
void rejectUser(const char *reason, const char *screenMessage = nullptr); // Dos pitidos

// Luz y cortina
void setLightColor(int red, int green, int blue); // 0-255 cada canal
void setLightBrightness(int percent);             // 0-100 %
void setCurtainLevel(int percent);                // 0 % cerrada, 100 % abierta

// Temperatura: no hay actuador de clima, solo se guarda el valor y se avisa
// por serial cuando cambia respecto al ultimo recibido.
void setTargetTemperature(int celsius);
