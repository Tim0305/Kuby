import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { authRouter } from "./routes/auth.routes.js";
import { lecturasRouter } from "./routes/lecturas.routes.js";
import { manejadorErrores } from "./middleware/errores.js";
import { usuariosRouter } from "./routes/usuarios.routes.js";
import { espaciosRouter } from "./routes/espacios.routes.js";
import { reservacionesRouter } from "./routes/reservaciones.routes.js";
import { accesosRouter } from "./routes/accesos.routes.js";
import { preferenciasRouter } from "./routes/preferencias.routes.js";
import { iniciarTareaEstados } from "./services/reservaciones.js";
import { dispositivosRouter } from "./routes/dispositivos.routes.js";
import { checkInRouter } from "./routes/check-in.routes.js";
import { config } from "./config.js";
import { sincronizarMqtt } from "./services/mqtt-sync.js";


const app = express();
app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use("/api/auth", authRouter);
app.use("/api/usuarios", usuariosRouter);   
app.use("/api", lecturasRouter);
app.use("/api/reservaciones", reservacionesRouter); 
app.use("/api/check-in", checkInRouter);
app.use("/api/espacios", dispositivosRouter);
app.use("/api/espacios", espaciosRouter);
app.use("/api/accesos", accesosRouter); 
app.use("/api/preferencias", preferenciasRouter); // <- Nueva ruta


app.use(manejadorErrores); // siempre al final

app.listen(3001, config.apiHost, () => {
  console.log("API en http://localhost:3001");
  iniciarTareaEstados(sincronizarMqtt);
});
