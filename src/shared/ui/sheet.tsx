"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/shared/ui/button"
import { DialogOverlay, DialogPortal, DialogTitle } from "@/shared/ui/dialog"
import { XIcon } from "lucide-react"

// A dialog as a panel at the right edge: the title stays, everything below it scrolls.
function SheetContent({
  className,
  title,
  children,
  ...props
}: Omit<DialogPrimitive.Popup.Props, "title"> & { title: string }) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col bg-popover text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-200 outline-none sm:max-w-md data-open:animate-in data-open:slide-in-from-right data-closed:animate-out data-closed:slide-out-to-right",
          className
        )}
        {...props}
      >
        <div className="border-b py-4 pr-12 pl-4">
          <DialogTitle>{title}</DialogTitle>
        </div>
        <div
          data-slot="sheet-body"
          // The padding keeps a focused field clear of the title and of the buttons at the bottom.
          className="flex min-h-0 flex-1 scroll-pt-10 scroll-pb-24 flex-col overflow-y-auto overscroll-contain px-4 pt-4"
        >
          {children}
        </div>
        <DialogPrimitive.Close
          data-slot="sheet-close"
          render={
            <Button
              variant="ghost"
              className="absolute top-2.5 right-2"
              size="icon-sm"
            />
          }
        >
          <XIcon />
          <span className="sr-only">Закрити</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

// The buttons stay in sight while the fields above them scroll.
function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "sticky bottom-0 z-10 -mx-4 mt-auto border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        className
      )}
      {...props}
    />
  )
}

export { SheetContent, SheetFooter }
