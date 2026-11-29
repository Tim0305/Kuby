#pragma once

#include <Arduino.h>

// Pantalla OLED + encoder rotatorio para reservar el cubiculo cuando esta
// disponible. La pantalla esta apagada hasta que acceso.cpp la usa, y se apaga
// sola tras SCREEN_IDLE_TIMEOUT_MS sin mover ni presionar el encoder.
// Girar: cambiar de opcion. Presionar: aceptar.

void initMenu();
void updateMenu(); // Llamar en loop()

void showHourOptions(const int hours[], int count); // Lista de horas disponibles
void showMessage(const String &text);
