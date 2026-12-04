#pragma once

#include <Arduino.h>

// Comandos que cambian el cubiculo. Llegan por MQTT o por el monitor serial
// con el mismo formato: "<nombre> <valor>". Ejemplos:
//   niveles 255 0 0 50 30 24   (r g b brillo cortina temperatura)
//   estado disponible   estado reservado   estado ocupado

void executeCommand(const String &name, const String &value);
void readSerialCommands(); // Llamar en loop()
