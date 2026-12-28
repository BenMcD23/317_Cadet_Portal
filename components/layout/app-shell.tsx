"use client"

import Link, { useLinkStatus } from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { Loader2 } from "lucide-react"

import { NAV_SECTIONS, isLinkActive, pageTitle } from "@/lib/navigation"
import { useActivityLog } from "@/lib/activity-log"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@317/ui-common/components/ui/sidebar"
import { Separator } from "@317/ui-common/components/ui/separator"
import { DemoBanner } from "@/components/demo/demo-banner"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { UserMenu } from "@/components/layout/user-menu"

// Swaps a nav item's icon for a spinner while its Link is pending — the
// tap-and-nothing-happens feeling on a slow mobile connection is really "no
// feedback", not "no navigation", so this alone fixes the perceived hang.
function NavIcon({ icon: Icon }: { icon: React.ElementType }) {
  const { pending } = useLinkStatus()
  return pending ? <Loader2 className="animate-spin" /> : <Icon />
}

function AppSidebar() {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  // Hidden unless staff have switched it on: an adult, a cadet not doing
  // their DofE or an API hiccup all just leave the link out.
  const activityLog = useActivityLog().data?.enabled === true
  const shown = (link: { onlyIf?: "activityLog" }) => !link.onlyIf || activityLog

  // On mobile the sidebar is an overlay sheet — collapse it after navigating.
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false)
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Dashboard">
              <Link href="/" onClick={closeOnMobile}>
                <div className="flex aspect-square size-8 items-center justify-center overflow-hidden rounded-md bg-white/90">
                  <Image
                    src="/317_logo.png"
                    alt=""
                    width={28}
                    height={28}
                    className="size-7 object-contain"
                  />
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold">317 Squadron</span>
                  <span className="text-sidebar-foreground/60 truncate text-xs">Cadet Portal</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV_SECTIONS.map((section, i) => (
          <SidebarGroup key={section.label ?? i}>
            {section.label && <SidebarGroupLabel>{section.label}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {section.links.filter(shown).map((link) => (
                  <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton
                      asChild
                      tooltip={link.label}
                      isActive={isLinkActive(pathname, link.href)}
                    >
                      <Link href={link.href} onClick={closeOnMobile}>
                        <NavIcon icon={link.icon} />
                        <span>{link.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

/** Auth pages render bare — no sidebar or header. */
const NO_SHELL_ROUTES = ["/login", "/unauthorized"]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  if (NO_SHELL_ROUTES.includes(pathname)) {
    return <>{children}</>
  }

  const title = pageTitle(pathname)

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <DemoBanner />
        <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          {title && <span className="text-muted-foreground text-sm font-medium">{title}</span>}
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
          </div>
        </header>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
