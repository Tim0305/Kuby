import { useCallback, useState } from "react"
import { Input, Slider } from "@/components/ui"
import {
  ActionForm,
  FormField,
  RefreshButton,
  RemoteState
} from "@/features/shared"
import { useRemote } from "@/hooks/use-remote"
import {
  getDeviceStatus,
  updateDeviceLevels,
  updateDeviceRgb
} from "@/lib/api"
import type { Espacio } from "@/lib/api"

export function SpaceDeviceControls({ space }: { space: Espacio }) {
  const [color, setColor] = useState("#ffffff")
  const [brightness, setBrightness] = useState(70)
  const [curtain, setCurtain] = useState(1)
  const loadStatus = useCallback(
    (signal: AbortSignal) => getDeviceStatus(space.id_espacio, signal),
    [space.id_espacio]
  )
  const device = useRemote(loadStatus, 30_000)
  const connected = device.data?.configurado && device.data.brokerConectado

  return (
    <details className="w-full border-t border-border pt-4">
      <summary className="flex min-h-11 cursor-pointer items-center rounded-(--control-radius) px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        Controles del dispositivo
      </summary>
      <div className="mt-4 space-y-4">
        <RemoteState {...device} />
        {device.data && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${connected ? "bg-status-positive-foreground" : "bg-status-caution-foreground"}`}
              />
              {connected
                ? "Dispositivo conectado"
                : device.data.configurado
                  ? "Dispositivo configurado, sin conexión al broker"
                  : "Este cubículo no tiene un dispositivo configurado"}
            </p>
            <RefreshButton reload={device.reload} loading={device.loading} />
          </div>
        )}
        {connected && (
          <div className="space-y-5 rounded-(--surface-radius) border border-border bg-card p-4 sm:p-5">
            <p className="text-sm text-muted-foreground">
              El dispositivo no informa sus valores actuales; estos controles envían los valores que elijas.
            </p>
            <ActionForm
              submit="Enviar color"
              success="Color enviado al cubículo."
              action={async () => {
                await updateDeviceRgb(space.id_espacio, {
                  red: Number.parseInt(color.slice(1, 3), 16),
                  green: Number.parseInt(color.slice(3, 5), 16),
                  blue: Number.parseInt(color.slice(5, 7), 16)
                })
              }}
            >
              <FormField label="Color RGB">
                <Input
                  aria-label="Color RGB"
                  type="color"
                  className="h-12 cursor-pointer p-1.5"
                  value={color}
                  onChange={(event) => setColor(event.currentTarget.value)}
                />
              </FormField>
            </ActionForm>
            <ActionForm
              submit="Enviar brillo y cortina"
              success="Brillo y posición de cortina enviados."
              action={async () => {
                await updateDeviceLevels(space.id_espacio, {
                  luz: brightness,
                  cortina: curtain
                })
              }}
            >
              <FormField label={`Brillo de la luz: ${brightness}%`}>
                <Slider
                  aria-label="Brillo de la luz"
                  value={[brightness]}
                  onValueChange={(value) =>
                    setBrightness(typeof value === "number" ? value : value[0])
                  }
                  min={0}
                  max={100}
                />
              </FormField>
              <FormField label={`Apertura de la cortina: ${curtain}%`}>
                <Slider
                  aria-label="Apertura de la cortina"
                  value={[curtain]}
                  onValueChange={(value) =>
                    setCurtain(typeof value === "number" ? value : value[0])
                  }
                  min={0}
                  max={100}
                />
              </FormField>
            </ActionForm>
          </div>
        )}
      </div>
    </details>
  )
}
