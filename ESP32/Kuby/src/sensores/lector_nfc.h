#pragma once

#include <Arduino.h>

// Lector NFC/RFID PN532 por I2C, con el pin IRQ.
// El PN532 busca tarjetas por su cuenta y baja el pin IRQ cuando encuentra una,
// asi la ESP32 no tiene que esperar en cada vuelta de loop().
void initNfcReader();

// Devuelve true cuando se acerca una tarjeta nueva y guarda su UID en hexadecimal.
// No bloquea: si no hay tarjeta, solo revisa el pin IRQ.
bool readCard(String &uid);
