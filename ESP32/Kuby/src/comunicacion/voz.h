#pragma once

// Reconocimiento de voz con el microfono INMP441 y ESP_SR.
// Solo escucha con el cubiculo ocupado. Primero se dice la palabra de activacion
// "Hi ESP" (fija, viene en el modelo de ESP_SR); la tira LED muestra una
// animacion y se pueden decir varios comandos hasta que pasen ~6 s sin hablar.
// Las frases de los comandos estan en comandos_voz.h.

void initVoiceCommands();
void updateVoiceCommands(); // Llamar en loop(): procesa lo que reconocio ESP_SR
