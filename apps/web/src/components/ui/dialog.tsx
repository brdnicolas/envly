"use client"

import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        className
      )}
      {...props}
    />
  )
}

/**
 * Phones: `bottom: 0` is the bottom of the *layout* viewport, which can sit behind the
 * on-screen keyboard (iOS Safari) or a browser toolbar (Chrome / Google app on iOS).
 * Measure what's really hidden at the bottom (layout viewport bottom − visual viewport
 * bottom) and expose it as --kb, plus the visible height as --vvh, while a dialog is open.
 */
let insetUsers = 0
let stopInset: (() => void) | null = null

function startInset() {
  const vv = window.visualViewport
  if (!vv) return null
  const root = document.documentElement
  // A fixed top:0 / bottom:0 probe has exactly the height `bottom: 0` is measured against.
  const probe = document.createElement("div")
  probe.setAttribute("aria-hidden", "true")
  probe.style.cssText = "position:fixed;top:0;bottom:0;width:0;visibility:hidden;pointer-events:none"
  document.body.appendChild(probe)
  const update = () => {
    const layoutBottom = probe.getBoundingClientRect().bottom
    const hidden = Math.max(0, layoutBottom - (vv.offsetTop + vv.height))
    root.style.setProperty("--kb", `${Math.round(hidden)}px`)
    root.style.setProperty("--vvh", `${Math.round(vv.height)}px`)
  }
  update()
  vv.addEventListener("resize", update)
  vv.addEventListener("scroll", update)
  window.addEventListener("resize", update)
  return () => {
    vv.removeEventListener("resize", update)
    vv.removeEventListener("scroll", update)
    window.removeEventListener("resize", update)
    probe.remove()
    root.style.removeProperty("--kb")
    root.style.removeProperty("--vvh")
  }
}

/**
 * Shared by every open dialog: one dialog closing while the next one opens (wish detail →
 * reserve) must not wipe the variables the new one relies on.
 */
function useKeyboardInset() {
  React.useEffect(() => {
    if (insetUsers++ === 0) stopInset = startInset()
    return () => {
      if (--insetUsers === 0) {
        stopInset?.()
        stopInset = null
      }
    }
  }, [])
}

/**
 * Phones: drag the sheet down to close it, like a native bottom sheet. Starts only when
 * the content is scrolled to the top, and never inside [data-no-sheet-drag] (e.g. the
 * photo cropper, which uses drags itself).
 */
function useSwipeToClose(
  contentRef: React.RefObject<HTMLDivElement | null>,
  closeRef: React.RefObject<HTMLButtonElement | null>
) {
  React.useEffect(() => {
    const el = contentRef.current
    if (!el || !window.matchMedia("(max-width: 639px)").matches) return
    let startX = 0, startY = 0, startT = 0, dy = 0
    let state: "idle" | "maybe" | "drag" | "off" = "idle"

    const scrolledAbove = (target: EventTarget | null) => {
      for (let n = target as HTMLElement | null; n && n !== el.parentElement; n = n.parentElement) {
        if (n.scrollTop > 0) return true
      }
      return false
    }
    const onStart = (e: TouchEvent) => {
      const t = e.target as HTMLElement
      if (e.touches.length !== 1 || t.closest("[data-no-sheet-drag], input[type=range]") || scrolledAbove(t)) {
        state = "off"
        return
      }
      startX = e.touches[0].clientX
      startY = e.touches[0].clientY
      startT = Date.now()
      dy = 0
      state = "maybe"
    }
    const onMove = (e: TouchEvent) => {
      if (state === "off" || state === "idle") return
      const mx = e.touches[0].clientX - startX
      const my = e.touches[0].clientY - startY
      if (state === "maybe") {
        if (Math.abs(mx) < 6 && Math.abs(my) < 6) return
        if (my <= 0 || Math.abs(mx) > my) { state = "off"; return }
        state = "drag"
        el.style.animation = "none"
        el.style.transition = "none"
      }
      e.preventDefault() // the sheet moves, not the content
      dy = Math.max(0, my)
      el.style.transform = `translateY(${dy}px)`
    }
    const onEnd = () => {
      if (state !== "drag") { state = "idle"; return }
      state = "idle"
      const fast = dy / Math.max(1, Date.now() - startT) > 0.5
      el.style.transition = "transform 200ms ease-out"
      if (dy > Math.min(120, el.offsetHeight / 3) || (fast && dy > 30)) {
        el.style.transform = "translateY(100%)"
        // No exit animation: the sheet is already off screen.
        setTimeout(() => closeRef.current?.click(), 180)
      } else {
        el.style.transform = ""
      }
    }
    el.addEventListener("touchstart", onStart, { passive: true })
    el.addEventListener("touchmove", onMove, { passive: false })
    el.addEventListener("touchend", onEnd)
    el.addEventListener("touchcancel", onEnd)
    return () => {
      el.removeEventListener("touchstart", onStart)
      el.removeEventListener("touchmove", onMove)
      el.removeEventListener("touchend", onEnd)
      el.removeEventListener("touchcancel", onEnd)
    }
  }, [contentRef, closeRef])
}

/** Rendered inside the open dialog only, so closed dialogs add no listeners. */
function SheetBehaviour({
  contentRef,
  closeRef,
}: {
  contentRef: React.RefObject<HTMLDivElement | null>
  closeRef: React.RefObject<HTMLButtonElement | null>
}) {
  useKeyboardInset()
  useSwipeToClose(contentRef, closeRef)
  return null
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  const contentRef = React.useRef<HTMLDivElement>(null)
  const closeRef = React.useRef<HTMLButtonElement>(null)
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      {/* Phone: fills the space behind the keyboard / its translucent accessory bar, so the sheet looks attached to it. */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-50 h-(--kb,0px) bg-background sm:hidden" />
      <DialogPrimitive.Content
        ref={contentRef}
        data-slot="dialog-content"
        className={cn(
          // Phone: bottom sheet sitting on top of the keyboard (--kb) and never taller than what's visible (--vvh).
          "fixed inset-x-0 bottom-(--kb,0px) z-50 grid w-full gap-4 overflow-y-auto overscroll-contain rounded-t-3xl border border-b-0 bg-background p-6 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lg duration-200 outline-none max-h-[calc(var(--vvh,100dvh)-1.5rem)] data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
          // Tablet / desktop: centred modal.
          "sm:inset-x-auto sm:top-[50%] sm:bottom-auto sm:left-[50%] sm:max-h-[calc(100dvh-2rem)] sm:max-w-lg sm:translate-x-[-50%] sm:translate-y-[-50%] sm:rounded-lg sm:border-b sm:pb-6 sm:pt-6 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:slide-in-from-bottom-0 sm:data-[state=closed]:fade-out-0 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-95",
          className
        )}
        {...props}
      >
        <SheetBehaviour contentRef={contentRef} closeRef={closeRef} />
        <DialogPrimitive.Close ref={closeRef} tabIndex={-1} aria-hidden className="hidden" />
        <div aria-hidden className="absolute top-2 left-1/2 z-10 h-1 w-10 -translate-x-1/2 rounded-full bg-muted-foreground/30 sm:hidden" />
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
