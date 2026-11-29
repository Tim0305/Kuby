#include <Stepper.h>
#include "cortina.h"
#include "config.h"
#include "Kuby.h"
#include "pins.h"

// Orden de pines para el ULN2003 (igual que en test/stepper)
static Stepper motor(STEPS_PER_REVOLUTION, MOTOR_IN1_PIN, MOTOR_IN3_PIN, MOTOR_IN2_PIN, MOTOR_IN4_PIN);

static long currentPosition = 0; // En pasos
static long targetPosition = 0;  // En pasos
static bool motorOn = false;

// Apaga las bobinas para que el motor no se caliente cuando esta quieto.
static void turnOffMotor()
{
    digitalWrite(MOTOR_IN1_PIN, LOW);
    digitalWrite(MOTOR_IN2_PIN, LOW);
    digitalWrite(MOTOR_IN3_PIN, LOW);
    digitalWrite(MOTOR_IN4_PIN, LOW);
    motorOn = false;
}

void initCurtain()
{
    motor.setSpeed(MOTOR_SPEED_RPM);
    turnOffMotor();
    Serial.println("Cortina [Listo]");
}

void moveCurtain(int percent)
{
    kuby.curtainLevel = constrain(percent, 0, 100);
    targetPosition = map(kuby.curtainLevel, 0, 100, 0, CURTAIN_FULL_STEPS);
    Serial.printf("Cortina: moviendo a %d %%\n", kuby.curtainLevel);
}

void updateCurtain()
{
    if (currentPosition == targetPosition)
    {
        if (motorOn)
            turnOffMotor();
        return;
    }

    // Un solo paso por vuelta de loop() para no bloquear lo demas.
    if (targetPosition > currentPosition)
    {
        motor.step(1);
        currentPosition++;
    }
    else
    {
        motor.step(-1);
        currentPosition--;
    }
    motorOn = true;
}
