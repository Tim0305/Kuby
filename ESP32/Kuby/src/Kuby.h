#pragma once

// -----------------------------------------------------------------------------
// Estado actual del cubiculo. Todos los modulos leen y escriben aqui.
// -----------------------------------------------------------------------------

// Estado del cubiculo
enum class KubyStatus
{
    AVAILABLE,
    RESERVED,
    OCCUPIED,
};

struct Kuby
{
    KubyStatus status = KubyStatus::AVAILABLE;

    float temperature = 0; // Ultima lectura valida en grados Celsius
    float humidity = 0;    // Ultima lectura valida en %
    bool hasReading = false;

    int red = 255; // Color de la tira LED (0-255)
    int green = 255;
    int blue = 255;
    int brightness = 0; // Brillo de la tira LED (0-100 %)

    int curtainLevel = 0; // Nivel de la cortina (0 % cerrada, 100 % abierta)

    int targetTemperature = -1; // Ultima temperatura pedida por el backend en grados C (-1 = ninguna aun)
};

extern Kuby kuby;
