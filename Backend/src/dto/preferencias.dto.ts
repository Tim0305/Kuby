import { z } from "zod";

export const PreferenciasConfortDto = z.strictObject({
  color_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  posicion_cortina: z.number().int().min(1).max(100),
});

export type PreferenciasConfort = z.infer<typeof PreferenciasConfortDto>;