#pragma once

// -----------------------------------------------------------------------------
// Configuracion general del cubiculo Kuby.
// -----------------------------------------------------------------------------

#include <Arduino.h>

// Wi-Fi y MQTT: copia include/MqttConfig.example.h a include/MqttConfig.h
// y llena los datos reales. MqttConfig.h no se sube a git.
#if __has_include("MqttConfig.h")
#include "MqttConfig.h"
#else
#include "MqttConfig.example.h"
#endif

// Buzzer
constexpr int ACCEPTED_TONE_HZ = 2000;
constexpr int REJECTED_TONE_HZ = 400;
constexpr unsigned long BEEP_DURATION_MS = 150;
constexpr unsigned long BEEP_GAP_MS = 250; // Del inicio de un pitido al siguiente

// Sensor de temperatura y humedad
constexpr unsigned long DHT_READ_INTERVAL_MS = 2000;  // El DHT11 no lee mas rapido
constexpr unsigned long DHT_SEND_INTERVAL_MS = 60000; // Envio por MQTT cada minuto

// Tira LED (WS2812)
constexpr int NUM_LEDS = 5;

// LED RGB de estado
constexpr int STATUS_LED_PWM_FREQUENCY = 5000;
constexpr int STATUS_LED_PWM_RESOLUTION = 8;

// Motor a pasos de la cortina (28BYJ-48 + ULN2003)
constexpr int STEPS_PER_REVOLUTION = 2048;
constexpr int MOTOR_SPEED_RPM = 10;
// Pasos entre cortina cerrada (0 %) y abierta (100 %). Calibrar con la cortina real.
constexpr long CURTAIN_FULL_STEPS = STEPS_PER_REVOLUTION * 2;

// Servo del seguro (candado). No se cierra solo: lo cierra una reservacion nueva.
constexpr int LOCK_CLOSED_DEGREES = 0;
constexpr int LOCK_OPEN_DEGREES = 180;

// Lector NFC
constexpr unsigned long SAME_CARD_IGNORE_TIME_MS = 3000;
constexpr unsigned long ACCESS_RESPONSE_TIMEOUT_MS = 5000; // Tiempo maximo para cada respuesta del backend

// Pantalla de reservacion
constexpr unsigned long SCREEN_IDLE_TIMEOUT_MS = 10000; // Se apaga tras 10 s sin usar el encoder
constexpr int MAX_HOUR_OPTIONS = 8;                     // Maximo de opciones de horas en la lista

// MQTT
constexpr unsigned long MQTT_RETRY_INTERVAL_MS = 5000;
