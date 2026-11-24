"use client";

import { memo, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { getMyAvatarUrl } from "./avatar-action";

export type SidebarNavItem = {
  title: string;
  href: string;
};

export type SidebarSection = {
  title: string;
  items: SidebarNavItem[];
};

/** Marca de tiempo (ISO) de la última vez que el usuario abrió el chat. */
const CHAT_SEEN_KEY = "icave:chat-seen-at";

// Punto indicador de actividad pendiente en un item del sidebar.
export type SidebarDot = {
  /** Clase Tailwind del color del punto (ej. "bg-rose-500"). */
  color: string;
  /** Texto accesible del indicador. */
  label: string;
};

// Cada item del sidebar memoizado → solo re-renderiza cuando cambia su
// propio estado de selección (o sus novedades), no en cada navegación.
const SidebarLink = memo(function SidebarLink({
  item,
  active,
  onClose,
  dot,
}: {
  item: SidebarNavItem;
  active: boolean;
  onClose: () => void;
  dot?: SidebarDot | null;
}) {
  return (
    <Link
      href={item.href}
      prefetch={true}
      onClick={onClose}
      aria-current={active ? "page" : undefined}
      className={[
        "flex h-8 items-center justify-between gap-2 rounded-lg pl-2.5 pr-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003373]/40",
        active
          ? "bg-[#003373] font-medium text-white shadow-[0_1px_2px_rgba(0,51,115,0.35)]"
          : "text-zinc-600 hover:bg-[#003373]/10 hover:text-[#003373] dark:text-zinc-400 dark:hover:bg-[#003373]/25 dark:hover:text-white",
      ].join(" ")}
    >
      <span className="truncate">{item.title}</span>
      {dot && (
        <span
          aria-label={dot.label}
          className={`h-2 w-2 shrink-0 rounded-full ${dot.color}`}
        />
      )}
    </Link>
  );
});

const SidebarSectionBlock = memo(function SidebarSectionBlock({
  section,
  activeHref,
  onClose,
  dots,
}: {
  section: SidebarSection;
  activeHref: string | null;
  onClose: () => void;
  dots: Record<string, SidebarDot>;
}) {
  return (
    <div key={section.title}>
      <div className="px-2.5 pb-0.5 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-zinc-400 dark:text-zinc-500">
        {section.title}
      </div>
      <div className="grid gap-0.5">
        {section.items.map((item) => (
          <SidebarLink
            key={item.href}
            item={item}
            active={item.href === activeHref}
            onClose={onClose}
            dot={dots[item.href] ?? null}
          />
        ))}
      </div>
    </div>
  );
});

function UserAvatar({
  avatarUrl,
  initials,
  displayLabel,
}: {
  avatarUrl: string | null;
  initials: string;
  displayLabel: string;
}) {
  const [errored, setErrored] = useState(false);
  const safeSrc =
    !errored && typeof avatarUrl === "string" && avatarUrl.length > 0
      ? avatarUrl
      : null;

  return (
    <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[radial-gradient(circle_at_30%_30%,#DDD6C9_0%,#C6B8A8_45%,#8A7867_100%)] text-sm font-semibold text-white shadow-sm">
      {safeSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeSrc}
          alt={`Avatar de ${displayLabel}`}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <>{initials || "U"}</>
      )}
    </span>
  );
}

function SidebarImpl({
  sections,
  open,
  onClose,
  userLabel,
}: {
  sections: SidebarSection[];
  open: boolean;
  onClose: () => void;
  userLabel?: string;
}) {
  const pathname = usePathname();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const displayLabel = (userLabel ?? "Cuenta").trim() || "Cuenta";
  const secondaryLabel = displayLabel.includes("@") ? "" : "";
  const initials = useMemo(() => {
    return displayLabel
      .split(/[\s@._-]+/g)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("");
  }, [displayLabel]);

  // Ruta del item de notificaciones (si el rol la tiene en el sidebar).
  const notifHref = useMemo(() => {
    for (const section of sections) {
      for (const item of section.items) {
        if (/notificacion/i.test(item.href)) return item.href;
      }
    }
    return null;
  }, [sections]);

  // Ruta del item de chat (si el rol la tiene en el sidebar).
  const chatHref = useMemo(() => {
    for (const section of sections) {
      for (const item of section.items) {
        if (/chat/i.test(item.href)) return item.href;
      }
    }
    return null;
  }, [sections]);

  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(false);
  const [hasUnreadChat, setHasUnreadChat] = useState(false);

  // Pestaña seleccionada: la ruta más específica que coincide con la actual.
  // Así no se marcan dos items cuando una ruta es prefijo de otra
  // (ej. /platform/revisor y /platform/revisor/asignacion).
  const activeHref = useMemo(() => {
    if (!pathname) return null;
    let match: string | null = null;
    for (const section of sections) {
      for (const item of section.items) {
        // El href puede incluir query (ej. "?from=actividades"); comparamos
        // contra la ruta sin query para que el item siga marcándose activo.
        const itemPath = item.href.split("?")[0];
        const isMatch =
          pathname === itemPath ||
          (itemPath !== "/platform" && pathname.startsWith(itemPath));
        if (!isMatch) continue;
        if (!match || itemPath.length > match.length) match = item.href;
      }
    }
    return match;
  }, [sections, pathname]);

  // Punto rojo: se consulta al montar, al cambiar de ruta y al recuperar foco.
  useEffect(() => {
    if (!notifHref) return;

    let cancelled = false;
    const supabase = createClient();

    const loadUnread = async () => {
      try {
        const { count, error } = await supabase
          .from("notificaciones")
          .select("id", { count: "exact", head: true })
          .is("read_at", null);
        if (cancelled) return;
        if (error) {
          setHasUnreadNotifications(false);
          return;
        }
        setHasUnreadNotifications((count ?? 0) > 0);
      } catch {
        if (!cancelled) setHasUnreadNotifications(false);
      }
    };

    loadUnread();
    window.addEventListener("focus", loadUnread);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", loadUnread);
    };
  }, [notifHref, pathname]);

  // Punto azul: hay mensajes de chat entrantes más recientes que la última vez
  // que el usuario abrió el chat. Estando en el chat se marca como visto.
  useEffect(() => {
    if (!chatHref) return;

    let cancelled = false;
    const supabase = createClient();
    const onChat =
      pathname === chatHref || (pathname?.startsWith(`${chatHref}/`) ?? false);

    const loadUnread = async () => {
      try {
        if (onChat) {
          window.localStorage.setItem(CHAT_SEEN_KEY, new Date().toISOString());
          if (!cancelled) setHasUnreadChat(false);
          return;
        }

        const {
          data: { user },
        } = await supabase.auth.getUser();
        const me = user?.id ?? null;
        if (cancelled) return;
        if (!me) {
          setHasUnreadChat(false);
          return;
        }

        const { data, error } = await supabase
          .from("messages")
          .select("created_at")
          .neq("sender_id", me)
          .order("created_at", { ascending: false })
          .limit(1);
        if (cancelled) return;
        if (error || !data || data.length === 0) {
          setHasUnreadChat(false);
          return;
        }

        const seenAt = window.localStorage.getItem(CHAT_SEEN_KEY);
        const seenTime = seenAt ? new Date(seenAt).getTime() : 0;
        const lastAt = (data[0] as { created_at?: string }).created_at;
        const lastTime = lastAt ? new Date(lastAt).getTime() : 0;
        setHasUnreadChat(seenTime > 0 ? lastTime > seenTime : true);
      } catch {
        if (!cancelled) setHasUnreadChat(false);
      }
    };

    loadUnread();
    window.addEventListener("focus", loadUnread);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", loadUnread);
    };
  }, [chatHref, pathname]);

  const dots = useMemo(() => {
    const map: Record<string, SidebarDot> = {};
    if (notifHref && hasUnreadNotifications) {
      map[notifHref] = {
        color: "bg-rose-500",
        label: "Tienes notificaciones sin leer",
      };
    }
    if (chatHref && hasUnreadChat) {
      map[chatHref] = {
        color: "bg-[#009ADD]",
        label: "Tienes mensajes sin leer",
      };
    }
    return map;
  }, [notifHref, hasUnreadNotifications, chatHref, hasUnreadChat]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function loadAvatar() {
      // Esperamos 80 ms de idle para no bloquear el primer render
      // (cambios de pestaña inmediatos; avatar llega después sin prisas)
      timer = setTimeout(async () => {
        try {
          // La URL firmada se resuelve en el servidor (server action).
          const signedUrl = await getMyAvatarUrl();
          if (cancelled) return;
          setAvatarUrl(signedUrl);
        } catch {
          if (!cancelled) setAvatarUrl(null);
        }
      }, 80);
    }

    loadAvatar();

    return () => {
      if (timer) clearTimeout(timer);
      cancelled = true;
    };
  }, []);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}

      <aside
        className={[
          // Móvil: panel a pantalla completa que se desliza como cajón.
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950",
          // Escritorio: panel "inset" (separado del borde, redondeado y con sombra suave).
          "md:inset-y-3 md:left-3 md:rounded-2xl md:border md:shadow-[0_1px_2px_rgba(9,9,11,0.06)]",
          "transform transition-transform md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        <div className="flex h-12 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
          <Link
            href="/platform"
            prefetch={true}
            className="flex items-center gap-3 font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
            onClick={onClose}
          >
            <Image
              src="/iso%20(2).svg"
              alt="Icave"
              width={26}
              height={26}
              priority={true}
              className="h-[26px] w-[26px] object-contain"
            />
            Promas Icave
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-2">
          <div className="grid gap-1.5">
            {sections.map((section) => (
              <SidebarSectionBlock
                key={section.title}
                section={section}
                activeHref={activeHref}
                onClose={onClose}
                dots={dots}
              />
            ))}
          </div>
        </nav>

        <div className="border-t border-zinc-200 px-3 py-3 dark:border-zinc-800">
          <div className="group relative">
            <div className="pointer-events-none absolute bottom-full left-0 right-0 mb-2 translate-y-2 opacity-0 transition duration-150 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100">
              <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.16)] dark:border-zinc-800 dark:bg-zinc-950">
                <Link
                  href="/platform/configuracion"
                  prefetch={true}
                  onClick={onClose}
                  className="flex w-full items-center px-4 py-3 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                >
                  Configuracion
                </Link>
                <form action="/auth/signout" method="post">
                  <button
                    type="submit"
                    className="flex w-full items-center border-t border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                  >
                    Salir
                  </button>
                </form>
              </div>
            </div>

            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-xl bg-zinc-50 px-2.5 py-2 text-left transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 dark:bg-zinc-950 dark:hover:bg-zinc-900 dark:focus-visible:ring-zinc-700"
            >
              <UserAvatar
                avatarUrl={avatarUrl}
                initials={initials}
                displayLabel={displayLabel}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  {displayLabel}
                </span>
                <span className="mt-1 block truncate text-xs text-zinc-500 dark:text-zinc-400">
                  {secondaryLabel}
                </span>
              </span>
              <span className="text-xs font-medium text-zinc-400 transition-colors group-hover:text-zinc-600 group-focus-within:text-zinc-600 dark:text-zinc-500 dark:group-hover:text-zinc-300 dark:group-focus-within:text-zinc-300">
              </span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

export const Sidebar = memo(SidebarImpl);
