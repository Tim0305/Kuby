import type { Usuario } from "@/lib/api"

export function homeFor(user: Pick<Usuario, "rol">): "/" | "/admin" {
  return user.rol === "admin" || user.rol === "superadmin" ? "/admin" : "/"
}

export function authRedirect(
  pathname: string,
  user: Pick<Usuario, "rol"> | null
): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const isAuthPage = path === "/login" || path === "/signup";

  if (!user) {
    if (isAuthPage) return null;

    const token = new URLSearchParams(
      window.location.search
    ).get("checkin");

    if (token) {
      sessionStorage.setItem("pendingCheckIn", token);
    }

    return token
      ? `/login?checkin=${encodeURIComponent(token)}`
      : "/login";
  }

  const home = homeFor(user);
  return path === home || path === "/" ? null : home;
}

export function getPendingCheckIn(): string | null {
  const queryToken = new URLSearchParams(
    window.location.search
  ).get("checkin");

  const storedToken = sessionStorage.getItem("pendingCheckIn");

  const token = queryToken || storedToken;

  if (!token) return null;

  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return uuid.test(token) ? token : null;
}

