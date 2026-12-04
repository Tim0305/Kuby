#include "cubiculo.h"
#include "actuadores/buzzer.h"
#include "actuadores/cortina.h"
#include "actuadores/seguro.h"
#include "actuadores/tira_led.h"
#include "interfaz/menu.h"

// -------------------- Estado --------------------

void setCubicleStatus(KubyStatus status)
{
    if (status == KubyStatus::AVAILABLE)
    {
        kuby.status = status;
        closeLock();
        Serial.println("Estado: disponible");
    }
    else if (status == KubyStatus::RESERVED)
    {
        // Si alguien esta dentro (por ejemplo, el usuario que acaba de reservar
        // en la OLED) se ignora: el cubiculo sigue ocupado.
        if (kuby.status == KubyStatus::OCCUPIED)
        {
            Serial.println("Estado reservado: ignorado, el cubiculo esta ocupado");
            return;
        }
        kuby.status = status;
        closeLock(); // Reservacion nueva: nadie mas puede entrar
        Serial.println("Estado: reservado");
    }
    else
    {
        kuby.status = status;
        openLock();
        Serial.println("Estado: ocupado");
    }
}

// -------------------- Entrada del usuario --------------------

void letUserIn(const char *screenMessage)
{
    playAcceptedSound();
    openLock();
    if (screenMessage != nullptr)
        showMessage(screenMessage);
    setCubicleStatus(KubyStatus::OCCUPIED);
}

void rejectUser(const char *reason, const char *screenMessage)
{
    Serial.println(String("Acceso: ") + reason);
    playRejectedSound();
    if (screenMessage != nullptr)
        showMessage(screenMessage);
}

// -------------------- Luz y cortina --------------------

void setLightColor(int red, int green, int blue)
{
    setStripColor(red, green, blue);
}

void setLightBrightness(int percent)
{
    setStripBrightness(percent);
}

void setCurtainLevel(int percent)
{
    moveCurtain(percent);
}

// -------------------- Temperatura --------------------

void setTargetTemperature(int celsius)
{
    // "niveles" llega completo aunque solo cambie el RGB o la cortina:
    // si la temperatura es la misma que la ultima, no se hace nada.
    if (celsius == kuby.targetTemperature)
        return;

    kuby.targetTemperature = celsius;
    Serial.printf("Modificando temperatura a %d C\n", celsius);
}
