#include <Arduino.h>
#include "buzzer.h"
#include "config.h"
#include "pins.h"

static bool secondBeepPending = false;
static unsigned long firstBeepTime = 0;

void initBuzzer()
{
    pinMode(BUZZER_PIN, OUTPUT);
    Serial.println("Buzzer [Listo]");
}

void updateBuzzer()
{
    if (secondBeepPending && millis() - firstBeepTime >= BEEP_GAP_MS)
    {
        tone(BUZZER_PIN, REJECTED_TONE_HZ, BEEP_DURATION_MS);
        secondBeepPending = false;
    }
}

void playAcceptedSound()
{
    secondBeepPending = false; // Cancela un rechazo que aun no termina
    tone(BUZZER_PIN, ACCEPTED_TONE_HZ, BEEP_DURATION_MS);
}

void playRejectedSound()
{
    // tone() con duracion no bloquea: suena solo y se apaga solo.
    // El segundo pitido lo toca updateBuzzer() cuando pasa la separacion.
    tone(BUZZER_PIN, REJECTED_TONE_HZ, BEEP_DURATION_MS);
    secondBeepPending = true;
    firstBeepTime = millis();
}
