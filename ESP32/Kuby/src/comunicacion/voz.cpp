#include <Arduino.h>
#include <ESP_I2S.h>
#include <ESP_SR.h>
#include <esp_partition.h>
#include "voz.h"
#include "comandos_voz.h"
#include "actuadores/cortina.h"
#include "pins.h"
#include "actuadores/tira_led.h"

static const uint32_t SAMPLE_RATE = 16000;

static I2SClass microphone;
static sr_cmd_t srCommands[NUM_VOICE_COMMANDS];

// ESP_SR corre en otra tarea. Aqui solo se guarda el comando y loop() lo ejecuta.
static volatile int pendingCommand = 0; // 0 = ninguno

static void onVoiceRecognized(sr_event_t event, int commandId, int phraseId)
{
    if (event == SR_EVENT_COMMAND)
        pendingCommand = commandId;

    // Seguir escuchando despues de cada comando o tiempo de espera.
    ESP_SR.setMode(SR_MODE_COMMAND);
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

    ESP_SR.onEvent(onVoiceRecognized);
    if (!ESP_SR.begin(microphone, srCommands, NUM_VOICE_COMMANDS, SR_CHANNELS_MONO, SR_MODE_COMMAND, "M"))
    {
        Serial.println("Voz: no se pudo iniciar ESP_SR");
        return;
    }

    Serial.println("Comandos de voz     [Listo]");
}

void updateVoiceCommands()
{
    int id = pendingCommand;
    if (id == 0)
        return;
    pendingCommand = 0;

    if (id < 1 || id > NUM_VOICE_COMMANDS)
        return;

    const VoiceCommand &command = VOICE_COMMANDS[id - 1];
    Serial.printf("Voz: \"%s\"\n", command.phrase);

    if (command.action == VOICE_BRIGHTNESS)
        setStripBrightness(command.value);
    else if (command.action == VOICE_CURTAIN)
        moveCurtain(command.value);
}
