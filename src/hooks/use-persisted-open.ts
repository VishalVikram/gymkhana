"use client"

import { useCallback, useEffect, useState } from "react"

const PREFIX = "sidebar-open:"

/**
 * Open or closed state that survives page changes and reloads (kept in this browser).
 * Until the person toggles it once, `defaultOpen` decides. After that their choice stays
 * until they change it again.
 */
export function usePersistedOpen(key: string, defaultOpen: boolean): [boolean, (open: boolean) => void] {
  const [stored, setStored] = useState<boolean | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PREFIX + key)
      if (raw === "1") setStored(true)
      else if (raw === "0") setStored(false)
    } catch {
      /* private mode: fall back to the default */
    }
  }, [key])

  const setOpen = useCallback(
    (open: boolean) => {
      setStored(open)
      try {
        localStorage.setItem(PREFIX + key, open ? "1" : "0")
      } catch {
        /* ignore */
      }
    },
    [key],
  )

  return [stored ?? defaultOpen, setOpen]
}
