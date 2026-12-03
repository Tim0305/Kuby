#include <Arduino.h>
#include <ESP_I2S.h>
#include <ESP_SR.h>
#include <esp_partition.h>
#include "voz.h"
#include "comandos_voz.h"
#include "actuadores/tira_led.h" // Animacion "escuchando"
#include "logica/cubiculo.h"
#include "Kuby.h"
#include "pins.h"

static const uint32_t SAMPLE_RATE = 16000;

static I2SClass microphone;
static sr_cmd_t srCommands[NUM_VOICE_COMMANDS];

static bool voiceReady = false; // ESP_SR arranco bien
static bool paused = false;     // true: no escucha (cubiculo no ocupado)

// ESP_SR corre en otra tarea. El callback solo guarda lo que paso y
// updateVoiceCommands() lo procesa en loop().
static volatile bool wakeWordHeard = false;
static volatile bool commandTimeout = false;
static volatile int pendingCommand = 0; // 0 = ninguno

static void onVoiceEvent(sr_event_t event, int commandId, int phraseId)
{
    if (event == SR_EVENT_WAKEWORD)
        wakeWordHeard = true;
    else if (event == SR_EVENT_COMMAND)
        pendingCommand = commandId;
    else if (event == SR_EVENT_TIMEOUT)
        commandTimeout = true;
}

static void clearEvents()
{
    wakeWordHeard = false;
    commandTimeout = false;
    pendingCommand = 0;
}

static void executeVoiceCommand(int id)
{
    if (id < 1 || id > NUM_VOICE_COMMANDS)
        return;

    const VoiceCommand &command = VOICE_COMMANDS[id - 1];
    Serial.printf("Voz: \"%s\"\n", command.phrase);

    if (command.action == VOICE_BRIGHTNESS)
        setLightBrightness(command.value);
    else if (command.action == VOICE_CURTAIN)
        setCurtainLevel(command.value);
}

// Termina de escuchar comandos y vuelve a esperar "Hi ESP".
static void stopListening()
{
    ESP_SR.setMode(SR_MODE_WAKEWORD);
    stopListeningAnimation();
    Serial.println("Voz: esperando \"Hi ESP\"");
}

// La voz solo funciona con el cubiculo ocupado.
static void updatePause()
{
    bool occupied = (kuby.status == KubyStatus::OCCUPIED);

    if (occupied && paused)
    {
        clearEvents();
        ESP_SR.setMode(SR_MODE_WAKEWORD);
        ESP_SR.resume();
        paused = false;
        Serial.println("Voz: activada, esperando \"Hi ESP\"");
    }
    else if (!occupied && !paused)
    {
        ESP_SR.pause();
        stopListeningAnimation();
        paused = true;
        Serial.println("Voz: en pausa (cubiculo no ocupado)");
    }
}

void initVoiceCommands()
{
    if (!psramFound())
    {
        Serial.println("Voz: no hay PSRAM, reconocimiento desactivado");
        return;
    }
    if (esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_ANY, "model") == nullptr)
    {
        Serial.println("Voz: falta la particion 'model' (esp_sr_16.csv), reconocimiento desactivado");
        return;
    }

    // Copiar las frases de comandos_voz.h al formato de ESP_SR
    for (int i = 0; i < NUM_VOICE_COMMANDS; i++)
    {
        srCommands[i].command_id = i + 1;
        strncpy(srCommands[i].str, VOICE_COMMANDS[i].phrase, SR_CMD_STR_LEN_MAX - 1);
        srCommands[i].str[SR_CMD_STR_LEN_MAX - 1] = '\0';
    }

    // 24 bits en ranuras de 32 bits.
    microphone.setPins(MIC_SCK_PIN, MIC_WS_PIN, -1, MIC_SD_PIN);
    microphone.setTimeout(1000);
    if (!microphone.begin(I2S_MODE_STD, SAMPLE_RATE, I2S_DATA_BIT_WIDTH_32BIT,
                          I2S_SLOT_MODE_MONO, I2S_STD_SLOT_LEFT) ||
        !microphone.configureRX(SAMPLE_RATE, I2S_DATA_BIT_WIDTH_32BIT,
                                I2S_SLOT_MODE_MONO, I2S_RX_TRANSFORM_32_TO_16))
    {
        Serial.println("Voz: no se pudo iniciar el microfono");
        return;
    }

    ESP_SR.onEvent(onVoiceEvent);
    if (!ESP_SR.begin(microphone, srCommands, NUM_VOICE_COMMANDS, SR_CHANNELS_MONO, SR_MODE_WAKEWORD, "M"))
    {
        Serial.println("Voz: no se pudo iniciar ESP_SR");
        return;
    }

    voiceReady = true;
    Serial.println("Comandos de voz     [Listo]");
    // updateVoiceCommands() la pone en pausa si el cubiculo no esta ocupado.
}

void updateVoiceCommands()
{
    if (!voiceReady)
        return;

    updatePause();
    if (paused)
        return;

    // "Hi ESP": empezar a escuchar comandos
    if (wakeWordHeard)
    {
        wakeWordHeard = false;
        ESP_SR.setMode(SR_MODE_COMMAND);
        startListeningAnimation();
        Serial.println("Voz: escuchando comandos...");
    }

    // Comando reconocido: ejecutarlo y seguir escuchando hasta el timeout
    int id = pendingCommand;
    if (id != 0)
    {
        pendingCommand = 0;
        ESP_SR.setMode(SR_MODE_COMMAND);
        executeVoiceCommand(id);
    }

    // ~6 s sin comandos: volver a esperar "Hi ESP"
    if (commandTimeout)
    {
        commandTimeout = false;
        stopListening();
    }
}
