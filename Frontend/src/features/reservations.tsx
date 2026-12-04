import { useState } from "react"
import { CalendarBlankIcon, ClockIcon } from "@phosphor-icons/react"
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  buttonVariants
} from "@/components/ui"
import {
  cancelReservation,
  createReservation,
  updateReservation
} from "@/lib/api"
import type { ConfiguracionCheckIn, Espacio, Reservacion } from "@/lib/api"
import { CheckInWindow } from "@/features/check-in-tools"
import type { RemoteResult } from "@/hooks/use-remote"
import {
  bookingTimes,
  canCancel,
  canReschedule,
  preferredBookingTimes,
  toLocalInput
} from "@/lib/booking"
import { formatDateTime } from "@/lib/locale"
import {
  ActionForm,
  Choice,
  ConfirmAction,
  FormField,
  LocalTime,
  Modal,
  RefreshButton,
  RemoteState,
  Section,
  Status,
  text
} from "@/features/shared"
import { ReservationLighting } from "@/features/reservation-lighting"

function TimeFields({
  reservation,
  preferredDurationMinutes
}: {
  reservation?: Reservacion
  preferredDurationMinutes?: number | null
}) {
  const durationMinutes = reservation
    ? Math.max(
        1,
        Math.round(
          (new Date(reservation.hora_fin).getTime() -
            new Date(reservation.hora_inicio).getTime()) /
            60_000
        )
      )
    : preferredDurationMinutes ?? 60
  const [start, setStart] = useState(
    reservation
      ? toLocalInput(reservation.hora_inicio)
      : preferredBookingTimes(durationMinutes)?.start ?? ""
  )
  const [duration, setDuration] = useState(String(durationMinutes))
  const durationOptions = [...new Set([30, 60, 90, 120, 180, durationMinutes])]
    .sort((a, b) => a - b)
    .map((minutes) => ({
      value: String(minutes),
      label:
        minutes % 60 === 0
          ? `${minutes / 60} ${minutes === 60 ? "hora" : "horas"}`
          : `${minutes} min`
    }))
  const end = start
    ? new Date(new Date(start).getTime() + Number(duration) * 60_000)
    : undefined
  const endValue = end && Number.isFinite(end.getTime()) ? end.toISOString() : ""

  return (
    <div className="space-y-4">
      <FormField label="Fecha y hora de inicio">
        <Input
          aria-label="Fecha y hora de inicio"
          name="start"
          type="datetime-local"
          required
          value={start}
          onChange={(event) => setStart(event.currentTarget.value)}
        />
      </FormField>
      <FormField label="Duración">
        <Choice
          label="Duración"
          value={duration}
          onChange={setDuration}
          options={durationOptions}
        />
      </FormField>
      <div
        aria-live="polite"
        className="flex items-center gap-3 rounded-(--control-radius) bg-muted/50 p-4"
      >
        <ClockIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <div>
          <p className="text-sm text-muted-foreground">Fin estimado</p>
          <p className="font-medium tabular-nums">
            {endValue ? formatDateTime(endValue) : "Elige la hora de inicio"}
          </p>
        </div>
      </div>
      <input type="hidden" name="end" value={endValue} />
    </div>
  )
}

export function BookingDialog({
  space,
  onClose,
  onBooked,
  checkInSettings,
  preferredDurationMinutes
}: {
  space: Espacio
  onClose: () => void
  onBooked: () => void
  checkInSettings?: ConfiguracionCheckIn
  preferredDurationMinutes?: number | null
}) {
  return (
    <Modal
      title={`Reservar ${space.nombre_espacio}`}
      description={`${space.ubicacion || "Sin ubicación registrada"} · Hasta ${space.capacidad} ${space.capacidad === 1 ? "persona" : "personas"}`}
      onClose={onClose}
    >
      <ActionForm
        submit="Confirmar reservación"
        action={async (values) => {
          await createReservation(
            space.id_espacio,
            bookingTimes(text(values, "start"), text(values, "end"))
          )
        }}
        onDone={() => {
          onBooked()
          onClose()
        }}
      >
        <TimeFields preferredDurationMinutes={preferredDurationMinutes} />
        <p className="text-sm text-muted-foreground">
          Hora local. La disponibilidad se verifica al confirmar.
        </p>
        <CheckInWindow settings={checkInSettings} />
      </ActionForm>
    </Modal>
  )
}

export function CurrentReservation({
  resource,
  checkInSettings
}: {
  resource: RemoteResult<Reservacion | null>
  checkInSettings?: ConfiguracionCheckIn
}) {
  return (
    <Card className="gap-4 border-visit bg-visit py-6 text-visit-foreground">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm text-visit-foreground">
          <CalendarBlankIcon className="size-5 text-visit-accent" />
          Tu reservación
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <RemoteState {...resource} />
        {resource.data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xl font-semibold">
                {resource.data.nombre_espacio}
              </p>
              <Status value={resource.data.estado_reservacion} />
            </div>
            <div className="grid grid-cols-[18px_minmax(0,1fr)] items-baseline gap-2 text-sm">
              <ClockIcon aria-hidden="true" className="mt-0.75 size-4 self-start" />
              <p className="flex flex-col flex-wrap gap-x-2.5 gap-y-1 md:flex-row">
                <LocalTime value={resource.data.hora_inicio} />
                <span aria-hidden="true" className="hidden md:inline">—</span>
                <LocalTime value={resource.data.hora_fin} />
              </p>
            </div>
            <ReservationLighting reservation={resource.data} />
            {resource.data.estado_reservacion === "creada"
              ? <CheckInWindow settings={checkInSettings} />
              : <p className="text-sm">Entrada registrada.{resource.data.check_in_en && <> <LocalTime value={resource.data.check_in_en} /></>}</p>}
          </>
        )}
        {resource.data === null && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-medium">No tienes reservaciones próximas.</p>
              <p className="mt-1 text-sm text-visit-muted">
                Elige un cubículo para reservar.
              </p>
            </div>
            <CalendarBlankIcon className="size-11 shrink-0 text-visit-empty-icon" aria-hidden="true" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function Reservations({
  resource,
  admin,
  onChange
}: {
  resource: RemoteResult<Reservacion[]>
  admin: boolean
  onChange: () => void
}) {
  const [editing, setEditing] = useState<Reservacion>()
  return (
    <Section
      id="reservations"
      title={admin ? "Reservaciones" : "Mis reservaciones"}
      description={
        admin
          ? "Consulta, reprograma o cancela reservaciones."
          : "Consulta tus reservaciones y cambia las próximas."
      }
      action={<RefreshButton {...resource} />}
    >
      <RemoteState {...resource} />
      {resource.data && (
        <Card className="gap-0 py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cubículo</TableHead>
                {admin && <TableHead>ID de usuario</TableHead>}
                <TableHead>Inicio</TableHead>
                <TableHead>Fin</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!resource.data.length && (
                <TableRow>
                  <TableCell
                    colSpan={admin ? 6 : 5}
                    className="py-10 text-center text-muted-foreground"
                  >
                    Aún no hay reservaciones.
                  </TableCell>
                </TableRow>
              )}
              {resource.data.map((reservation) => (
                <TableRow key={reservation.id_reservacion}>
                  <TableCell className="font-medium">
                    {reservation.nombre_espacio ||
                      `Cubículo #${reservation.id_espacio}`}
                  </TableCell>
                  {admin && <TableCell>#{reservation.id_usuario}</TableCell>}
                  <TableCell>
                    <LocalTime value={reservation.hora_inicio} />
                  </TableCell>
                  <TableCell>
                    <LocalTime value={reservation.hora_fin} />
                  </TableCell>
                  <TableCell>
                    <Status value={reservation.estado_reservacion} />
                    {reservation.check_in_en && <p className="mt-1 text-xs text-muted-foreground">Entrada: <LocalTime value={reservation.check_in_en} /></p>}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      {canReschedule(reservation.estado_reservacion) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing(reservation)}
                        >
                          Reprogramar
                        </Button>
                      )}
                      {!admin && reservation.estado_reservacion === "creada" && (
                        <a
                          className={buttonVariants({ size: "sm" })}
                          href={`/api/reservaciones/${reservation.id_reservacion}/check-in`}
                        >
                          Confirmar reservación
                        </a>
                      )}
                      {canCancel(reservation.estado_reservacion) && (
                        <ConfirmAction
                          size="sm"
                          label="Cancelar reservación"
                          description={`Se cancelará la reservación de ${reservation.nombre_espacio || "este cubículo"} y el horario quedará libre.`}
                          action={() =>
                            cancelReservation(reservation.id_reservacion)
                          }
                          onDone={onChange}
                        />
                      )}
                      {!canCancel(reservation.estado_reservacion) && (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {editing && (
        <Modal
          title="Reprogramar reservación"
          description={`${editing.nombre_espacio} · La disponibilidad se verifica al guardar.`}
          onClose={() => setEditing(undefined)}
        >
          <ActionForm
            action={async (values) => {
              await updateReservation(
                editing.id_reservacion,
                bookingTimes(text(values, "start"), text(values, "end"))
              )
            }}
            onDone={() => {
              setEditing(undefined)
              onChange()
            }}
          >
            <TimeFields reservation={editing} />
          </ActionForm>
        </Modal>
      )}
    </Section>
  )
}
