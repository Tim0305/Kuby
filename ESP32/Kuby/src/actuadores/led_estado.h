#pragma once

// LED RGB que indica el estado del cubiculo:
// verde = disponible, rojo = ocupado/reservado.
void initStatusLed();
void updateStatusLed(); // Llamar en loop(), lee kuby.status
