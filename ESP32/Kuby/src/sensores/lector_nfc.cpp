#include <Wire.h>
#include <Adafruit_PN532.h>
#include "lector_nfc.h"
#include "config.h"
#include "pins.h"

static Adafruit_PN532 nfc(PN532_IRQ_PIN, PN532_RESET_PIN, &Wire);
static bool readerReady = false;
static bool cardWaiting = false; // El PN532 ya tiene una tarjeta lista para leer
static String lastUid = "";
static unsigned long lastUidTime = 0;

// Le pide al PN532 que busque una tarjeta. Cuando la encuentre, bajara el pin IRQ.
// Si no hay tarjeta cerca, la biblioteca espera ~100 ms; solo pasa al iniciar y
// despues de leer cada tarjeta, no en cada vuelta de loop().
//
// Si la tarjeta sigue sobre el lector, el PN532 la detecta durante esa espera y
// la funcion devuelve true. En ese caso el pin IRQ ya no baja (la biblioteca ya
// leyo el aviso), asi que se guarda en cardWaiting para leerla en readCard().
// Sin esto, la respuesta se queda sin leer y el lector deja de detectar tarjetas.
static void startSearch()
{
    cardWaiting = nfc.startPassiveTargetIDDetection(PN532_MIFARE_ISO14443A);
}

void initNfcReader()
{
    pinMode(PN532_IRQ_PIN, INPUT_PULLUP);
    Wire.begin(PN532_SDA_PIN, PN532_SCL_PIN, 100000);
    nfc.begin();

    if (!nfc.getFirmwareVersion())
    {
        Serial.println("NFC: el PN532 no responde, revisa la conexion");
        return;
    }

    nfc.SAMConfig();
    startSearch();
    readerReady = true;
    Serial.println("NFC [Listo]");
}

bool readCard(String &uid)
{
    // IRQ en HIGH y nada pendiente: el PN532 sigue buscando, no hay tarjeta.
    if (!readerReady || (!cardWaiting && digitalRead(PN532_IRQ_PIN) == HIGH))
        return false;

    // Hay una tarjeta. Leer su UID y volver a buscar.
    uint8_t bytes[10] = {};
    uint8_t length = 0;
    bool found = nfc.readDetectedPassiveTargetID(bytes, &length);
    startSearch();
    if (!found || (length != 4 && length != 7))
        return false;

    // Convertir el UID a texto, por ejemplo "04A1B2C3"
    uid = "";
    for (uint8_t i = 0; i < length; i++)
    {
        char hex[3];
        sprintf(hex, "%02X", bytes[i]);
        uid += hex;
    }

    // Ignorar la misma tarjeta si sigue sobre el lector
    if (uid == lastUid && millis() - lastUidTime < CARD_REMOVED_TIME_MS)
    {
        lastUidTime = millis();
        return false;
    }

    lastUid = uid;
    lastUidTime = millis();
    Serial.println("NFC: tarjeta " + uid);
    return true;
}
