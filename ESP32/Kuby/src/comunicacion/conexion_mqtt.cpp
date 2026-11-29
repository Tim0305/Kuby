#include <WiFi.h>
#include <PubSubClient.h>
#include "conexion_mqtt.h"
#include "logica/comandos.h"
#include "config.h"
#include "Kuby.h"
#include "peticiones.h"
#include "topicos_mqtt.h"

static WiFiClient network;
static PubSubClient mqtt(network);

static bool configured = false;
static unsigned long lastAttempt = 0;
static String prefix; // "kuby/<id>/"
static unsigned long lastSendTime = 0; // Ultimo envio de telemetria

// Arma el topico completo, por ejemplo "kuby/kuby-1/telemetria".
static String buildTopic(const char *name)
{
    return prefix + name;
}

// Se ejecuta cada vez que llega un mensaje MQTT.
static void onMqttMessage(char *receivedTopic, byte *payload, unsigned int length)
{
    String name = String(receivedTopic);
    String value = "";
    for (unsigned int i = 0; i < length; i++)
        value += (char)payload[i];
    value.trim();

    Serial.println("MQTT: " + name + " -> " + value);

    if (!name.startsWith(prefix))
        return;
    name.remove(0, prefix.length());

    // Respuestas de las peticiones (peticiones.cpp) o comandos normales
    if (!receiveRequestResponse(name, value))
        executeCommand(name, value);
}

static void subscribeTopics()
{
    mqtt.subscribe(buildTopic(TOPIC_RGB).c_str());
    mqtt.subscribe(buildTopic(TOPIC_BRIGHTNESS).c_str());
    mqtt.subscribe(buildTopic(TOPIC_CURTAIN).c_str());
    mqtt.subscribe(buildTopic(TOPIC_LEVELS).c_str());
    mqtt.subscribe(buildTopic(TOPIC_STATUS).c_str());
    mqtt.subscribe(buildTopic(TOPIC_RESERVED).c_str());
    mqtt.subscribe((buildTopic(TOPIC_ACCESS_RESPONSE) + "+").c_str());
    mqtt.subscribe((buildTopic(TOPIC_HOURS_RESPONSE) + "+").c_str());
    mqtt.subscribe((buildTopic(TOPIC_RESERVATION_RESPONSE) + "+").c_str());
}

void initMqtt()
{
    if (WIFI_SSID[0] == '\0' || MQTT_HOST[0] == '\0')
    {
        Serial.println("MQTT: sin configurar. Llena WIFI_SSID y MQTT_HOST en config.h");
        return;
    }

    prefix = String("kuby/") + MQTT_DEVICE_ID + "/";

    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    mqtt.setServer(MQTT_HOST, MQTT_PORT);
    mqtt.setCallback(onMqttMessage);
    mqtt.setSocketTimeout(2);

    configured = true;
    Serial.println("MQTT                [Listo] (conectando a Wi-Fi...)");
}

void updateMqtt()
{
    if (!configured || WiFi.status() != WL_CONNECTED)
        return;

    if (mqtt.connected())
    {
        mqtt.loop();
        return;
    }

    // Reintentar la conexion cada cierto tiempo sin bloquear
    if (millis() - lastAttempt < MQTT_RETRY_INTERVAL_MS)
        return;
    lastAttempt = millis();

    if (mqtt.connect(MQTT_DEVICE_ID, MQTT_USER, MQTT_PASSWORD))
    {
        subscribeTopics();
        Serial.println("MQTT: conectado");
    }
    else
    {
        Serial.printf("MQTT: conexion fallida (%d)\n", mqtt.state());
    }
}

bool isMqttConnected()
{
    return mqtt.connected();
}

void publishReading(float temperature, float humidity)
{
    if (!mqtt.connected())
        return;

    // Las claves "temperatura" y "humedad" las espera el backend.
    char message[64];
    snprintf(message, sizeof(message), "{\"temperatura\":%.1f,\"humedad\":%.1f}", temperature, humidity);
    mqtt.publish(buildTopic(TOPIC_TELEMETRY).c_str(), message);
    Serial.printf("MQTT: lectura enviada %s\n", message);
}

bool publishMessage(const char *topicName, const String &message)
{
    if (!mqtt.connected())
        return false;
    return mqtt.publish(buildTopic(topicName).c_str(), message.c_str());
}

// true una vez por minuto (DHT_SEND_INTERVAL_MS) si ya hay una lectura valida.
bool isTimeToSendReading()
{
    if (!kuby.hasReading)
        return false;
    if (millis() - lastSendTime < DHT_SEND_INTERVAL_MS)
        return false;

    lastSendTime = millis();
    return true;
}
