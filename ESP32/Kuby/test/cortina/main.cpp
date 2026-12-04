// -----------------------------------------------------------------------------
// Test de calibracion de la cortina (motor a pasos 28BYJ-48 + ULN2003).
//
// Mide cuantos pasos hay entre la cortina abierta (100 %) y cerrada (0 %) para
// poner ese numero en CURTAIN_FULL_STEPS de src/config.h.
//
// Usa los mismos pines (pins.h), orden de bobinas, pasos por vuelta y
// velocidad que src/actuadores/cortina.cpp. Igual que en Kuby:
//   pasos positivos = abrir (hacia 100 %), negativos = cerrar (hacia 0 %).
//
// Uso (monitor serial a 115200, escribe el comando y Enter):
//   1. Lleva la cortina a 100 % (abierta) con "a", "c", "a 100", "c 100"...
//   2. Escribe "100" para marcar ese punto como 100 %.
//   3. Escribe "c" para cerrar sin parar y "p" (o Enter) cuando llegue a 0 %.
//      Ajusta fino con "a 20" / "c 20" si te pasaste o te falto.
//   4. Escribe "0" para marcar 0 %: se imprime el valor para config.h.
//   5. (Opcional) "v" abre exactamente los pasos medidos para comprobar que
//      regresa a 100 %.
// -----------------------------------------------------------------------------

#include <Arduino.h>
#include <Stepper.h>
#include "pins.h"
#include "../../src/config.h" // STEPS_PER_REVOLUTION, MOTOR_SPEED_RPM, CURTAIN_FULL_STEPS

// Orden de pines para el ULN2003 (igual que en src/actuadores/cortina.cpp)
static Stepper motor(STEPS_PER_REVOLUTION, MOTOR_IN1_PIN, MOTOR_IN3_PIN, MOTOR_IN2_PIN, MOTOR_IN4_PIN);

static long position = 0;      // Pasos contados desde que se encendio
static long mark100 = 0;       // Posicion marcada como 100 %
static bool hasMark100 = false;
static long measuredSteps = 0; // Ultima medicion (100 % -> 0 %)

static int direction = 0;        // Movimiento continuo: +1 abrir, -1 cerrar, 0 quieto
static long stepsToGo = 0;       // Movimiento de N pasos pendientes (con signo)
static long lastReported = 0;    // Para imprimir el avance cada cierto numero de pasos
constexpr long REPORT_EVERY = 256; // Pasos entre cada linea de avance

static String inputLine = "";

static void turnOffMotor()
{
    digitalWrite(MOTOR_IN1_PIN, LOW);
    digitalWrite(MOTOR_IN2_PIN, LOW);
    digitalWrite(MOTOR_IN3_PIN, LOW);
    digitalWrite(MOTOR_IN4_PIN, LOW);
}

static bool isMoving()
{
    return direction != 0 || stepsToGo != 0;
}

static void printPosition()
{
    Serial.printf("Posicion: %ld pasos", position);
    if (hasMark100)
        Serial.printf(" (%ld pasos desde la marca de 100 %%)", mark100 - position);
    Serial.println();
}

static void stopMotor()
{
    direction = 0;
    stepsToGo = 0;
    turnOffMotor();
    Serial.println("Motor detenido");
    printPosition();
}

static void printHelp()
{
    Serial.println();
    Serial.println("===== Calibracion de la cortina =====");
    Serial.printf("Pasos por vuelta: %d, velocidad: %d RPM\n", STEPS_PER_REVOLUTION, MOTOR_SPEED_RPM);
    Serial.printf("CURTAIN_FULL_STEPS actual en config.h: %ld\n", (long)CURTAIN_FULL_STEPS);
    Serial.println("Comandos:");
    Serial.println("  a        abrir sin parar (hacia 100 %)");
    Serial.println("  c        cerrar sin parar (hacia 0 %)");
    Serial.println("  a N      abrir N pasos     (ej. a 100)");
    Serial.println("  c N      cerrar N pasos    (ej. c 100)");
    Serial.println("  p        parar (o solo Enter)");
    Serial.println("  100      marcar la posicion actual como 100 % (abierta)");
    Serial.println("  0        marcar la posicion actual como 0 % y mostrar el resultado");
    Serial.println("  v        verificar: abrir los pasos medidos (de 0 % a 100 %)");
    Serial.println("  i        ver la posicion actual");
    Serial.println("  ?        ver esta ayuda");
    Serial.println("Pasos: 1) lleva la cortina a 100 %  2) '100'  3) 'c' y 'p' al llegar a 0 %  4) '0'");
    Serial.println();
}

static void printResult()
{
    float revolutions = (float)measuredSteps / STEPS_PER_REVOLUTION;
    float seconds = (float)measuredSteps * 60.0f / (STEPS_PER_REVOLUTION * MOTOR_SPEED_RPM);

    Serial.println();
    Serial.println("========== RESULTADO ==========");
    Serial.printf("Pasos de 100 %% a 0 %%: %ld\n", measuredSteps);
    Serial.printf("Vueltas del motor:     %.2f\n", revolutions);
    Serial.printf("Tiempo a %d RPM:       %.1f s\n", MOTOR_SPEED_RPM, seconds);
    Serial.printf("Pasos por cada 1 %%:    %.1f\n", measuredSteps / 100.0f);
    Serial.println("Pon esto en src/config.h:");
    Serial.printf("  constexpr long CURTAIN_FULL_STEPS = %ld;\n", measuredSteps);
    Serial.printf("(Antes: %ld)\n", (long)CURTAIN_FULL_STEPS);
    Serial.println("===============================");
    Serial.println("Escribe 'v' para comprobar que regresa a 100 %.");
    Serial.println();
}

static void handleCommand(String line)
{
    line.trim();
    line.toLowerCase();

    // Cualquier comando mientras se mueve primero lo detiene
    if (isMoving())
    {
        stopMotor();
        if (line.length() == 0 || line == "p")
            return;
    }
    if (line.length() == 0 || line == "p")
        return;

    if (line == "?")
    {
        printHelp();
    }
    else if (line == "i")
    {
        printPosition();
    }
    else if (line == "100")
    {
        mark100 = position;
        hasMark100 = true;
        Serial.println("Marcado 100 % (abierta). Ahora 'c' para cerrar y 'p' al llegar a 0 %.");
    }
    else if (line == "0")
    {
        if (!hasMark100)
        {
            Serial.println("Primero marca el 100 % con '100'.");
            return;
        }
        measuredSteps = mark100 - position;
        if (measuredSteps <= 0)
        {
            Serial.printf("Medicion invalida (%ld pasos): el 0 %% debe quedar cerrando desde el 100 %%.\n", measuredSteps);
            Serial.println("Si la cortina se movio al reves, cambia el sentido en el hardware o avisa para invertirlo.");
            return;
        }
        printResult();
    }
    else if (line == "v")
    {
        if (measuredSteps <= 0)
        {
            Serial.println("Primero mide con '100' y '0'.");
            return;
        }
        Serial.printf("Verificando: abriendo %ld pasos. Deberia quedar en 100 %%.\n", measuredSteps);
        stepsToGo = measuredSteps;
        lastReported = position;
    }
    else if (line == "a" || line == "c")
    {
        direction = (line == "a") ? 1 : -1;
        lastReported = position;
        Serial.println(direction > 0 ? "Abriendo... ('p' o Enter para parar)" : "Cerrando... ('p' o Enter para parar)");
    }
    else if (line.startsWith("a ") || line.startsWith("c "))
    {
        long steps = line.substring(2).toInt();
        if (steps <= 0)
        {
            Serial.println("Numero de pasos invalido. Ej: a 100");
            return;
        }
        stepsToGo = line.startsWith("a ") ? steps : -steps;
        lastReported = position;
        Serial.printf("%s %ld pasos...\n", stepsToGo > 0 ? "Abriendo" : "Cerrando", steps);
    }
    else
    {
        Serial.println("Comando desconocido. Escribe '?' para ver la ayuda.");
    }
}

static void readSerial()
{
    while (Serial.available())
    {
        char c = Serial.read();
        if (c == '\r')
            continue;
        if (c == '\n')
        {
            handleCommand(inputLine);
            inputLine = "";
        }
        else
        {
            inputLine += c;
        }
    }
}

// Un paso por vuelta de loop() para poder leer el serial mientras se mueve.
static void updateMotor()
{
    int step = 0;
    if (direction != 0)
        step = direction;
    else if (stepsToGo > 0)
        step = 1;
    else if (stepsToGo < 0)
        step = -1;
    else
        return;

    motor.step(step);
    position += step;
    if (stepsToGo != 0)
        stepsToGo -= step;

    if (labs(position - lastReported) >= REPORT_EVERY)
    {
        lastReported = position;
        printPosition();
    }

    if (direction == 0 && stepsToGo == 0)
    {
        turnOffMotor();
        Serial.println("Listo");
        printPosition();
    }
}

void setup()
{
    Serial.begin(115200);
    delay(1500); // Dar tiempo a que se abra el monitor serial

    pinMode(MOTOR_IN1_PIN, OUTPUT);
    pinMode(MOTOR_IN2_PIN, OUTPUT);
    pinMode(MOTOR_IN3_PIN, OUTPUT);
    pinMode(MOTOR_IN4_PIN, OUTPUT);
    motor.setSpeed(MOTOR_SPEED_RPM);
    turnOffMotor();

    printHelp();
}

void loop()
{
    readSerial();
    updateMotor();
}
