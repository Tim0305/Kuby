import { getCurrentUser, login, checkInQR } from "@/lib/api"
import { homeFor, getPendingCheckIn } from "@/lib/auth-routing"
import { AuthShell } from "@/components/auth-shell"
import { LoginForm } from "@/components/login-form"
import { SignupForm } from "@/components/signup-form"

export function AuthPage({ signup = false }: { signup?: boolean }) {
  async function handleLogin(matricula: string, password: string) {
    await login(matricula, password);

    const user = await getCurrentUser();
    const tokenQR = getPendingCheckIn();

    if (tokenQR) {
      window.location.replace(
        `/?checkin=${encodeURIComponent(tokenQR)}`
      );
      return;
    }

    window.location.replace(homeFor(user));
  }

  return <AuthShell>{signup ? <SignupForm onLogin={handleLogin} /> : <LoginForm onLogin={handleLogin} />}</AuthShell>
}
