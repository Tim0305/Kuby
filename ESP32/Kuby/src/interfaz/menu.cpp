#include <Wire.h>
#include <SSD1306Wire.h>
#include <ESP32Encoder.h>
#include "menu.h"
#include "config.h"
#include "logica/acceso.h"
#include "pins.h"

// La OLED usa el segundo bus I2C (Wire1) porque el primero lo usa el PN532.
static SSD1306Wire display(0x3C, OLED_SDA_PIN, OLED_SCL_PIN, GEOMETRY_128_64, I2C_TWO);
static ESP32Encoder encoder;

enum Screen
{
    SCREEN_OFF,     // Pantalla apagada
    SCREEN_HOURS,   // Lista de horas disponibles
    SCREEN_CONFIRM, // Confirmar / Regresar
    SCREEN_MESSAGE, // Texto corto
};

static Screen currentScreen = SCREEN_OFF;

static int hourOptions[MAX_HOUR_OPTIONS];
static int numHourOptions = 0;
static int selectedHour = 0;        // Opcion marcada en la lista
static bool confirmSelected = true; // En la confirmacion: true = Confirmar, false = Regresar
static String message;

static long previousCount = 0;
static bool previousButton = HIGH;
static unsigned long lastButtonTime = 0;
static unsigned long lastActivityTime = 0; // Ultima vez que se uso o encendio la pantalla

// Dibujar
static String hoursText(int hours)
{
    return String(hours) + (hours == 1 ? " hora" : " horas");
}

// Dibuja una opcion; si esta seleccionada, va en un recuadro blanco.
static void drawOption(int y, const String &text, bool selected)
{
    if (selected)
    {
        display.fillRect(0, y - 1, 128, 12);
        display.setColor(BLACK);
    }
    display.drawString(5, y, String(selected ? "> " : "  ") + text);
    display.setColor(WHITE);
}

static void drawHours()
{
    display.setTextAlignment(TEXT_ALIGN_CENTER);
    display.drawString(64, 0, "Horas disponibles");
    display.drawHorizontalLine(0, 12, 128);

    // Caben 4 opciones; si hay mas, la lista se recorre con la seleccion.
    int first = max(0, selectedHour - 3);
    display.setTextAlignment(TEXT_ALIGN_LEFT);
    for (int i = first; i < numHourOptions && i < first + 4; i++)
        drawOption(15 + (i - first) * 12, hoursText(hourOptions[i]), i == selectedHour);
}

static void drawConfirm()
{
    display.setTextAlignment(TEXT_ALIGN_CENTER);
    display.drawString(64, 0, "Reservar " + hoursText(hourOptions[selectedHour]) + "?");
    display.drawHorizontalLine(0, 12, 128);

    display.setTextAlignment(TEXT_ALIGN_LEFT);
    drawOption(24, "Confirmar", confirmSelected);
    drawOption(38, "Regresar", !confirmSelected);
}

static void drawMessage()
{
    display.setTextAlignment(TEXT_ALIGN_CENTER);
    display.drawStringMaxWidth(64, 24, 128, message);
}

static void draw()
{
    display.clear();
    display.setFont(ArialMT_Plain_10);
    display.setColor(WHITE);

    if (currentScreen == SCREEN_HOURS)
        drawHours();
    else if (currentScreen == SCREEN_CONFIRM)
        drawConfirm();
    else if (currentScreen == SCREEN_MESSAGE)
        drawMessage();

    display.display();
}

// Cambia de pantalla, la enciende y reinicia el tiempo de inactividad.
static void goToScreen(Screen screen)
{
    if (currentScreen == SCREEN_OFF)
        display.displayOn();
    currentScreen = screen;
    lastActivityTime = millis();
    draw();
}

static void turnOffScreen()
{
    // Si el usuario estaba eligiendo, la reservacion se cancela.
    if (currentScreen == SCREEN_HOURS || currentScreen == SCREEN_CONFIRM)
        cancelReservation();

    currentScreen = SCREEN_OFF;
    display.clear();
    display.display();
    display.displayOff();
}

// Encoder
static void onRotate(int steps)
{
    if (currentScreen == SCREEN_HOURS)
        selectedHour = constrain(selectedHour + steps, 0, numHourOptions - 1);
    else if (currentScreen == SCREEN_CONFIRM)
        confirmSelected = !confirmSelected;
}

static void onPress()
{
    if (currentScreen == SCREEN_HOURS)
    {
        confirmSelected = true;
        goToScreen(SCREEN_CONFIRM);
    }
    else if (currentScreen == SCREEN_CONFIRM)
    {
        if (confirmSelected)
            confirmReservation(hourOptions[selectedHour]);
        else
            goToScreen(SCREEN_HOURS);
    }
}

void showHourOptions(const int hours[], int count)
{
    numHourOptions = min(count, MAX_HOUR_OPTIONS);
    for (int i = 0; i < numHourOptions; i++)
        hourOptions[i] = hours[i];
    selectedHour = 0;
    goToScreen(SCREEN_HOURS);
}

void showMessage(const String &text)
{
    message = text;
    goToScreen(SCREEN_MESSAGE);
}

void initMenu()
{
    display.init();
    display.flipScreenVertically();
    turnOffScreen();

    ESP32Encoder::useInternalWeakPullResistors = puType::up;
    encoder.attachFullQuad(ENCODER_DT_PIN, ENCODER_CLK_PIN);
    encoder.setFilter(500);
    encoder.clearCount();
    pinMode(ENCODER_SW_PIN, INPUT_PULLUP);

    Serial.println("Menu [Listo]");
}

void updateMenu()
{
    // Encoder: 4 cuentas = 1 paso. Con la pantalla apagada se ignora.
    long count = encoder.getCount() / 4;
    if (count != previousCount)
    {
        if (currentScreen != SCREEN_OFF)
        {
            onRotate(count - previousCount);
            goToScreen(currentScreen);
        }
        previousCount = count;
    }

    // Boton: detectar cuando se presiona (con antirrebote de 200 ms)
    bool button = digitalRead(ENCODER_SW_PIN);
    if (previousButton == HIGH && button == LOW && millis() - lastButtonTime > 200)
    {
        lastButtonTime = millis();
        if (currentScreen != SCREEN_OFF)
        {
            lastActivityTime = millis();
            onPress();
        }
    }
    previousButton = button;

    // Apagar tras 10 s sin usar el encoder
    if (currentScreen != SCREEN_OFF && millis() - lastActivityTime >= SCREEN_IDLE_TIMEOUT_MS)
        turnOffScreen();
}
