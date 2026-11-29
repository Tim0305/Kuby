#include <FastLED.h>
#include "tira_led.h"
#include "config.h"
#include "Kuby.h"
#include "pins.h"

static CRGB leds[NUM_LEDS];

// Animacion "escuchando"
static bool listening = false;
static int dotPosition = 0;  // LED donde esta el punto brillante
static int dotDirection = 1; // +1 hacia la derecha, -1 hacia la izquierda
static unsigned long lastFrameTime = 0;

// Aplica el color y brillo guardados en "kuby" a la tira.
static void showStrip()
{
    // Durante la animacion no se toca la tira; se aplica al terminar.
    if (listening)
        return;

    for (int i = 0; i < NUM_LEDS; i++)
        leds[i] = CRGB(kuby.red, kuby.green, kuby.blue);

    FastLED.setBrightness(map(kuby.brightness, 0, 100, 0, 255));
    FastLED.show();
}

void initLedStrip()
{
    FastLED.addLeds<WS2812, LED_PIN, GRB>(leds, NUM_LEDS);
    showStrip();
    Serial.println("Tira LED [Listo]");
}

void setStripColor(int red, int green, int blue)
{
    kuby.red = constrain(red, 0, 255);
    kuby.green = constrain(green, 0, 255);
    kuby.blue = constrain(blue, 0, 255);

    // Si la luz estaba apagada, al recibir un color se enciende al maximo.
    if (kuby.brightness == 0)
        kuby.brightness = 100;

    showStrip();
    Serial.printf("Tira LED: color %d %d %d, brillo %d %%\n",
                  kuby.red, kuby.green, kuby.blue, kuby.brightness);
}

void setStripBrightness(int percent)
{
    kuby.brightness = constrain(percent, 0, 100);
    showStrip();
    Serial.printf("Tira LED: brillo %d %%\n", kuby.brightness);
}

// Fondo azul tenue y un punto cian que va y viene.
static void drawListeningFrame()
{
    for (int i = 0; i < NUM_LEDS; i++)
        leds[i] = CRGB(0, 0, 60);
    leds[dotPosition] = CRGB(0, 255, 255);

    FastLED.setBrightness(map(LISTENING_BRIGHTNESS, 0, 100, 0, 255));
    FastLED.show();
}

void startListeningAnimation()
{
    listening = true;
    dotPosition = 0;
    dotDirection = 1;
    lastFrameTime = millis();
    drawListeningFrame();
}

void stopListeningAnimation()
{
    if (!listening)
        return;
    listening = false;
    showStrip(); // Regresa al color y brillo de "kuby"
}

void updateLedStrip()
{
    if (!listening || millis() - lastFrameTime < LISTENING_FRAME_MS)
        return;
    lastFrameTime = millis();

    // Mover el punto y rebotar en los extremos
    if (NUM_LEDS > 1)
    {
        if (dotPosition + dotDirection < 0 || dotPosition + dotDirection >= NUM_LEDS)
            dotDirection = -dotDirection;
        dotPosition += dotDirection;
    }
    drawListeningFrame();
}
