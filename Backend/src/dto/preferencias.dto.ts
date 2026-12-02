import { z } from "zod";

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

export type ActualizarRgbDto = z.infer<typeof ActualizarRgbDto>;