#pragma once

// Cortina movida por el motor a pasos.

void initCurtain();
void moveCurtain(int percent); // 0 % cerrada, 100 % abierta
void updateCurtain();          // Llamar en loop(), da un paso a la vez
void referenceCurtain(bool bench);
