// The signed-in person's avatar and name, with a menu: Dashboard, Settings, (Admin area), Sign out.
import { LayoutDashboard, LogOut, Settings, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { initials, signOut, type Profile } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export function UserAvatar({
  profile,
  className,
}: {
  profile: Profile;
  className?: string;
}) {
  return (
    <Avatar className={cn("size-8 border", className)}>
      {/* Google photos refuse hot-linking when a referrer is sent. */}
      {profile.avatarUrl && (
        <AvatarImage
          src={profile.avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
        />
      )}
      <AvatarFallback className="bg-surface-high font-mono text-mono-sm">
        {initials(profile.name)}
      </AvatarFallback>
    </Avatar>
  );
}

interface Props {
  profile: Profile;
  /** "full" shows the name next to the avatar (sidebar); "compact" shows the avatar only (navbar). */
  variant?: "full" | "compact";
  align?: "start" | "end";
  side?: "top" | "bottom";
  className?: string;
}

export function UserMenu({
  profile,
  variant = "compact",
  align = "end",
  side = "bottom",
  className,
}: Props) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${profile.name}`}
        className={cn(
          "flex min-h-10 min-w-10 items-center gap-3 rounded-lg text-left outline-none hover:bg-surface-high focus-visible:ring-2 focus-visible:ring-ring",
          variant === "full" && "w-full p-1.5",
          variant === "compact" && "justify-center",
          className,
        )}
      >
        <UserAvatar profile={profile} />
        {variant === "full" && (
          <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-label-md font-medium">
              {profile.name}
            </span>
            <span className="truncate text-label-sm text-faint">
              {profile.role === "admin" ? "Admin" : profile.email}
            </span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} side={side} className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="truncate text-label-md font-medium text-foreground">
            {profile.name}
          </span>
          <span className="truncate text-label-sm text-faint">
            {profile.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/dashboard">
            <LayoutDashboard aria-hidden="true" /> Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/profile">
            <Settings aria-hidden="true" /> Settings
          </Link>
        </DropdownMenuItem>
        {profile.role === "admin" && (
          <DropdownMenuItem asChild>
            <Link to="/admin">
              <ShieldCheck aria-hidden="true" /> Admin area
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            await signOut();
            navigate("/", { replace: true });
          }}
        >
          <LogOut aria-hidden="true" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
