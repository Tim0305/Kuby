#pragma once

// -----------------------------------------------------------------------------
// Comandos de voz del cubiculo (ESP_SR).
// El id de cada comando es su posicion + 1.
// -----------------------------------------------------------------------------

enum VoiceAction
{
    VOICE_BRIGHTNESS, // value = brillo de la tira LED (0-100 %)
    VOICE_CURTAIN,    // value = nivel de la cortina (0-100 %)
};

struct VoiceCommand
{
    const char *phrase;
    VoiceAction action;
    int value;
};

const VoiceCommand VOICE_COMMANDS[] = {
    {"Turn off the light", VOICE_BRIGHTNESS, 0},
    {"Set brightness to low", VOICE_BRIGHTNESS, 25},
    {"Set brightness to medium", VOICE_BRIGHTNESS, 50},
    {"Set brightness to high", VOICE_BRIGHTNESS, 75},
    {"Set maximum brightness", VOICE_BRIGHTNESS, 100},
    {"Open the curtains", VOICE_CURTAIN, 100},
    {"Close the curtains", VOICE_CURTAIN, 0},
    {"Open the curtains halfway", VOICE_CURTAIN, 50},
};

const int NUM_VOICE_COMMANDS = sizeof(VOICE_COMMANDS) / sizeof(VOICE_COMMANDS[0]);
