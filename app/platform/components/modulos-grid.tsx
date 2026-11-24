import Image from "next/image";
import Link from "next/link";
import { MURO_MODULOS, type MuroModulo } from "@/app/platform/modulos-config";
import type { UserRole } from "@/lib/platform-roles";

export function ModulosGrid({ role }: { role: UserRole }) {
  return (
    <section className="flex h-full flex-col rounded-2xl border border-white bg-white px-6 py-4 shadow-[0_1px_2px_rgba(20,20,20,0.03)]">
      <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#141414]">
            Módulos disponibles
          </h2>
          <p className="text-xs text-[#8b93a1]">Selecciona el módulo al que deseas acceder.</p>
        </div>
        <span className="rounded-full bg-[#EAF0FB] px-3 py-1 text-xs font-medium text-[#003373]">
          {MURO_MODULOS.length} módulos
        </span>
      </div>

      <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
        {MURO_MODULOS.map((m) => (
          <ModuloCard key={m.id} modulo={m} role={role} />
        ))}
      </div>
    </section>
  );
}

function ModuloCard({ modulo, role }: { modulo: MuroModulo; role: UserRole }) {
  const href = typeof modulo.href === "string" ? modulo.href : modulo.href[role];
  return (
    <Link
      href={href}
      aria-label={`Acceder a ${modulo.nombre}`}
      className="group relative flex min-h-0 w-full overflow-hidden rounded-xl border border-[#d9dee7] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9cfdc] hover:shadow-[0_12px_40px_rgba(3,47,108,0.22)]"
    >
      {modulo.bannerImage ? (
        <Image
          src={modulo.bannerImage}
          alt={`Portada de ${modulo.nombre}`}
          fill
          priority
          sizes="(max-width: 640px) 100vw, 50vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(135deg, ${modulo.accent} 0%, color-mix(in srgb, ${modulo.accent} 35%, #04142e) 100%)`,
          }}
        />
      )}

      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,51,115,0.15)_0%,rgba(0,51,115,0.55)_55%,rgba(8,26,51,0.9)_100%)]" />

      {modulo.estado === "proximamente" && (
        <span className="absolute right-3 top-3 z-10 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-white backdrop-blur-sm">
          Próximamente
        </span>
      )}

      <div className="relative z-10 flex h-full w-full flex-col justify-end px-5 pb-4 pt-6">
        <div className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-white drop-shadow-sm sm:text-[22px]">
          {modulo.nombre}
        </div>
        <div className="mt-1 text-[12px] font-medium text-white/85 sm:text-[13px]">
          {modulo.subtitulo}
        </div>
        <div className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors group-hover:bg-white/25">
          Abrir módulo
          <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
        </div>
      </div>
    </Link>
  );
}
