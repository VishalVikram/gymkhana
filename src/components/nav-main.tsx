"use client"

import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { usePersistedOpen } from "@/hooks/use-persisted-open"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"

type NavItemData = {
  title: string
  url: string
  icon?: LucideIcon
  isActive?: boolean
  badge?: number
  badge2?: number | string
  badgeColor?: string
  items?: {
    title: string
    url: string
    isActive?: boolean
  }[]
}

export function NavMain({ label, items }: { label: string; items: NavItemData[] }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { state } = useSidebar()
  const iconMode = state === "collapsed"

  const isNavUrlActive = (url: string) => {
    try {
      const target = new URL(url, "http://localhost")
      if (pathname !== target.pathname) return false
      const urlTab = target.searchParams.get("tab")
      if (!urlTab) return true
      const currentTab = searchParams.get("tab") ?? "users"
      return currentTab === urlTab
    } catch {
      return pathname === url
    }
  }

  const itemIsActive = (item: NavItemData) =>
    Boolean(item.isActive) ||
    isNavUrlActive(item.url) ||
    Boolean(item.items?.some((subItem) => isNavUrlActive(subItem.url)))

  // A group starts open when it holds the current page (or is Overview). After the person
  // opens or closes it, that choice is kept until they change it.
  const groupHasActive = items.some(itemIsActive)
  const [groupOpen, setGroupOpen] = usePersistedOpen(`group:${label}`, groupHasActive || label === "Overview")

  return (
    <SidebarGroup>
      <Collapsible open={iconMode ? true : groupOpen} onOpenChange={setGroupOpen}>
        <SidebarGroupLabel asChild>
          <CollapsibleTrigger className="group/trigger flex w-full cursor-pointer items-center justify-between">
            <span>{label}</span>
            <ChevronDown className="size-4 transition-transform duration-200 group-data-[state=closed]/trigger:-rotate-90" />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent>
          <SidebarMenu>
            {items.map((item) => (
              <NavItem
                key={item.title}
                item={item}
                groupLabel={label}
                active={itemIsActive(item)}
                isNavUrlActive={isNavUrlActive}
              />
            ))}
          </SidebarMenu>
        </CollapsibleContent>
      </Collapsible>
    </SidebarGroup>
  )
}

function NavItem({
  item,
  groupLabel,
  active,
  isNavUrlActive,
}: {
  item: NavItemData
  groupLabel: string
  active: boolean
  isNavUrlActive: (url: string) => boolean
}) {
  const [open, setOpen] = usePersistedOpen(`item:${groupLabel}:${item.title}`, active)

  return (
    <Collapsible asChild open={open} onOpenChange={setOpen} className="group/collapsible">
      <SidebarMenuItem>
        {item.items?.length ? (
          <>
            <CollapsibleTrigger asChild>
              <SidebarMenuButton tooltip={item.title} className="cursor-pointer">
                {item.icon && <item.icon />}
                <span>{item.title}</span>
                <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
              </SidebarMenuButton>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <SidebarMenuSub>
                {item.items?.map((subItem) => (
                  <SidebarMenuSubItem key={subItem.title}>
                    <SidebarMenuSubButton asChild className="cursor-pointer" isActive={isNavUrlActive(subItem.url)}>
                      <Link
                        href={subItem.url}
                        target={(item.title === "Auth Pages" || item.title === "Errors") ? "_blank" : undefined}
                        rel={(item.title === "Auth Pages" || item.title === "Errors") ? "noopener noreferrer" : undefined}
                      >
                        <span>{subItem.title}</span>
                      </Link>
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                ))}
              </SidebarMenuSub>
            </CollapsibleContent>
          </>
        ) : (
          <SidebarMenuButton asChild tooltip={item.title} className="cursor-pointer data-[active=true]:border-l-2 data-[active=true]:border-l-primary data-[active=true]:bg-sidebar-accent" isActive={isNavUrlActive(item.url)}>
            <Link href={item.url}>
              {item.icon && <item.icon />}
              <span>{item.title}</span>
              {(item.badge !== undefined && item.badge > 0) || item.badge2 ? (
                <div className="ml-auto flex items-center gap-1">
                  {item.badge !== undefined && item.badge > 0 && (
                    <Badge
                      className={`text-xs font-semibold ${item.badgeColor || 'bg-primary/10 text-primary'}`}
                    >
                      {item.badge}
                    </Badge>
                  )}
                  {item.badge2 && (
                    <Badge
                      className={`text-xs font-semibold ${item.badgeColor || 'bg-primary/10 text-primary'}`}
                    >
                      {item.badge2}
                    </Badge>
                  )}
                </div>
              ) : null}
            </Link>
          </SidebarMenuButton>
        )}
      </SidebarMenuItem>
    </Collapsible>
  )
}
