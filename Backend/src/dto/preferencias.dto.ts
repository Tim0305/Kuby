import { z } from "zod";

const porcentaje = z
  .number()
  .int("Debe ser un número entero")
  .min(0, "El valor mínimo es 0")
  .max(100, "El valor máximo es 100");

export const ActualizarRgbDto = z.strictObject({
  color_hex: z
    .string()
    .trim()
    .regex(
      /^#[0-9A-Fa-f]{6}$/,
      "El color debe ser un código hexadecimal válido con formato #RRGGBB"
    )
    .transform((val) => val.toUpperCase()),
});

export const ActualizarNivelesDto = z.strictObject({
  luz: porcentaje,
  cortina: porcentaje,
});

export type ActualizarRgbDto = z.infer<typeof ActualizarRgbDto>;
export type ActualizarNivelesDto = z.infer<typeof ActualizarNivelesDto>;