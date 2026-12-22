import { useTheme } from "@/lib/theme"
import { Toaster as Sonner } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// Bottom right, above the assistant button (its top is 76 px from the bottom) and the Results dock (96 px).
// Sonner uses mobileOffset at 600 px and below, where toasts are full width. Look: ".feelens-toaster" in index.css.
const ABOVE_DOCK = 108

export const Toaster = () => (
  <Sonner
    theme={useTheme()}
    className="feelens-toaster"
    position="bottom-right"
    offset={{ bottom: ABOVE_DOCK, right: 20 }}
    mobileOffset={{ bottom: ABOVE_DOCK, left: 12, right: 12 }}
    visibleToasts={3}
    expand
    gap={8}
    icons={{
      success: <CircleCheckIcon className="size-4" />,
      info: <InfoIcon className="size-4" />,
      warning: <TriangleAlertIcon className="size-4" />,
      error: <OctagonXIcon className="size-4" />,
      loading: <Loader2Icon className="size-4 animate-spin" />,
    }}
  />
)
