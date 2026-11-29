#include <FastLED.h>
#include "tira_led.h"
#include "config.h"
#include "Kuby.h"
#include "pins.h"

static CRGB leds[NUM_LEDS];

// Aplica el color y brillo guardados en "kuby" a la tira.
static void showStrip()
{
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
