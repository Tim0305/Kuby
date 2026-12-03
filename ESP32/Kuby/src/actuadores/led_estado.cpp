#include <Arduino.h>
#include "led_estado.h"
#include "config.h"
#include "Kuby.h"
#include "pins.h"

static void setColor(int red, int green, int blue)
{
    ledcWrite(LED_R_PIN, red);
    ledcWrite(LED_G_PIN, green);
    ledcWrite(LED_B_PIN, blue);
}

void initStatusLed()
{
    ledcAttach(LED_R_PIN, STATUS_LED_PWM_FREQUENCY, STATUS_LED_PWM_RESOLUTION);
    ledcAttach(LED_G_PIN, STATUS_LED_PWM_FREQUENCY, STATUS_LED_PWM_RESOLUTION);
    ledcAttach(LED_B_PIN, STATUS_LED_PWM_FREQUENCY, STATUS_LED_PWM_RESOLUTION);
    updateStatusLed();
    Serial.println("LED RGB [Listo]");
}

void updateStatusLed()
{
    switch (kuby.status)
    {
    case KubyStatus::AVAILABLE:
    {
        setColor(0, 255, 0);
        break;
    }
    case KubyStatus::OCCUPIED:
    {
        setColor(255, 0, 0);
        break;
    }
    case KubyStatus::RESERVED:
    {
        setColor(255, 255, 255);
        break;
    }
    }
}
