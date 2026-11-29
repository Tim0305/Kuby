#pragma once

// Buzzer para avisar al usuario. Ninguna funcion usa delay().

void initBuzzer();
void updateBuzzer();      // Llamar en loop(), toca el segundo pitido cuando toca
void playAcceptedSound(); // Un pitido agudo
void playRejectedSound(); // Dos pitidos graves
