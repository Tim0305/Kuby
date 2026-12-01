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
static long travelSteps = 0;
static unsigned long lastStepTime = 0;
constexpr unsigned long STEP_INTERVAL_US = 60000000UL / (STEPS_PER_REVOLUTION * MOTOR_SPEED_RPM);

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
    if (travelSteps <= 0)
    {
        Serial.println("Cortina: registra cortina cero o motor banco antes de mover.");
        return;
    }
    kuby.curtainLevel = constrain(percent, 0, 100);
    targetPosition = map(kuby.curtainLevel, 0, 100, 0, travelSteps);
    Serial.printf("Cortina: moviendo a %d %%\n", kuby.curtainLevel);
}

void referenceCurtain(bool bench)
{
    if (currentPosition != targetPosition || (!bench && CURTAIN_FULL_STEPS <= 0))
    {
        Serial.println("Cortina: espera al motor y configura el recorrido medido.");
        return;
    }
    travelSteps = bench ? STEPS_PER_REVOLUTION : CURTAIN_FULL_STEPS;
    currentPosition = targetPosition = 0;
    kuby.curtainLevel = 0;
    Serial.printf("Cortina: cero registrado, recorrido %ld pasos completos\n", travelSteps);
}

void updateCurtain()
{
    if (currentPosition == targetPosition)
    {
        if (motorOn)
            turnOffMotor();
        return;
    }

    unsigned long now = micros();
    if (now - lastStepTime < STEP_INTERVAL_US)
        return;
    lastStepTime = now;
    int direction = targetPosition > currentPosition ? 1 : -1;
    motor.step(S3_CURTAIN_REVERSE ? -direction : direction);
    currentPosition += direction;
    motorOn = true;
}
