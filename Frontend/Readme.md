# Kuby frontend

Run `npm ci` and `npm run dev` from this directory. The Vite proxy forwards `/api` requests to the existing backend at `http://127.0.0.1:3001`. See the [Kuby setup guide](../README.md) for the full setup.

## Authentication

- `/login` is the shared login page for all accounts.
- `/signup` creates a normal user account and then signs it in automatically.
- `/` is the normal app; `/admin` is the administrator dashboard.

Sessions are restored through `/api/auth/me` using the backend's HTTP-only cookie. The server profile determines the destination: `admin` and `superadmin` accounts go to `/admin`, and other accounts go to `/`. Signed-out visitors are redirected to `/login`; signed-in visitors cannot remain on the login or signup pages. Admin roles are assigned by the backend, never by the signup form.

Both dashboards display the signed-in user's profile and use `/api/auth/logout` to sign out. If signup succeeds but automatic sign-in fails, the form offers a sign-in retry without creating another account.

The authentication pages adapt the shadcn `login-03` and `signup-03` blocks to Kuby's existing Base UI components and student ID API. Unsupported social login, email, and password-reset controls are omitted.

## Verification

- `npm test` runs API and booking regression tests plus Chromium browser flows against an isolated in-memory API. It never connects to the real database. On a fresh machine, install the browser with `npx playwright install chromium --only-shell` first.
- `npm run build` checks TypeScript and creates the production build.
- `npm run lint` checks the project with ESLint.

## Application styling

`src/index.css` is imported once by `src/main.tsx` and contains only local fonts, light/dark theme tokens, Tailwind v4 bindings, and base/accessibility styles. Keep its existing design values intact.

Use Tailwind utilities in JSX for layout, spacing, typography, colours, and responsive breakpoints. Change shared defaults directly in `src/components/ui` or pass `className`; use theme tokens rather than hardcoded colours. Do not add structural selectors, component overrides, `!important`, comments, or feature sections to the stylesheet. Reserve custom CSS classes for styles repeated in at least three places, with one class selector and about five declarations at most. Login, signup, session feedback, and both dashboards share this style system.

## Workspace features

- Users can browse cubicles, book, reschedule upcoming reservations, cancel eligible reservations, and see their current/next visit. Availability is checked by the backend when saving; there is no public calendar API.
- Administrators and the superadministrator manage cubicles, reservations and eligible user profiles. The superadministrator can also assign roles. Dashboard totals come from `/api/resumen` and include historical/inactive records.
- Both roles can inspect sensor conditions and recent charts, filter and page through their permitted access history, and edit their own names, password, and photo.
- Reservation status and sensor readings refresh every minute while the browser tab is visible. Dates are sent as ISO UTC and displayed in the browser's local time zone. Proximity detection is displayed separately from booking availability.

Feature screens live directly in `src/features`, with shared forms and feedback in `shared.tsx`. The API client stays in `src/lib/api.ts`; `use-remote.ts` handles cancellation, retries, and polling. Both roles share one dashboard, while permissions remain enforced by the backend.

The role picker defaults to the checked-in database seed (`admin = 1`, `usuario = 2`) and uses role IDs observed in loaded users when available. If a deployment uses different IDs without any users assigned to those roles, update these defaults; the backend currently has no role-list endpoint.

Administrators and the superadministrator can send light and curtain levels from the sensor section of the cubicle configured in the backend. The page shows whether the backend is connected to Mosquitto and reports when an order is published.
