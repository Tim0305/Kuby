#pragma once

// Tira LED WS2812 del cubiculo (iluminacion).
void initLedStrip();
void setStripColor(int red, int green, int blue); // 0-255 cada canal
void setStripBrightness(int percent);             // 0-100 %
void updateLedStrip();                            // Llamar en loop(): avanza la animacion

// Animacion de "escuchando" para los comandos de voz. Mientras dura, los cambios
// de color y brillo se guardan en "kuby" y se aplican al terminar.
void startListeningAnimation();
void stopListeningAnimation(); // Regresa al color y brillo configurados
