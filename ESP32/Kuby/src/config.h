#pragma once

// -----------------------------------------------------------------------------
// Configuracion general del cubiculo Kuby.
// -----------------------------------------------------------------------------

#include <Arduino.h>

// Wi-Fi. Si WIFI_SSID esta vacio, el cubiculo funciona sin red.
constexpr char WIFI_SSID[] = "DAMARIS 3266";
constexpr char WIFI_PASSWORD[] = "damarissss";

// Buzzer
constexpr int ACCEPTED_TONE_HZ = 2000;
constexpr int REJECTED_TONE_HZ = 400;
constexpr unsigned long BEEP_DURATION_MS = 150;
constexpr unsigned long BEEP_GAP_MS = 250; // Del inicio de un pitido al siguiente

// Sensor de temperatura y humedad
constexpr unsigned long DHT_READ_INTERVAL_MS = 2000;
constexpr unsigned long DHT_SEND_INTERVAL_MS = 60000; // Envio por MQTT cada minuto

// Tira LED (WS2812)
constexpr int NUM_LEDS = 5;
// Animacion "escuchando" de los comandos de voz (estilo Alexa)
constexpr unsigned long LISTENING_FRAME_MS = 90; // Cada cuanto avanza el punto de luz
constexpr int LISTENING_BRIGHTNESS = 40;         // Brillo de la animacion (0-100 %)

// LED RGB de estado
constexpr int STATUS_LED_PWM_FREQUENCY = 5000;
constexpr int STATUS_LED_PWM_RESOLUTION = 8;

// Motor a pasos de la cortina (28BYJ-48 + ULN2003)
constexpr int STEPS_PER_REVOLUTION = 2048;
constexpr int MOTOR_SPEED_RPM = 10;
// Pasos entre cortina cerrada (0 %) y abierta (100 %). Calibrar con la cortina real.
constexpr long CURTAIN_FULL_STEPS = STEPS_PER_REVOLUTION * 2;

// Servo del seguro
constexpr int LOCK_CLOSED_DEGREES = 0;
constexpr int LOCK_OPEN_DEGREES = 180;
// El servo se mueve con LEDC (sin ESP32Servo, que choca con FastLED).
// Espera un pulso cada 20 ms (50 Hz); el ancho del pulso da el angulo.
constexpr int SERVO_FREQUENCY = 50;                        // Hz
constexpr int SERVO_RESOLUTION = 14;                       // Bits: duty de 0 a 16383
constexpr int SERVO_PERIOD_US = 1000000 / SERVO_FREQUENCY; // 20000 us
// Ancho de pulso del servo para 0 y 180 grados (los mismos que usaba ESP32Servo)
constexpr int LOCK_SERVO_MIN_PULSE_US = 544;
constexpr int LOCK_SERVO_MAX_PULSE_US = 2400;

// Lector NFC
// Mientras una tarjeta esta sobre el lector, el PN532 la detecta una y otra vez.
// Se toma como retirada si no se ve durante este tiempo; antes se ignora.
constexpr unsigned long CARD_REMOVED_TIME_MS = 3000;
constexpr unsigned long ACCESS_RESPONSE_TIMEOUT_MS = 5000; // Tiempo maximo para cada respuesta del backend

// Pantalla de reservacion
constexpr unsigned long SCREEN_IDLE_TIMEOUT_MS = 10000; // Se apaga tras 10 s sin usar el encoder
constexpr int MAX_HOUR_OPTIONS = 3;                     // Maximo de opciones de horas en la lista

// MQTT
// Todos los topicos empiezan con "kuby/<MQTT_DEVICE_ID>/".
constexpr char MQTT_DEVICE_ID[] = "kuby-1";
constexpr char MQTT_HOST[] = "192.168.137.32"; // IP del broker
constexpr uint16_t MQTT_PORT = 1883;
constexpr char MQTT_USER[] = "kuby-1";
constexpr char MQTT_PASSWORD[] = "1234";
constexpr unsigned long MQTT_RETRY_INTERVAL_MS = 5000;
