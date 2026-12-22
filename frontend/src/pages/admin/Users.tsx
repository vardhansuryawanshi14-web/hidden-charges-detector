// Admin: User Management. shadcn Data Table + Alert Dialog (block / unblock, change role) + Sheet (user details).
// PATCH /api/admin/users/{id} refuses to demote or block yourself and keeps one active admin (backend rule).
import {
  Ban,
  Ellipsis,
  Eye,
  Search,
  ShieldCheck,
  ShieldOff,
  UserCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { columnHelper, DataTable } from "@/components/DataTable";
import { EmptyState, PageBody, PageHeader } from "@/components/PageParts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { errorText, usePaged, type AdminUser } from "@/lib/admin";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/history";

type Change = {
  user: AdminUser;
  kind: "block" | "unblock" | "make-admin" | "remove-admin";
};

const COPY: Record<
  Change["kind"],
  { title: string; text: string; action: string; body: Record<string, unknown> }
> = {
  block: {
    title: "Block this user?",
    text: "They are signed out and cannot use FeeLens AI until unblocked.",
    action: "Block user",
    body: { is_blocked: true },
  },
  unblock: {
    title: "Unblock this user?",
    text: "They can sign in and use FeeLens AI again.",
    action: "Unblock user",
    body: { is_blocked: false },
  },
  "make-admin": {
    title: "Make this user an admin?",
    text: "Admins can see every analysis, correct values and change settings.",
    action: "Make admin",
    body: { role: "admin" },
  },
  "remove-admin": {
    title: "Remove admin rights?",
    text: "They keep their account and their own analyses.",
    action: "Remove admin",
    body: { role: "user" },
  },
};

export default function Users() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 });
  const { data, loading, error, reload } = usePaged<AdminUser>(
    "/api/admin/users",
    { search: query },
    pagination.pageIndex,
    pagination.pageSize,
  );
  const [change, setChange] = useState<Change | null>(null);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<AdminUser | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const [columns] = useState(() => {
    const col = columnHelper<AdminUser>();
    return col.columns([
      col.accessor("email", {
        header: "Email",
        enableHiding: false,
        cell: (info) => <span className="font-medium">{info.getValue()}</span>,
      }),
      col.accessor("full_name", {
        header: "Name",
        cell: (info) =>
          info.getValue() || <span className="text-faint">—</span>,
      }),
      col.accessor("role", {
        header: "Role",
        cell: (info) =>
          info.getValue() === "admin" ? (
            <Badge variant="verified">Admin</Badge>
          ) : (
            <Badge variant="outline">User</Badge>
          ),
      }),
      col.accessor("is_blocked", {
        header: "Status",
        cell: (info) =>
          info.getValue() ? (
            <Badge variant="risk">Blocked</Badge>
          ) : (
            <span className="text-muted-foreground">Active</span>
          ),
      }),
      col.accessor("analyses", {
        header: "Analyses",
        cell: (info) => <span className="font-mono">{info.getValue()}</span>,
      }),
      col.accessor("created_at", {
        header: "Joined",
        sortFn: "datetime",
        cell: (info) => (
          <span className="font-mono text-mono-sm text-muted-foreground">
            {shortDate(info.getValue())}
          </span>
        ),
      }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableHiding: false,
        cell: (info) => {
          const user = info.row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${user.email}`}
                >
                  <Ellipsis aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onSelect={() => setDetails(user)}>
                  <Eye aria-hidden="true" /> View details
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    setChange({
                      user,
                      kind:
                        user.role === "admin" ? "remove-admin" : "make-admin",
                    })
                  }
                >
                  {user.role === "admin" ? (
                    <ShieldOff aria-hidden="true" />
                  ) : (
                    <ShieldCheck aria-hidden="true" />
                  )}
                  {user.role === "admin" ? "Remove admin" : "Make admin"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {user.is_blocked ? (
                  <DropdownMenuItem
                    onSelect={() => setChange({ user, kind: "unblock" })}
                  >
                    <UserCheck aria-hidden="true" /> Unblock
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setChange({ user, kind: "block" })}
                  >
                    <Ban aria-hidden="true" /> Block
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      }),
    ]);
  });

  const save = async () => {
    if (!change) return;
    setSaving(true);
    try {
      await api(`/api/admin/users/${change.user.id}`, {
        method: "PATCH",
        body: JSON.stringify(COPY[change.kind].body),
      });
      toast.success("User updated", { description: change.user.email });
      setChange(null);
      reload();
    } catch (caught) {
      toast.error("The user was not changed", {
        description: errorText(caught),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageBody wide>
      <PageHeader
        title="User Management"
        description="Search users, change a role, block or unblock an account."
      />
      <DataTable
        caption="Users"
        columns={columns}
        data={data?.items ?? []}
        total={data?.total ?? 0}
        pagination={pagination}
        onPaginationChange={setPagination}
        loading={loading && !data}
        error={error}
        onRetry={reload}
        getRowId={(row) => row.id}
        empty={
          <EmptyState icon={Search} title="No users found">
            Try another email or name.
          </EmptyState>
        }
        toolbar={
          <div className="relative min-w-56 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search by email or name"
              placeholder="Search by email or name"
              className="h-10 bg-card pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        }
      />

      <AlertDialog
        open={change !== null}
        onOpenChange={(open) => !open && !saving && setChange(null)}
      >
        <AlertDialogContent>
          {change && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>{COPY[change.kind].title}</AlertDialogTitle>
                <AlertDialogDescription>
                  {change.user.email}. {COPY[change.kind].text} This is saved in
                  the audit log.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={saving}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className={
                    change.kind === "block"
                      ? "bg-destructive text-white hover:bg-destructive/90"
                      : undefined
                  }
                  disabled={saving}
                  onClick={(event) => {
                    event.preventDefault();
                    void save();
                  }}
                >
                  {saving && <Spinner />} {COPY[change.kind].action}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>

      <Sheet
        open={details !== null}
        onOpenChange={(open) => !open && setDetails(null)}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>User details</SheetTitle>
            <SheetDescription>{details?.email}</SheetDescription>
          </SheetHeader>
          {details && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 px-4 text-body-md">
              <dt className="text-faint">Name</dt>
              <dd>{details.full_name || "—"}</dd>
              <dt className="text-faint">Role</dt>
              <dd>{details.role === "admin" ? "Admin" : "User"}</dd>
              <dt className="text-faint">Status</dt>
              <dd>{details.is_blocked ? "Blocked" : "Active"}</dd>
              <dt className="text-faint">Analyses</dt>
              <dd className="font-mono">{details.analyses}</dd>
              <dt className="text-faint">Joined</dt>
              <dd className="font-mono">{shortDate(details.created_at)}</dd>
              <dt className="text-faint">User id</dt>
              <dd className="font-mono text-mono-sm break-all">{details.id}</dd>
            </dl>
          )}
        </SheetContent>
      </Sheet>
    </PageBody>
  );
}
