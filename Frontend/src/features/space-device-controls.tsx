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
  const [colorPublished, setColorPublished] = useState<boolean>()
  const [levelsPublished, setLevelsPublished] = useState<boolean>()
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
                  ? "Dispositivo configurado, pero desconectado"
                  : "Este cubículo no tiene un dispositivo configurado"}
            </p>
            <RefreshButton reload={device.reload} loading={device.loading} />
          </div>
        )}
        {connected && (
          <div className="space-y-5 rounded-(--surface-radius) border border-border bg-card p-4 sm:p-5">
            <p className="text-sm text-muted-foreground">
              Estos controles no muestran los ajustes actuales del dispositivo.
            </p>
            <ActionForm
              submit="Aplicar color"
              success={
                colorPublished === false
                  ? "Color guardado; se aplicará cuando el dispositivo esté disponible."
                  : "Color aplicado."
              }
              action={async () => {
                const result = await updateDeviceRgb(space.id_espacio, color)
                setColorPublished(result.publicado)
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
              submit="Aplicar brillo y cortina"
              success={
                levelsPublished === false
                  ? "Ajustes guardados; se aplicarán cuando el dispositivo esté disponible."
                  : "Ajustes aplicados."
              }
              action={async () => {
                const result = await updateDeviceLevels(space.id_espacio, {
                  luz: brightness,
                  cortina: curtain
                })
                setLevelsPublished(result.publicado)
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
