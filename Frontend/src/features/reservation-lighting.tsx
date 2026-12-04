import { useCallback, useRef, useState } from "react"
import type { KeyboardEvent, PointerEvent } from "react"
import { LightbulbIcon } from "@phosphor-icons/react"
import type { Reservacion } from "@/lib/api"
import {
  getDeviceLevels,
  getDeviceRgb,
  updateDeviceLevels,
  updateDeviceRgb
} from "@/lib/api"
import { useRemote } from "@/hooks/use-remote"
import { ActionForm, RemoteState } from "@/features/shared"
import { Slider } from "@/components/ui"
import {
  adjustHueSaturation,
  hexToHueSaturation,
  hsvToHex,
  pointToHueSaturation
} from "@/lib/color-wheel"
import type { HueSaturation } from "@/lib/color-wheel"

export function ColorWheel({
  value,
  onValueChange,
  disabled = false
}: {
  value: HueSaturation | null
  onValueChange?: (value: HueSaturation) => void
  disabled?: boolean
}) {
  const wheel = useRef<HTMLDivElement>(null)
  const activePointer = useRef<number | null>(null)
  const unavailable = disabled || !value || !onValueChange
  const color = value
    ? hsvToHex(value.hue, value.saturation)
    : undefined
  const angle = value ? (value.hue * Math.PI) / 180 : 0
  const markerStyle = value
    ? {
        left: `${50 + Math.cos(angle) * value.saturation * 50}%`,
        top: `${50 + Math.sin(angle) * value.saturation * 50}%`
      }
    : undefined

  function selectAt(event: PointerEvent<HTMLDivElement>) {
    if (unavailable || !wheel.current) return
    onValueChange?.(
      pointToHueSaturation(
        event.clientX,
        event.clientY,
        wheel.current.getBoundingClientRect()
      )
    )
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (unavailable || !value) return
    const next = adjustHueSaturation(value, event.key, event.shiftKey)
    if (!next) return
    event.preventDefault()
    onValueChange?.(next)
  }

  return (
    <div className="mx-auto w-full max-w-64">
      <div
        ref={wheel}
        role={value ? "group" : undefined}
        aria-label={
          value && color
            ? `Selector de color. ${color}, tono ${Math.round(value.hue)} grados, saturación ${Math.round(value.saturation * 100)} por ciento`
            : undefined
        }
        aria-describedby={value ? "color-wheel-help" : undefined}
        aria-disabled={unavailable || undefined}
        tabIndex={value && !unavailable ? 0 : undefined}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (unavailable) return
          event.currentTarget.setPointerCapture(event.pointerId)
          activePointer.current = event.pointerId
          selectAt(event)
        }}
        onPointerMove={(event) => {
          if (activePointer.current === event.pointerId) selectAt(event)
        }}
        onPointerUp={(event) => {
          if (activePointer.current !== event.pointerId) return
          activePointer.current = null
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId)
        }}
        onPointerCancel={() => {
          activePointer.current = null
        }}
        className={`relative aspect-square touch-none rounded-full ${
          unavailable
            ? "cursor-not-allowed opacity-70"
            : "cursor-crosshair focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-visit-accent"
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full shadow-inner"
          style={{
            background:
              "radial-gradient(circle, #fff 0%, transparent 72%), conic-gradient(from 90deg, #ff3b30, #ffcc00, #34c759, #00c7be, #007aff, #af52de, #ff2d55, #ff3b30)"
          }}
        />
        {value && markerStyle && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_8px_rgb(0_0_0/0.55)] ring-1 ring-black/25"
            style={{ ...markerStyle, backgroundColor: color }}
          />
        )}
      </div>
      {value && (
        <p id="color-wheel-help" className="sr-only">
          Usa las flechas izquierda y derecha para cambiar el tono, y arriba y
          abajo para cambiar la saturación. Mantén Shift para hacer ajustes
          mayores.
        </p>
      )}
    </div>
  )
}

export function ReservationLighting({
  reservation
}: {
  reservation: Reservacion
}) {
  const [selected, setSelected] = useState<HueSaturation | null>(null)
  const [published, setPublished] = useState<boolean>()
  const [selectedBrightness, setSelectedBrightness] = useState<number | null>(null)
  const [levelsPublished, setLevelsPublished] = useState<boolean>()
  const canChange = reservation.estado_reservacion === "activa"
  const loadColor = useCallback(
    (signal: AbortSignal) => getDeviceRgb(reservation.id_espacio, signal),
    [reservation.id_espacio]
  )
  const loadLevels = useCallback(
    (signal: AbortSignal) => getDeviceLevels(reservation.id_espacio, signal),
    [reservation.id_espacio]
  )
  const colorResource = useRemote(loadColor)
  const levelsResource = useRemote(loadLevels)
  const levels = levelsResource.data
  if (!["creada", "activa"].includes(reservation.estado_reservacion)) return null
  const saved = colorResource.data
    ? hexToHueSaturation(colorResource.data.color_hex)
    : null
  const value = selected ?? saved
  const hex = value ? hsvToHex(value.hue, value.saturation) : undefined
  const brightness = selectedBrightness ?? levels?.luz

  return (
    <div className="mt-4 border-t border-visit-muted/25 pt-4">
      <div className="rounded-lg border border-visit-muted/20 bg-black/10 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <LightbulbIcon
            aria-hidden="true"
            className="size-5 text-visit-accent"
          />
          <p className="text-sm text-visit-muted">
            Personaliza el color de la luz de tu cubículo
          </p>
        </div>

        <div className="mt-5 grid min-w-0 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start">
          <div className="min-w-0 space-y-5">
            <ColorWheel
              value={value}
              onValueChange={canChange ? setSelected : undefined}
              disabled={!canChange || !colorResource.data}
            />
            <div className="mx-auto w-full max-w-64 space-y-3">
              <RemoteState {...levelsResource} />
              {brightness !== undefined && (
                <>
                  <p className="text-sm font-medium">
                    Brillo de la luz: {brightness}%
                  </p>
                  <Slider
                    aria-label="Brillo de la luz"
                    className="[&_[data-slot=slider-track]]:bg-visit-muted/35 [&_[data-slot=slider-range]]:bg-visit-accent [&_[data-slot=slider-thumb]]:size-4 [&_[data-slot=slider-thumb]]:rounded-full [&_[data-slot=slider-thumb]]:border-2 [&_[data-slot=slider-thumb]]:border-visit-accent"
                    value={[brightness]}
                    onValueChange={(value) =>
                      setSelectedBrightness(
                        typeof value === "number" ? value : value[0]
                      )
                    }
                    min={0}
                    max={100}
                    disabled={!canChange || !levels}
                  />
                  {canChange && levels && (
                    <ActionForm
                      submit="Guardar brillo"
                      successClassName="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-visit-accent"
                      success={
                        levelsPublished === false
                          ? "Brillo guardado; se aplicará cuando el dispositivo esté disponible."
                          : "Brillo enviado al cubículo."
                      }
                      action={async () => {
                        const result = await updateDeviceLevels(
                          reservation.id_espacio,
                          {
                            luz: brightness,
                            cortina: levels.cortina
                          }
                        )
                        setLevelsPublished(result.publicado)
                      }}
                    />
                  )}
                </>
              )}
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="size-9 shrink-0 rounded-full border border-white/40"
                style={hex ? { backgroundColor: hex } : undefined}
              />
              <div>
                <p className="text-sm font-medium">Color seleccionado</p>
                <p className="text-sm text-visit-muted tabular-nums">
                  {hex ?? "Cargando color…"}
                </p>
              </div>
            </div>
            <RemoteState {...colorResource} />
            {canChange
              ? colorResource.data && hex && (
                  <ActionForm
                    submit="Guardar color"
                    successClassName="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-visit-accent"
                    success={
                      published === false
                        ? "Color guardado; se aplicará cuando el dispositivo esté disponible."
                        : "Color enviado al cubículo."
                    }
                    action={async () => {
                      const result = await updateDeviceRgb(
                        reservation.id_espacio,
                        hex
                      )
                      setPublished(result.publicado)
                    }}
                  />
                )
              : <p role="status" className="text-sm text-visit-muted">
                  Registra tu entrada para personalizar la luz durante tu reservación.
                </p>}
          </div>
        </div>
      </div>
    </div>
  )
}
