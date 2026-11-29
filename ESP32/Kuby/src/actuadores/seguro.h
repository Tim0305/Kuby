#pragma once

// Seguro (candado) del cubiculo, movido por un servo.
void initLock();
void openLock();  // Servo a LOCK_OPEN_DEGREES
void closeLock(); // Servo a LOCK_CLOSED_DEGREES
