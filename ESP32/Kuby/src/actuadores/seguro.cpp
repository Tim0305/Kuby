#include <ESP32Servo.h>
#include "seguro.h"
#include "config.h"
#include "pins.h"

static Servo servo;

void initLock()
{
    servo.setPeriodHertz(50);
    servo.attach(SERVO_PIN);
    servo.write(LOCK_CLOSED_DEGREES);
    Serial.println("Seguro [Listo]");
}

void openLock()
{
    servo.write(LOCK_OPEN_DEGREES);
    Serial.println("Seguro: abierto");
}

void closeLock()
{
    servo.write(LOCK_CLOSED_DEGREES);
    Serial.println("Seguro: cerrado");
}
