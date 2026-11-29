#pragma once

// Sensor DHT11: lee temperatura y humedad y las guarda en "kuby".
void initEnvironmentSensor();
void updateEnvironmentSensor(); // Llamar en loop()
