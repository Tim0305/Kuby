// -----------------------------------------------------------------------------
// Kuby
// Cada modulo tiene su propio archivo. main.cpp solo los inicia y los llama.
// -----------------------------------------------------------------------------

#include <Arduino.h>
#include "Kuby.h"
#include "actuadores/buzzer.h"
#include "actuadores/cortina.h"
#include "actuadores/led_estado.h"
#include "actuadores/seguro.h"
#include "actuadores/tira_led.h"
#include "comunicacion/conexion_mqtt.h"
#include "comunicacion/peticiones.h"
#include "comunicacion/voz.h"
#include "interfaz/menu.h"
#include "logica/acceso.h"
#include "logica/comandos.h"
#include "sensores/lector_nfc.h"
#include "sensores/sensor_ambiente.h"

void setup()
{
    Serial.begin(115200);
    delay(1500); // Dar tiempo a que se abra el monitor serial
    Serial.println("Kuby: iniciando...");

    // Inicializar los módulos
    initStatusLed();
    initLedStrip();
    initBuzzer();
    initLock();
    initCurtain();
    initEnvironmentSensor();
    initNfcReader();
    initMenu();
    initMqtt();
    initVoiceCommands();
    Serial.println("Kuby v0.1");
}

void loop()
{
    // Comunicacion
    updateMqtt();
    readSerialCommands();
    updateVoiceCommands();

    // Sensores
    updateEnvironmentSensor();
    if (isTimeToSendReading())
        sendReadingRequest(kuby.temperature, kuby.humidity);

    // Acceso con tarjeta NFC
    updateAccess();

    // Actuadores
    updateStatusLed();
    updateCurtain();
    updateLedStrip();
    updateBuzzer();

    // Pantalla y encoder
    updateMenu();
}
