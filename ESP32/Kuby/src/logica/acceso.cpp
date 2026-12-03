#include "acceso.h"
#include "comunicacion/peticiones.h"
#include "config.h"
#include "cubiculo.h"
#include "interfaz/menu.h"
#include "Kuby.h"
#include "sensores/lector_nfc.h"

// Solo lleva el paso del acceso (tarjeta -> peticion -> respuesta) y, al
// terminar, llama las acciones de cubiculo.cpp (letUserIn, rejectUser).

// Paso en el que va el acceso
enum AccessState
{
    STATE_IDLE,                // Esperando una tarjeta
    STATE_WAITING_ACCESS,      // Cubiculo reservado: esperando si la tarjeta es valida
    STATE_WAITING_HOURS,       // Cubiculo disponible: esperando la lista de horas
    STATE_CHOOSING_HOURS,      // El usuario elige las horas en la OLED
    STATE_WAITING_RESERVATION, // Esperando que el backend cree la reservacion
};

static AccessState state = STATE_IDLE;
static String cardUid; // Tarjeta del usuario que esta reservando
static unsigned long requestTime = 0;

// Terminan el acceso: vuelven a esperar tarjetas y llaman la accion del cubiculo.
static void finishRejected(const char *reason, const char *screenMessage = nullptr)
{
    state = STATE_IDLE;
    rejectUser(reason, screenMessage);
}

static void finishApproved(const char *screenMessage = nullptr)
{
    state = STATE_IDLE;
    letUserIn(screenMessage);
}

// El backend respondio "error"
static void finishServerError()
{
    finishRejected("error del servidor, intenta de nuevo", "Error del servidor");
}

static bool isWaitingResponse()
{
    return state == STATE_WAITING_ACCESS || state == STATE_WAITING_HOURS ||
           state == STATE_WAITING_RESERVATION;
}

// Tarjeta nueva con el cubiculo reservado o disponible.
// El estado se cambia ANTES de la peticion, porque la respuesta puede llegar
// en ese mismo momento (por ejemplo, con las respuestas hardcoded).
static void handleCard(const String &uid)
{
    requestTime = millis();

    if (kuby.status == KubyStatus::RESERVED)
    {
        state = STATE_WAITING_ACCESS;
        Serial.println("Acceso: pidiendo acceso...");
        if (!getAccessRequest(uid))
            finishRejected("no se pudo enviar la solicitud");
    }
    else
    {
        cardUid = uid;
        state = STATE_WAITING_HOURS;
        showMessage("Consultando...");
        Serial.println("Acceso: pidiendo horas disponibles...");
        if (!getAvailableHoursRequest(uid))
            finishRejected("no se pudo pedir las horas", "Sin conexion");
    }
}

void updateAccess()
{
    // Si el backend no responde a tiempo, se cancela.
    if (isWaitingResponse() && millis() - requestTime >= ACCESS_RESPONSE_TIMEOUT_MS)
    {
        if (state == STATE_WAITING_ACCESS)
            finishRejected("sin respuesta del backend");
        else
            finishRejected("sin respuesta del backend", "Sin respuesta");
        return;
    }

    // readCard() no bloquea (usa el pin IRQ del PN532), asi que se llama siempre.
    String uid;
    if (!readCard(uid))
        return;

    // Las tarjetas solo se aceptan con el cubiculo disponible o reservado y sin
    // nada en curso. Si no, se descartan para que no se procesen despues.
    if (kuby.status == KubyStatus::OCCUPIED || state != STATE_IDLE)
    {
        Serial.println("Acceso: tarjeta ignorada (cubiculo ocupado o en uso)");
        return;
    }

    handleCard(uid);
}

void receiveAccessResponse(RequestResult result)
{
    if (state != STATE_WAITING_ACCESS)
        return;

    if (result == RequestResult::SERVER_ERROR)
    {
        finishServerError();
        return;
    }
    if (result == RequestResult::DENIED)
    {
        finishRejected("denegado");
        return;
    }

    // Reservado -> ocupado
    Serial.println("Acceso: aprobado");
    finishApproved();
}

void receiveAvailableHours(const String &value)
{
    if (state != STATE_WAITING_HOURS)
        return;

    if (parseRequestResult(value) == RequestResult::SERVER_ERROR)
    {
        finishServerError();
        return;
    }
    if (value == "denegado" || value == "false")
    {
        finishRejected("credencial no valida", "Acceso denegado");
        return;
    }

    // Leer la lista "1 2 3" (horas entre 1 y 24)
    int hours[MAX_HOUR_OPTIONS];
    int count = 0;
    int start = 0;
    while (start < (int)value.length() && count < MAX_HOUR_OPTIONS)
    {
        int space = value.indexOf(' ', start);
        if (space < 0)
            space = value.length();
        int number = value.substring(start, space).toInt();
        if (number >= 1 && number <= 24)
            hours[count++] = number;
        start = space + 1;
    }

    if (count == 0)
    {
        finishRejected("no hay horas disponibles", "Sin horas libres");
        return;
    }

    state = STATE_CHOOSING_HOURS;
    showHourOptions(hours, count);
    Serial.printf("Acceso: %d opciones de horas\n", count);
}

void confirmReservation(int hours)
{
    if (state != STATE_CHOOSING_HOURS)
        return;

    // Igual que en handleCard(): estado y mensaje antes de la peticion.
    state = STATE_WAITING_RESERVATION;
    requestTime = millis();
    showMessage("Reservando...");
    Serial.printf("Acceso: reservando %d h...\n", hours);

    if (!sendReservationRequest(cardUid, hours))
        finishRejected("no se pudo enviar la reservacion", "Sin conexion");
}

void cancelReservation()
{
    if (state != STATE_CHOOSING_HOURS)
        return;

    state = STATE_IDLE;
    Serial.println("Acceso: reservacion cancelada (pantalla apagada)");
}

void receiveReservationResponse(RequestResult result)
{
    if (state != STATE_WAITING_RESERVATION)
        return;

    if (result == RequestResult::SERVER_ERROR)
    {
        finishServerError();
        return;
    }
    if (result == RequestResult::DENIED)
    {
        finishRejected("el backend no creo la reservacion", "No se pudo reservar");
        return;
    }

    Serial.println("Acceso: reservacion creada");
    finishApproved("Cubiculo abierto");
}
