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
void setCubicleStatus(KubyStatus status); // "estado disponible" / "estado ocupado"
void setReserved(bool reserved);          // "reservado true/false". true cierra el seguro

// Entrada del usuario
void letUserIn(); // Pitido, abre el seguro, OCCUPIED y "Cubiculo abierto" en la OLED
// Dos pitidos. Si screenMessage no es nullptr, tambien lo muestra en la OLED.
void rejectUser(const char *reason, const char *screenMessage = nullptr);

// Luz y cortina
void setLightColor(int red, int green, int blue); // 0-255 cada canal
void setLightBrightness(int percent);             // 0-100 %
void setCurtainLevel(int percent);                // 0 % cerrada, 100 % abierta
