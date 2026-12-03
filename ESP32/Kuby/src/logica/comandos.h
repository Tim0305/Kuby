#pragma once

#include <Arduino.h>

// Comandos que cambian el cubiculo. Llegan por MQTT o por el monitor serial
// con el mismo formato: "<nombre> <valor>". Ejemplos:
//   rgb 255 0 0      brillo 50      cortina 30      niveles 50 30
//   estado disponible   estado reservado   estado ocupado

void executeCommand(const String &name, const String &value);
void readSerialCommands(); // Llamar en loop()
