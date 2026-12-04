#include "comandos.h"
#include "cubiculo.h"
#include "comunicacion/topicos_mqtt.h"

// Solo reconoce el comando y llama la accion de cubiculo.cpp.

void executeCommand(const String &name, const String &value)
{
    if (name == TOPIC_LEVELS)
    {
        // "<r> <g> <b> <brillo> <cortina> <temperatura>"
        int red, green, blue, brightness, curtain, temperature;
        if (sscanf(value.c_str(), "%d %d %d %d %d %d",
                   &red, &green, &blue, &brightness, &curtain, &temperature) == 6)
        {
            setLightColor(red, green, blue);
            setLightBrightness(brightness); // Despues del color: el brillo recibido es el que queda
            setCurtainLevel(curtain);
            setTargetTemperature(temperature);
        }
        else
        {
            Serial.println("Niveles invalidos (se espera \"r g b brillo cortina temperatura\"): " + value);
        }
    }
    else if (name == TOPIC_STATUS)
    {
        if (value == "disponible")
            setCubicleStatus(KubyStatus::AVAILABLE);
        else if (value == "reservado")
            setCubicleStatus(KubyStatus::RESERVED);
        else if (value == "ocupado")
            setCubicleStatus(KubyStatus::OCCUPIED);
        else
            Serial.println("Estado desconocido: " + value);
    }
    else
    {
        Serial.println("Comando desconocido: " + name);
    }
}

void readSerialCommands()
{
    if (!Serial.available())
        return;

    String line = Serial.readStringUntil('\n');
    line.trim();
    if (line.length() == 0)
        return;

    // Separar "nombre valor" en el primer espacio
    int space = line.indexOf(' ');
    String name = space < 0 ? line : line.substring(0, space);
    String value = space < 0 ? "" : line.substring(space + 1);
    value.trim();

    executeCommand(name, value);
}
