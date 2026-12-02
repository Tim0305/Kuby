#include "comandos.h"
#include "actuadores/cortina.h"
#include "actuadores/seguro.h"
#include "Kuby.h"
#include "actuadores/tira_led.h"
#include "comunicacion/topicos_mqtt.h"
#include "logica/acceso.h"

static bool isTrue(const String &value)
{
    return value == "true" || value == "1" || value == "si";
}

void executeCommand(const String &name, const String &value)
{
    if (name == "auth")
    {
        requestSerialAccess(value);
    }
    else if (name == "motor" && value == "banco")
    {
        referenceCurtain(true);
    }
    else if (name == TOPIC_CURTAIN && value == "cero")
    {
        referenceCurtain(false);
    }
    else if (name == TOPIC_RGB)
    {
        int red, green, blue;
        if (sscanf(value.c_str(), "%d %d %d", &red, &green, &blue) == 3)
            setStripColor(red, green, blue);
    }
    else if (name == TOPIC_BRIGHTNESS)
    {
        setStripBrightness(value.toInt());
    }
    else if (name == TOPIC_CURTAIN)
    {
        moveCurtain(value.toInt());
    }
    else if (name == TOPIC_LEVELS)
    {
        int light, curtain;
        if (sscanf(value.c_str(), "%d %d", &light, &curtain) == 2)
        {
            setStripBrightness(light);
            moveCurtain(curtain);
        }
    }
    else if (name == TOPIC_STATUS)
    {
        if (value == "ocupado")
            kuby.status = KubyStatus::OCCUPIED;
        else if (value == "disponible")
            kuby.status = KubyStatus::AVAILABLE;
        Serial.println("Estado: " + value);
    }
    else if (name == TOPIC_RESERVED)
    {
        // Si alguien esta dentro (por ejemplo, el usuario que acaba de reservar
        // en la OLED) se ignora: el cubiculo sigue ocupado.
        if (kuby.status == KubyStatus::OCCUPIED)
        {
            Serial.println("Reservado: ignorado, el cubiculo esta ocupado");
        }
        else if (isTrue(value))
        {
            kuby.status = KubyStatus::RESERVED;
            closeLock();
            Serial.println("Estado: reservado");
        }
        else
        {
            kuby.status = KubyStatus::AVAILABLE;
            Serial.println("Estado: disponible");
        }
    }
    else if (name == TOPIC_OPEN_LOCK && value.length() == 36)
    {
        openLock();
        kuby.status = KubyStatus::OCCUPIED;

        publishMessage(
            TOPIC_LOCK_CONFIRMATION,
            value + " ok"
    );

    Serial.println("Seguro: apertura solicitada por backend");
}
    else
    {
        Serial.println("Comando desconocido: " + name);
    }
}

void readSerialCommands()
{
    static String line;
    static bool overflow = false;
    while (Serial.available())
    {
        char c = Serial.read();
        if (c == '\n')
        {
            line.trim();
            if (!overflow && line.length())
            {
                int space = line.indexOf(' ');
                String name = space < 0 ? line : line.substring(0, space);
                String value = space < 0 ? "" : line.substring(space + 1);
                value.trim();
                executeCommand(name, value);
            }
            line = "";
            overflow = false;
        }
        else if (c != '\r' && !overflow)
        {
            if (line.length() < 128)
                line += c;
            else
                overflow = true;
        }
    }
}
