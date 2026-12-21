// Main calls to action ("Analyze a document", "Sign In", "Get started") use the React Bits Specular Button,
// recoloured to the FeeLens lime with black text. Every other button stays a shadcn Button.
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import SpecularButton, {
  type SpecularButtonProps,
} from "@/components/reactbits/SpecularButton";
import { cn } from "@/lib/utils";

interface Props extends Omit<SpecularButtonProps, "children"> {
  children: ReactNode;
  /** Go to this page on click (the button is announced as a link). */
  to?: string;
}

export function CtaButton({
  to,
  children,
  className,
  onClick,
  size = "md",
  ...rest
}: Props) {
  const navigate = useNavigate();
  return (
    <SpecularButton
      // Effect props need real colour values (CLAUDE.md exception); they match --primary / --primary-hover.
      tint="#C6F432"
      tintOpacity={1}
      textColor="#0B0B0C"
      lineColor="#F7FFDB"
      baseColor="#84CC16"
      radius={8}
      idleIntensity={0.25}
      intensity={0.8}
      glow={0.6}
      size={size}
      role={to ? "link" : undefined}
      onClick={(event) => {
        onClick?.(event);
        if (to && !event.defaultPrevented) navigate(to);
      }}
      className={cn(
        "font-semibold whitespace-nowrap",
        size === "sm" && "h-9 px-4 py-0 text-label-md",
        size === "md" && "h-11 px-6 py-0 text-[15px]",
        className,
      )}
      {...rest}
    >
      {children}
    </SpecularButton>
  );
}
