#include "acceso.h"
#include "actuadores/buzzer.h"
#include "actuadores/seguro.h"
#include "comunicacion/peticiones.h"
#include "config.h"
#include "interfaz/menu.h"
#include "Kuby.h"
#include "sensores/lector_nfc.h"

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

static void rejectAccess(const char *reason)
{
    Serial.println(String("Acceso: ") + reason);
    playRejectedSound();
    state = STATE_IDLE;
}

// El backend respondio "error": se avisa en la OLED y se rechaza.
static void rejectServerError()
{
    showMessage("Error del servidor");
    rejectAccess("error del servidor, intenta de nuevo");
}

// Abre el seguro y marca el cubiculo como ocupado.
static void letUserIn()
{
    playAcceptedSound();
    openLock();
    kuby.status = KubyStatus::OCCUPIED;
    state = STATE_IDLE;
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
            rejectAccess("no se pudo enviar la solicitud");
    }
    else
    {
        cardUid = uid;
        state = STATE_WAITING_HOURS;
        showMessage("Consultando...");
        Serial.println("Acceso: pidiendo horas disponibles...");
        if (!getAvailableHoursRequest(uid))
        {
            showMessage("Sin conexion");
            rejectAccess("no se pudo pedir las horas");
        }
    }
}

void updateAccess()
{
    // Si el backend no responde a tiempo, se cancela.
    if (isWaitingResponse() && millis() - requestTime >= ACCESS_RESPONSE_TIMEOUT_MS)
    {
        if (state != STATE_WAITING_ACCESS)
            showMessage("Sin respuesta");
        rejectAccess("sin respuesta del backend");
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

void requestSerialAccess(const String &uid)
{
    if (state != STATE_IDLE || !uid.length())
        return;
    requestTime = millis();
    state = STATE_WAITING_ACCESS;
    if (!getAccessRequest(uid))
        rejectAccess("no se pudo enviar la solicitud");
}

void receiveAccessResponse(RequestResult result)
{
    if (state != STATE_WAITING_ACCESS)
        return;

    if (result == RequestResult::SERVER_ERROR)
    {
        rejectServerError();
        return;
    }
    if (result == RequestResult::DENIED)
    {
        rejectAccess("denegado");
        return;
    }

    // Reservado -> ocupado (letUserIn cambia el estado)
    Serial.println("Acceso: aprobado");
    letUserIn();
}

void receiveAvailableHours(const String &value)
{
    if (state != STATE_WAITING_HOURS)
        return;

    if (parseRequestResult(value) == RequestResult::SERVER_ERROR)
    {
        rejectServerError();
        return;
    }
    if (value == "denegado" || value == "false")
    {
        showMessage("Acceso denegado");
        rejectAccess("credencial no valida");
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
        showMessage("Sin horas libres");
        rejectAccess("no hay horas disponibles");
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
    {
        showMessage("Sin conexion");
        rejectAccess("no se pudo enviar la reservacion");
    }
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
        rejectServerError();
        return;
    }
    if (result == RequestResult::DENIED)
    {
        showMessage("No se pudo reservar");
        rejectAccess("el backend no creo la reservacion");
        return;
    }

    Serial.println("Acceso: reservacion creada");
    showMessage("Cubiculo abierto");
    letUserIn();
}
