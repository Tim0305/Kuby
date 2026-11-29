#include <DHT.h>
#include "sensor_ambiente.h"
#include "config.h"
#include "Kuby.h"
#include "pins.h"

static DHT dht(DHT_PIN, DHT11);
static unsigned long lastReadTime = 0;

void initEnvironmentSensor()
{
    dht.begin();
    Serial.println("Sensor DHT11 [Listo]");
}

void updateEnvironmentSensor()
{
    if (millis() - lastReadTime < DHT_READ_INTERVAL_MS)
        return;
    lastReadTime = millis();

    float humidity = dht.readHumidity();
    float temperature = dht.readTemperature();

    if (isnan(humidity) || isnan(temperature))
    {
        Serial.println("DHT: lectura invalida");
        return;
    }

    kuby.humidity = humidity;
    kuby.temperature = temperature;
    kuby.hasReading = true;
}
