import { useEffect, useState } from "react"
import type { ComponentProps } from "react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Slider
} from "@/components/ui"
import { PasswordInput } from "@/components/password-input"
import { ColorWheel } from "@/features/reservation-lighting"
import {
  deletePhoto,
  updateProfile,
  updateUserPreferences,
  uploadPhoto
} from "@/lib/api"
import type { Espacio, PreferenciasUsuario, Usuario } from "@/lib/api"
import { validatePhoto } from "@/lib/booking"
import { hexToHueSaturation, hsvToHex } from "@/lib/color-wheel"
import {
  ActionForm,
  Choice,
  ConfirmAction,
  FormField,
  LocalTime,
  RemoteState,
  Section,
  text
} from "@/features/shared"
import type { RemoteResult } from "@/hooks/use-remote"

// Keep the native file picker while giving its visible controls Spanish text.
function PhotoInput({ fileName, ...props }: ComponentProps<typeof Input> & { fileName: string }) {
  return (
    <div className="relative flex h-10 min-h-11 min-w-0 items-center gap-2 rounded-(--control-radius) border border-input bg-background px-2.5 text-[13px] focus-within:outline-2 focus-within:outline-ring">
      <Input {...props} type="file" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <span aria-hidden="true" className="shrink-0 bg-muted px-2 py-1 font-medium">Seleccionar archivo</span>
      <span aria-hidden="true" className="min-w-0 truncate text-muted-foreground">{fileName || "Sin archivo"}</span>
    </div>
  )
}

export function Profile({
  user,
  onUserChange,
  preferences,
  spaces
}: {
  user: Usuario
  onUserChange: (user: Usuario) => void
  preferences: RemoteResult<PreferenciasUsuario | null>
  spaces: Espacio[]
}) {
  const [photoVersion, setPhotoVersion] = useState(0)
  const [photoName, setPhotoName] = useState("")
  const [editingPreferences, setEditingPreferences] = useState(false)
  const [color, setColor] = useState("#ffffff")
  const [brightness, setBrightness] = useState(70)
  const [curtain, setCurtain] = useState(0)
  const [temperature, setTemperature] = useState(24)
  const [preferredDuration, setPreferredDuration] = useState<number | null>(null)
  const [preferredSpaceId, setPreferredSpaceId] = useState<number | null>(null)
  const reloadPreferences = preferences.reload
  function editPreferences() {
    setColor(preferences.data?.color_hex ?? "#ffffff")
    setBrightness(preferences.data?.luz ?? 70)
    setCurtain(preferences.data?.cortina ?? 0)
    setTemperature(preferences.data?.temperatura ?? 24)
    setPreferredDuration(
      preferences.data?.duracion_preferida_minutos ?? null
    )
    setPreferredSpaceId(preferences.data?.id_espacio_preferido ?? null)
    setEditingPreferences(true)
  }
  const spaceOptions = [
    { value: "none", label: "Sin preferencia" },
    ...(preferences.data?.id_espacio_preferido !== null &&
    preferences.data?.id_espacio_preferido !== undefined &&
    !spaces.some(
      (space) => space.id_espacio === preferences.data?.id_espacio_preferido
    )
      ? [{
          value: String(preferences.data.id_espacio_preferido),
          label:
            preferences.data.nombre_espacio_preferido ??
            `Cubículo #${preferences.data.id_espacio_preferido} (no disponible)`
        }]
      : []),
    ...spaces.map((space) => ({
      value: String(space.id_espacio),
      label: `${space.nombre_espacio} · #${space.id_espacio}${space.estado_espacio === "activo" ? "" : " (no disponible)"}`
    }))
  ]
  useEffect(() => {
    const reloadOnOpen = () => {
      if (window.location.hash === "#preferences") reloadPreferences()
    }
    window.addEventListener("hashchange", reloadOnOpen)
    return () => window.removeEventListener("hashchange", reloadOnOpen)
  }, [reloadPreferences])
  return (
    <>
      <Section
        id="profile"
        title="Mi perfil"
        description={`${user.matricula} · ${user.rol === "superadmin" ? "Superadministrador" : user.rol === "admin" ? "Administrador" : "Usuario"}`}
      >
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader className="border-b border-border pb-5">
            <CardTitle>Datos personales</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm
              action={async (values) => {
                onUserChange(
                  await updateProfile(user.id_usuario, {
                    nombre: text(values, "nombre"),
                    apellido: text(values, "apellido")
                  })
                )
              }}
              success="Perfil actualizado."
            >
              <FormField label="Nombre">
                <Input
                  aria-label="Nombre del perfil"
                  name="nombre"
                  required
                  maxLength={100}
                  defaultValue={user.nombre}
                />
              </FormField>
              <FormField label="Apellido">
                <Input
                  aria-label="Apellido del perfil"
                  name="apellido"
                  required
                  maxLength={100}
                  defaultValue={user.apellido}
                />
              </FormField>
            </ActionForm>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="border-b border-border pb-5">
            <CardTitle>Cambiar contraseña</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm
              submit="Actualizar contraseña"
              resetOnSuccess
              success="Contraseña actualizada."
              action={async (values) => {
                const password = String(values.get("password") ?? "")
                if (password !== values.get("confirm"))
                  throw new Error("Las contraseñas no coinciden.")
                await updateProfile(user.id_usuario, {
                  password,
                  password_actual: String(values.get("current") ?? "")
                })
              }}
            >
              <FormField label="Contraseña actual">
                <PasswordInput
                  aria-label="Contraseña actual"
                  name="current"
                  autoComplete="current-password"
                  required
                  maxLength={72}
                />
              </FormField>
              <FormField label="Nueva contraseña" hint="De 8 a 72 caracteres.">
                <PasswordInput
                  aria-label="Nueva contraseña"
                  name="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                />
              </FormField>
              <FormField label="Confirmar nueva contraseña">
                <PasswordInput
                  aria-label="Confirmar nueva contraseña"
                  name="confirm"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                />
              </FormField>
            </ActionForm>
          </CardContent>
        </Card>
        <Card className="md:col-span-2 xl:col-span-1">
          <CardHeader className="border-b border-border pb-5">
            <CardTitle>Foto de perfil</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Avatar className="size-16 outline -outline-offset-1 outline-black/10 dark:outline-white/10">
              {user.tiene_foto && (
                <AvatarImage
                  src={`/api/usuarios/${user.id_usuario}/foto?v=${photoVersion}`}
                  alt={`${user.nombre} ${user.apellido}`}
                />
              )}
              <AvatarFallback>
                {user.nombre[0]}
                {user.apellido[0]}
              </AvatarFallback>
            </Avatar>
            <ActionForm
              submit="Subir foto"
              resetOnSuccess
              success="Foto actualizada."
              action={async (values) => {
                const file = values.get("foto")
                if (!(file instanceof File))
                  throw new Error("Elige una foto.")
                validatePhoto(file)
                await uploadPhoto(user.id_usuario, file)
                setPhotoName("")
                setPhotoVersion((value) => value + 1)
                onUserChange({ ...user, tiene_foto: true })
              }}
            >
              <FormField label="Elegir foto" hint="JPG o PNG, hasta 2 MB.">
                <PhotoInput
                  aria-label="Elegir foto"
                  fileName={photoName}
                  onChange={(event) => setPhotoName(event.currentTarget.files?.[0]?.name ?? "")}
                  name="foto"
                  accept="image/jpeg,image/png"
                  required
                />
              </FormField>
            </ActionForm>
            {user.tiene_foto && (
              <ConfirmAction
                label="Eliminar foto"
                description="Se eliminará tu foto de perfil y se mostrarán tus iniciales."
                action={async () => {
                  await deletePhoto(user.id_usuario)
                  onUserChange({ ...user, tiene_foto: false })
                }}
                onDone={() => setPhotoVersion((value) => value + 1)}
              />
            )}
          </CardContent>
        </Card>
        </div>
      </Section>
      <Section
        id="preferences"
        title="Mis preferencias"
        description="La duración y el cubículo se sugieren al reservar. La luz, la cortina y la temperatura se aplican durante tu reservación."
      >
        <Card>
          <CardContent className="space-y-4">
            <RemoteState {...preferences} />
            {preferences.data && !editingPreferences ? (
              <>
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <dt className="text-sm text-muted-foreground">Color de luz</dt>
                    <dd className="flex items-center gap-2 font-medium tabular-nums">
                      <span
                        aria-hidden="true"
                        className="size-5 rounded-full border border-border"
                        style={{ backgroundColor: preferences.data.color_hex }}
                      />
                      {preferences.data.color_hex}
                    </dd>
                  </div>
                  <div className="space-y-2">
                    <dt className="text-sm text-muted-foreground">Brillo</dt>
                    <dd className="font-medium tabular-nums">{preferences.data.luz}%</dd>
                  </div>
                  <div className="space-y-2">
                    <dt className="text-sm text-muted-foreground">Cortina</dt>
                    <dd className="font-medium tabular-nums">{preferences.data.cortina}%</dd>
                  </div>
                  <div className="space-y-2">
                    <dt className="text-sm text-muted-foreground">Temperatura</dt>
                    <dd className="font-medium tabular-nums">{preferences.data.temperatura} °C</dd>
                  </div>
                  <div className="space-y-2">
                    <dt className="text-sm text-muted-foreground">Duración preferida</dt>
                    <dd className="font-medium tabular-nums">
                      {preferences.data.duracion_preferida_minutos === null
                        ? "Sin preferencia"
                        : `${preferences.data.duracion_preferida_minutos} min`}
                    </dd>
                  </div>
                  <div className="space-y-2">
                    <dt className="text-sm text-muted-foreground">Cubículo preferido</dt>
                    <dd className="font-medium">
                      {preferences.data.nombre_espacio_preferido ?? "Sin preferencia"}
                      {preferences.data.estado_espacio_preferido &&
                        preferences.data.estado_espacio_preferido !== "activo" &&
                        <span className="ml-1 text-sm text-muted-foreground">
                          (no disponible)
                        </span>}
                    </dd>
                  </div>
                </dl>
                <p className="text-sm text-muted-foreground">
                  Último ajuste: <LocalTime value={preferences.data.actualizado_en} />
                </p>
                <Button variant="outline" onClick={editPreferences}>
                  Editar preferencias
                </Button>
              </>
            ) : !preferences.loading && !preferences.error && !editingPreferences ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Aún no hay preferencias guardadas.
                </p>
                <Button variant="outline" onClick={editPreferences}>
                  Configurar preferencias
                </Button>
              </>
            ) : null}
            {editingPreferences && (
              <ActionForm
                submit="Guardar preferencias"
                success="Preferencias guardadas."
                action={async () => {
                  await updateUserPreferences({
                    color_hex: color,
                    luz: brightness,
                    cortina: curtain,
                    temperatura: temperature,
                    duracion_preferida_minutos: preferredDuration,
                    id_espacio_preferido: preferredSpaceId
                  })
                  reloadPreferences()
                }}
              >
                <div className="grid gap-6 sm:grid-cols-2 sm:items-center">
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Color de luz</p>
                    <ColorWheel
                      value={hexToHueSaturation(color)}
                      onValueChange={(value) =>
                        setColor(hsvToHex(value.hue, value.saturation))
                      }
                    />
                    <p className="text-center text-sm text-muted-foreground tabular-nums">
                      {color}
                    </p>
                  </div>
                  <div className="space-y-4">
                    <FormField label={`Brillo de la luz: ${brightness}%`}>
                      <Slider
                        aria-label="Brillo de la luz"
                        value={[brightness]}
                        onValueChange={(value) =>
                          setBrightness(
                            typeof value === "number" ? value : value[0]
                          )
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
                          setCurtain(
                            typeof value === "number" ? value : value[0]
                          )
                        }
                        min={0}
                        max={100}
                      />
                    </FormField>
                    <FormField label={`Temperatura: ${temperature} °C`}>
                      <Slider
                        aria-label="Temperatura"
                        value={[temperature]}
                        onValueChange={(value) =>
                          setTemperature(
                            typeof value === "number" ? value : value[0]
                          )
                        }
                        min={16}
                        max={30}
                      />
                    </FormField>
                  </div>
                </div>
                <FormField
                  label="Duración preferida (minutos)"
                  hint="Deja vacío si no quieres sugerir una duración."
                >
                  <Input
                    aria-label="Duración preferida (minutos)"
                    type="number"
                    min={1}
                    max={65535}
                    step={1}
                    value={preferredDuration ?? ""}
                    onChange={(event) => {
                      const value = event.currentTarget.value
                      setPreferredDuration(value ? Number(value) : null)
                    }}
                  />
                </FormField>
                <FormField label="Cubículo preferido">
                  <Choice
                    label="Cubículo preferido"
                    value={
                      preferredSpaceId === null
                        ? "none"
                        : String(preferredSpaceId)
                    }
                    onChange={(value) =>
                      setPreferredSpaceId(value === "none" ? null : Number(value))
                    }
                    options={spaceOptions}
                  />
                </FormField>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingPreferences(false)}
                >
                  Cancelar
                </Button>
              </ActionForm>
            )}
          </CardContent>
        </Card>
      </Section>
    </>
  )
}
