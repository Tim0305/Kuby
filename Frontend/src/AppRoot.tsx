import { lazy, Suspense, useEffect, useState } from "react"
import { AuthPage } from "@/components/auth-page"
import { AuthShell } from "@/components/auth-shell"
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from "@/components/ui"
import { ApiError, getCurrentUser } from "@/lib/api"
import type { Usuario } from "@/lib/api"
import { authRedirect } from "@/lib/auth-routing"
import { checkInQR } from "@/lib/api";
import { getPendingCheckIn } from "@/lib/auth-routing";
import { useRef } from "react";

const App = lazy(() => import("@/App"))

type Session =
  | { status: "loading" }
  | { status: "ready"; user: Usuario | null }
  | { status: "error"; message: string }

export default function AppRoot() {
  const [session, setSession] = useState<Session>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)
  const [qrResult, setQrResult] = useState<{ ok: boolean; message: string } | null>(null);

  const qrProcesado = useRef(false);

  useEffect(() => {
    const controller = new AbortController()

    function finish(user: Usuario | null) {
      if (controller.signal.aborted) return
      const redirect = authRedirect(window.location.pathname, user)
      if (redirect) {
        window.location.replace(redirect)
      } else {
        setSession({ status: "ready", user })
      }
    }

    async function restoreSession() {
      try {
        finish(await getCurrentUser(controller.signal))
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          finish(null)
        } else {
          setSession({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "No se pudo verificar tu sesión. Inténtalo de nuevo."
          })
        }
      }
    }

    void restoreSession()
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
  if (session.status !== "ready" || !session.user) return;

  const token = getPendingCheckIn();

  if (!token || qrProcesado.current) return;

  qrProcesado.current = true;

  async function procesarQR() {
    try {
      const resultado = await checkInQR(token!);

      setQrResult({
        ok: resultado.acceso,
        message: resultado.mensaje
      });
    } catch (error) {
      setQrResult({
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "No se pudo procesar el QR."
      });
    } finally {
      sessionStorage.removeItem("pendingCheckIn");

      const url = new URL(window.location.href);
      url.searchParams.delete("checkin");

      window.history.replaceState({}, "", url);
    }
  }

  void procesarQR();
}, [session]);

  if (session.status === "loading") {
    return (
      <AuthShell>
        <p
          role="status"
          className="py-8 text-center text-sm text-muted-foreground"
        >
          Verificando tu sesión...
        </p>
      </AuthShell>
    )
  }

  if (session.status === "error") {
    return (
      <AuthShell>
        <Card>
          <CardHeader>
            <CardTitle>No se pudo conectar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p role="alert" className="text-sm">
              {session.message}
            </p>
            <Button
              className="w-full"
              onClick={() => {
                setSession({ status: "loading" })
                setAttempt((value) => value + 1)
              }}
            >
              Reintentar
            </Button>
          </CardContent>
        </Card>
      </AuthShell>
    )
  }

  if (!session.user) {
    return (
      <AuthPage
        signup={window.location.pathname.replace(/\/+$/, "") === "/signup"}
      />
    )
  }

  if (qrResult) {
  return (
    <AuthShell>
      <Card>
        <CardHeader>
          <CardTitle>
            {qrResult.ok
              ? "¡Check-in exitoso!"
              : "No se pudo registrar la entrada"}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <p role="status">{qrResult.message}</p>

          <Button
            className="w-full"
            onClick={() => {
              setQrResult(null);
              window.location.replace("/");
            }}
          >
            Continuar
          </Button>
        </CardContent>
      </Card>
    </AuthShell>
  );
}

  return (
    <Suspense
      fallback={
        <AuthShell>
          <p
            role="status"
            className="py-8 text-center text-sm text-muted-foreground"
          >
            Cargando Kuby…
          </p>
        </AuthShell>
      }
    >
      <App user={session.user} />
    </Suspense>
  )
}
