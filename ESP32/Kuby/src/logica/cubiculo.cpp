#include "cubiculo.h"
#include "actuadores/buzzer.h"
#include "actuadores/cortina.h"
#include "actuadores/seguro.h"
#include "actuadores/tira_led.h"
#include "interfaz/menu.h"

// -------------------- Estado --------------------

void setCubicleStatus(KubyStatus status)
{
    kuby.status = status;
    if (status == KubyStatus::AVAILABLE)
        Serial.println("Estado: disponible");
    else if (status == KubyStatus::RESERVED)
        Serial.println("Estado: reservado");
    else
        Serial.println("Estado: ocupado");
}

void setReserved(bool reserved)
{
    // Si alguien esta dentro (por ejemplo, el usuario que acaba de reservar
    // en la OLED) se ignora: el cubiculo sigue ocupado.
    if (kuby.status == KubyStatus::OCCUPIED)
    {
        Serial.println("Reservado: ignorado, el cubiculo esta ocupado");
        return;
    }

    if (reserved)
    {
        setCubicleStatus(KubyStatus::RESERVED);
        closeLock(); // Reservacion nueva: nadie mas puede entrar
    }
    else
    {
        setCubicleStatus(KubyStatus::AVAILABLE);
    }
}

// -------------------- Entrada del usuario --------------------

void letUserIn()
{
    playAcceptedSound();
    openLock();
    showMessage("Cubiculo abierto");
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
