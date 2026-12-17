
import { AppShell } from "@/components/shell/app-shell";
import { BOOT_SCRIPT } from "@/components/shell/boot-script";
import { ThemeSync } from "@/components/shell/theme";
import { MuiProvider } from "@/components/ui/mui-provider";
import { requireUser } from "@/lib/session";
import { getUserSettings } from "@/lib/user-settings";

/**
 * Authenticated layout. `requireUser()` redirects to /login when there is no
 * session, so everything below this can assume a user.
 *
 * Navigation is the sidebar (`shell/app-nav.tsx`). Whether it is open and whether the
 * workspace is dark are set by one inline script, before the first paint.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  // Name and feature switches come from the Profile page (the session only
  // carries what was true at sign-in).
  const settings = await getUserSettings(user.id);

  return (
    <MuiProvider>
    <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
    <ThemeSync />
    <AppShell
      user={{
        id: user.id,
        name: settings.name ?? user.name,
        email: user.email,
        ticketsEnabled: settings.ticketsEnabled,
        isAdmin: settings.isAdmin,
      }}
    >
      {children}
    </AppShell>
    </MuiProvider>
  );
}
