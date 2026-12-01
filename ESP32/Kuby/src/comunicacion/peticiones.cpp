#include "peticiones.h"
#include <esp_system.h>
#include "conexion_mqtt.h"
#include "topicos_mqtt.h"
#include "config.h"
#include "logica/acceso.h"

static String pendingTopic;
static unsigned long sentAt = 0;

RequestResult parseRequestResult(const String &value)
{
    if (value == "true" || value == "ok")
        return RequestResult::APPROVED;
    if (value == "error")
        return RequestResult::SERVER_ERROR;
    return RequestResult::DENIED;
}

static bool sendRequest(const char *topic, const char *response, const String &data)
{
    if (pendingTopic.length() && millis() - sentAt < ACCESS_RESPONSE_TIMEOUT_MS)
        return false;

    char id[17];
    snprintf(id, sizeof(id), "%08lx%08lx",
             static_cast<unsigned long>(esp_random()), static_cast<unsigned long>(esp_random()));
    pendingTopic = String(response) + id;
    sentAt = millis();
    if (!publishMessage(topic, String(id) + " " + data))
    {
        pendingTopic = "";
        return false;
    }
    return true;
}

bool getAccessRequest(const String &uid)
{
    return sendRequest(TOPIC_ACCESS_REQUEST, TOPIC_ACCESS_RESPONSE, uid);
}

bool getAvailableHoursRequest(const String &uid)
{
    return sendRequest(TOPIC_HOURS_REQUEST, TOPIC_HOURS_RESPONSE, uid);
}

bool sendReservationRequest(const String &uid, int hours)
{
    return sendRequest(TOPIC_RESERVATION_REQUEST, TOPIC_RESERVATION_RESPONSE, uid + " " + hours);
}

void sendReadingRequest(float temperature, float humidity)
{
    char data[80];
    snprintf(data, sizeof(data), "{\"temperatura\":%.1f,\"humedad\":%.1f}", temperature, humidity);
    if (!publishMessage(TOPIC_TELEMETRY, data))
        Serial.println("MQTT: lectura pendiente de una conexion disponible");
}

bool receiveRequestResponse(const String &topic, const String &value)
{
    if (!pendingTopic.length() || topic != pendingTopic ||
        millis() - sentAt >= ACCESS_RESPONSE_TIMEOUT_MS)
        return false;

    pendingTopic = "";
    if (topic.startsWith(TOPIC_ACCESS_RESPONSE))
        receiveAccessResponse(parseRequestResult(value));
    else if (topic.startsWith(TOPIC_HOURS_RESPONSE))
        receiveAvailableHours(value);
    else if (topic.startsWith(TOPIC_RESERVATION_RESPONSE))
        receiveReservationResponse(parseRequestResult(value));
    return true;
}
