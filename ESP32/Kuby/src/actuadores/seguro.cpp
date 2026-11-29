#include <Arduino.h>
#include "seguro.h"
#include "config.h"
#include "pins.h"

static void moveServo(int degrees)
{
    degrees = constrain(degrees, 0, 180);
    long pulseUs = map(degrees, 0, 180, LOCK_SERVO_MIN_PULSE_US, LOCK_SERVO_MAX_PULSE_US);
    long maxDuty = (1L << SERVO_RESOLUTION) - 1;
    ledcWrite(SERVO_PIN, pulseUs * maxDuty / SERVO_PERIOD_US);
}

void initLock()
{
    ledcAttach(SERVO_PIN, SERVO_FREQUENCY, SERVO_RESOLUTION);
    moveServo(LOCK_CLOSED_DEGREES);
    Serial.println("Seguro [Listo]");
}

void openLock()
{
    moveServo(LOCK_OPEN_DEGREES);
    Serial.println("Seguro: abierto");
}

void closeLock()
{
    moveServo(LOCK_CLOSED_DEGREES);
    Serial.println("Seguro: cerrado");
}
