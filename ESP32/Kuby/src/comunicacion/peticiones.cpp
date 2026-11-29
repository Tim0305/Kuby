#include "peticiones.h"
#include "conexion_mqtt.h"
#include "config.h"
#include "logica/acceso.h"
#include "topicos_mqtt.h"

// Tipo de peticion. Solo hay una a la vez (acceso.cpp lo asegura).
enum RequestKind
{
    REQUEST_ACCESS,      // auth/solicitud
    REQUEST_HOURS,       // disponibilidad/solicitud
    REQUEST_RESERVATION, // reservacion/solicitud
};

static RequestKind pendingKind = REQUEST_ACCESS;
static bool waiting = false; // Hay una peticion esperando respuesta

// =============================================================================
// Respuestas simuladas (USE_FAKE_BACKEND = true)
// =============================================================================

// Tarjetas para probar los otros casos. Cambialas por el UID de una tarjeta
// real (el monitor serial lo imprime al leerla).
static const char FAKE_DENIED_CARD[] = "00000000"; // Responde "denegado"
static const char FAKE_ERROR_CARD[] = "11111111";  // Responde "error"

// Horas que el backend falso dice que estan libres.
static const char FAKE_AVAILABLE_HOURS[] = "1 2 3";

static String fakeUid;               // Tarjeta de la peticion simulada
static unsigned long fakeRequestTime = 0;

static void startFakeRequest(RequestKind kind, const String &uid)
{
    pendingKind = kind;
    fakeUid = uid;
    fakeRequestTime = millis();
    waiting = true;
    Serial.println("Peticiones: respuesta simulada en camino (USE_FAKE_BACKEND)");
}

// Entrega la respuesta despues de FAKE_RESPONSE_DELAY_MS, como si viniera de la red.
static void updateFakeRequest()
{
    if (!waiting || millis() - fakeRequestTime < FAKE_RESPONSE_DELAY_MS)
        return;
    waiting = false;

    // Texto que enviaria el backend real
    String value = "ok";
    if (fakeUid == FAKE_DENIED_CARD)
        value = "denegado";
    else if (fakeUid == FAKE_ERROR_CARD)
        value = "error";
    else if (pendingKind == REQUEST_HOURS)
        value = FAKE_AVAILABLE_HOURS;

    if (pendingKind == REQUEST_ACCESS)
        receiveAccessResponse(parseRequestResult(value));
    else if (pendingKind == REQUEST_HOURS)
        receiveAvailableHours(value);
    else
        receiveReservationResponse(parseRequestResult(value));
}

// =============================================================================
// Peticiones por MQTT (USE_FAKE_BACKEND = false)
// =============================================================================

static String responseTopic; // Topico donde llegara la respuesta, por ejemplo "auth/respuesta/<id>"

// Publica "<idSolicitud> <datos>" y recuerda en que topico llegara la respuesta.
static bool sendMqttRequest(RequestKind kind, const char *requestTopic,
                            const char *responseBase, const String &data)
{
    // Id aleatorio de 16 caracteres hexadecimales para reconocer la respuesta.
    char requestId[17];
    snprintf(requestId, sizeof(requestId), "%08lx%08lx",
             (unsigned long)esp_random(), (unsigned long)esp_random());

    if (!publishMessage(requestTopic, String(requestId) + " " + data))
        return false;

    pendingKind = kind;
    responseTopic = String(responseBase) + requestId;
    waiting = true;
    return true;
}

bool receiveRequestResponse(const String &topic, const String &value)
{
    // Respuesta de la peticion actual
    if (waiting && topic == responseTopic)
    {
        waiting = false;
        if (pendingKind == REQUEST_ACCESS)
            receiveAccessResponse(parseRequestResult(value));
        else if (pendingKind == REQUEST_HOURS)
            receiveAvailableHours(value);
        else
            receiveReservationResponse(parseRequestResult(value));
        return true;
    }

    // Respuesta vieja (de una peticion que ya expiro): se ignora
    return topic.startsWith(TOPIC_ACCESS_RESPONSE) ||
           topic.startsWith(TOPIC_HOURS_RESPONSE) ||
           topic.startsWith(TOPIC_RESERVATION_RESPONSE);
}

// =============================================================================
// Funciones publicas
// =============================================================================

RequestResult parseRequestResult(const String &value)
{
    if (value == "true" || value == "ok")
        return RequestResult::APPROVED;
    if (value == "error")
        return RequestResult::SERVER_ERROR;
    return RequestResult::DENIED;
}

void updateRequests()
{
    if (USE_FAKE_BACKEND)
        updateFakeRequest();
}

bool sendAccessRequest(const String &uid)
{
    if (USE_FAKE_BACKEND)
    {
        startFakeRequest(REQUEST_ACCESS, uid);
        return true;
    }
    return sendMqttRequest(REQUEST_ACCESS, TOPIC_ACCESS_REQUEST, TOPIC_ACCESS_RESPONSE, uid);
}

bool sendHoursRequest(const String &uid)
{
    if (USE_FAKE_BACKEND)
    {
        startFakeRequest(REQUEST_HOURS, uid);
        return true;
    }
    return sendMqttRequest(REQUEST_HOURS, TOPIC_HOURS_REQUEST, TOPIC_HOURS_RESPONSE, uid);
}

bool sendReservationRequest(const String &uid, int hours)
{
    if (USE_FAKE_BACKEND)
    {
        startFakeRequest(REQUEST_RESERVATION, uid);
        return true;
    }
    return sendMqttRequest(REQUEST_RESERVATION, TOPIC_RESERVATION_REQUEST,
                           TOPIC_RESERVATION_RESPONSE, uid + " " + String(hours));
}
