#pragma once

#include <Arduino.h>
#include "comunicacion/peticiones.h"

// Control de acceso con la tarjeta NFC:
// - Cubiculo reservado: solicitud de acceso al backend -> abrir el seguro.
// - Cubiculo disponible: pedir las horas libres -> el usuario elige en la OLED
//   -> crear la reservacion -> abrir el seguro.

void updateAccess(); // Llamar en loop()
void requestSerialAccess(const String &uid);

// Los llama MQTT (o el monitor serial) cuando llega la respuesta del backend.
void receiveAccessResponse(RequestResult result);
void receiveAvailableHours(const String &value); // "1 2 3", "denegado" o "error"
void receiveReservationResponse(RequestResult result);

// Los llama el menu de la OLED.
void confirmReservation(int hours);
void cancelReservation();
