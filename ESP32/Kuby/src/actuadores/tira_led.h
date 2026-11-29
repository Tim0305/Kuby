#pragma once

// Tira LED WS2812 del cubiculo (iluminacion).
void initLedStrip();
void setStripColor(int red, int green, int blue); // 0-255 cada canal
void setStripBrightness(int percent);             // 0-100 %
