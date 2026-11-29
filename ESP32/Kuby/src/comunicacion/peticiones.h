#pragma once

#include <Arduino.h>

// -----------------------------------------------------------------------------
// Todas las peticiones al backend.
// get...Request:  pide datos al backend.
// send...Request: envia datos al backend.
//
// POR AHORA las respuestas estan escritas a mano (hardcoded) para probar en
// local. Despues se cambia el cuerpo de cada funcion por la logica de MQTT.
// -----------------------------------------------------------------------------

// Resultado de una peticion.
enum class RequestResult
{
    APPROVED,     // "true" / "ok"
    DENIED,       // "false" / "denegado" (o cualquier otro texto)
    SERVER_ERROR, // "error": el backend fallo
};

// Convierte el texto que responde el backend en un RequestResult.
RequestResult parseRequestResult(const String &value);

// Cada peticion devuelve false si no se pudo enviar. La respuesta llega a
// acceso.cpp con receiveAccessResponse(), receiveAvailableHours() o
// receiveReservationResponse().
bool getAccessRequest(const String &uid);                  // Cubiculo reservado: puede entrar?
bool getAvailableHoursRequest(const String &uid);          // Horas libres desde ahora
bool sendReservationRequest(const String &uid, int hours); // Crear la reservacion

// Telemetria: temperatura y humedad.
void sendReadingRequest(float temperature, float humidity);
