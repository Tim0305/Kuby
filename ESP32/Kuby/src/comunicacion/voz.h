#pragma once

// Reconocimiento de voz con el microfono INMP441 y ESP_SR.
// Las frases estan en comandos_voz.h.

void initVoiceCommands();
void updateVoiceCommands(); // Llamar en loop(): ejecuta el ultimo comando reconocido
