import { useCallback, useState } from "react"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent
} from "@/components/ui/chart"
import { getDeviceState, getReadings, getSensorState, sendLevels } from "@/lib/api"
import type { Espacio, Sensor } from "@/lib/api"
import { useRemote } from "@/hooks/use-remote"
import { Choice, LocalTime, RemoteState, Section } from "@/features/shared"
import { formatDateTime, formatNumber, formatTime } from "@/lib/locale"

const sensorLabels: Record<Sensor, { label: string; unit: string }> = {
  temperatura: { label: "Temperatura", unit: "°C" },
  humedad: { label: "Humedad", unit: "%" },
  proximidad: { label: "Presencia", unit: "" }
}
const sensors = Object.keys(sensorLabels) as Sensor[]

function readingValue(sensor: Sensor, value: number) {
  return sensor === "proximidad"
    ? Number(value) === 1
      ? "Presencia detectada"
      : "Sin presencia detectada"
    : `${formatNumber(Number(value), { maximumFractionDigits: 1 })} ${sensorLabels[sensor].unit}`
}

function DeviceControls({ spaceId }: { spaceId: number }) {
  const loadDevice = useCallback(
    (signal: AbortSignal) => getDeviceState(spaceId, signal),
    [spaceId]
  )
  const dispositivo = useRemote(loadDevice, 5_000)
  const [niveles, setNiveles] = useState({ luz: 0, cortina: 0 })
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState("")

  async function enviar() {
    setEnviando(true)
    setMensaje("")
    try {
      await sendLevels(spaceId, niveles)
      setMensaje("Orden publicada por MQTT. Comprueba el resultado en el ESP32.")
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo enviar la orden.")
      dispositivo.reload()
    } finally {
      setEnviando(false)
    }
  }

  if (!dispositivo.data?.configurado) return <RemoteState {...dispositivo} />

  return (
    <Card>
      <CardHeader>
        <CardTitle>Luz y cortina</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <RemoteState {...dispositivo} />
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          void enviar()
        }}>
          {(["luz", "cortina"] as const).map((campo) => (
            <label key={campo} className="grid gap-2 text-sm">
              <span>{campo === "luz" ? "Luz" : "Cortina"} {niveles[campo]} %</span>
              <input
                type="range"
                min={0}
                max={100}
                value={niveles[campo]}
                onChange={(event) => {
                  const valor = Number(event.currentTarget.value)
                  setNiveles((prev) => ({ ...prev, [campo]: valor }))
                }}
                className="w-full accent-primary"
              />
            </label>
          ))}
          <Button type="submit" disabled={enviando || !dispositivo.data.brokerConectado}>
            {enviando ? "Enviando…" : "Enviar niveles"}
          </Button>
        </form>
        {!dispositivo.data.brokerConectado && (
          <p className="text-sm text-muted-foreground">El backend está desconectado del broker MQTT.</p>
        )}
        {mensaje && <p role="status" className="text-sm">{mensaje}</p>}
      </CardContent>
    </Card>
  )
}

function SensorDetails({ spaceId, admin }: { spaceId: number; admin: boolean }) {
  const [sensor, setSensor] = useState<Sensor>("temperatura")
  const loadState = useCallback(
    (signal: AbortSignal) => getSensorState(spaceId, signal),
    [spaceId]
  )
  const loadReadings = useCallback(
    (signal: AbortSignal) => getReadings(sensor, spaceId, signal),
    [spaceId, sensor]
  )
  const state = useRemote(loadState, 60_000)
  const readings = useRemote(loadReadings, 60_000)
  const points = readings.data
    ? [...readings.data]
        .reverse()
        .map((row) => ({ ...row, valor: Number(row.valor) }))
    : []
  return (
    <div className="space-y-4">
      {admin && <DeviceControls spaceId={spaceId} />}
      <RemoteState {...state} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:gap-4">
        {sensors.map((sensor) => {
          const reading = state.data?.find((row) => row.tipo_sensor === sensor)
          return (
            <Card key={sensor} className="gap-2 [--card-spacing:16px] md:gap-3 xl:[--card-spacing:24px]">
              <CardHeader>
                <CardTitle className="text-[13px] text-muted-foreground">{sensorLabels[sensor].label}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 md:block md:space-y-2">
                <p className={`font-medium leading-[1.3] tabular-nums ${sensor === "proximidad" ? "text-xl tracking-[-0.025em]" : "text-[28px] tracking-[-0.04em] md:text-[clamp(22px,2.3vw,30px)]"}`}>
                  {reading ? readingValue(sensor, reading.valor) : "—"}
                </p>
                <p className="text-[13px] text-muted-foreground">
                  {reading ? (
                    <LocalTime value={reading.registrado_en} />
                  ) : (
                    "Aún no hay lecturas"
                  )}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Lecturas recientes</CardTitle>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Últimas 50 lecturas · Actualización cada minuto con la pestaña visible.
            </p>
          </div>
          <div className="w-44">
            <Choice
              label="Historial del sensor"
              value={sensor}
              onChange={(value) => setSensor(value as Sensor)}
              options={sensors.map((value) => ({
                value,
                label: sensorLabels[value].label
              }))}
            />
          </div>
        </CardHeader>
        <CardContent>
          <RemoteState {...readings} />
          {readings.data?.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Sin lecturas de {sensorLabels[sensor].label.toLowerCase()} en este cubículo.
            </p>
          )}
          {points.length > 0 && (
            <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start">
              <div className="min-w-0 xl:sticky xl:top-6">
                <ChartContainer
                  config={{
                    valor: {
                      label: sensorLabels[sensor].label,
                      color: "var(--chart-1)"
                    }
                  }}
                  className="h-56 w-full"
                  aria-label={`Historial de ${sensorLabels[sensor].label.toLowerCase()}`}
                >
                  <LineChart
                    accessibilityLayer
                    data={points}
                    margin={{ left: 8, right: 16, top: 12, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="fecha"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={40}
                      tickFormatter={(value: string) => formatTime(value)}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={56}
                      domain={sensor === "proximidad" ? [0, 1] : ["auto", "auto"]}
                      allowDecimals={sensor !== "proximidad"}
                      tickFormatter={(value: number) => formatNumber(value)}
                      unit={sensorLabels[sensor].unit}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          labelFormatter={(_, payload) =>
                            formatDateTime(String(payload[0]?.payload?.fecha))
                          }
                        />
                      }
                    />
                    <Line
                      dataKey="valor"
                      type={sensor === "proximidad" ? "stepAfter" : "linear"}
                      stroke="var(--color-valor)"
                      strokeWidth={2}
                      dot={points.length === 1}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ChartContainer>
              </div>
              <div className="overflow-hidden rounded-(--control-radius) border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Últimas 10 lecturas</TableHead>
                    <TableHead className="text-right">
                      {sensorLabels[sensor].label}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {readings.data?.slice(0, 10).map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="py-2.5">
                        <LocalTime value={row.fecha} />
                      </TableCell>
                      <TableCell className="py-2.5 text-right tabular-nums">
                        {readingValue(sensor, row.valor)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export function Sensors({ spaces, admin }: { spaces: Espacio[]; admin: boolean }) {
  const [selected, setSelected] = useState("")
  const spaceId = spaces.some((space) => String(space.id_espacio) === selected)
    ? Number(selected)
    : spaces[0]?.id_espacio
  return (
    <Section
      id="sensors"
      title="Condiciones de los cubículos"
      description="Últimas mediciones. No indican disponibilidad para reservar."
      action={
        spaces.length > 0 && (
          <div className="w-full md:w-56">
            <Choice
              label="Cubículo para consultar lecturas"
              value={String(spaceId)}
              onChange={setSelected}
              options={spaces.map((space) => ({
                value: String(space.id_espacio),
                label: space.nombre_espacio
              }))}
            />
          </div>
        )
      }
    >
      {spaceId ? (
        <SensorDetails key={spaceId} spaceId={spaceId} admin={admin} />
      ) : (
        <Card>
          <CardContent className="py-6 text-sm text-muted-foreground">
            Aún no hay cubículos para consultar.
          </CardContent>
        </Card>
      )}
    </Section>
  )
}
