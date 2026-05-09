import { useEffect, useRef, useState } from "react";
import { eventBus, GameEvent } from "../game/eventBus";
import { PLAYER } from "../game/constants";
import type { AdaptationEvent } from "../game/adaptation";
import { ARENA_LABELS, BOSS_LABELS, runConfig, WEAPON_LABELS } from "../game/runConfig";

type Phase = 1 | 2 | 3;

const PHASE_LABEL: Record<Phase, { title: string; sub: string; tone: string }> = {
  1: { title: "Phase 1", sub: "Reading You", tone: "text-forge-primary" },
  2: { title: "Phase 2", sub: "Pressure Rise", tone: "text-forge-primaryFixed" },
  3: { title: "Enrage", sub: "Adapting Aggressively", tone: "text-forge-error" },
};

export default function HUD() {
  const [playerHp, setPlayerHp] = useState<number>(PLAYER.maxHp);
  const [bossPct, setBossPct] = useState<number>(1);
  const [phase, setPhase] = useState<Phase>(1);
  const [bannerPhase, setBannerPhase] = useState<Phase | null>(null);
  const bannerTimer = useRef<number | null>(null);
  const [adaptToast, setAdaptToast] = useState<AdaptationEvent | null>(null);
  const adaptTimer = useRef<number | null>(null);
  const [ultimate, setUltimate] = useState({ current: 0, max: 100 });
  const [shield, setShield] = useState(0);

  useEffect(() => {
    const onPlayer = (hp: number) => setPlayerHp(hp);
    const onBoss = (pct: number) => setBossPct(pct);
    const onPhase = (p: Phase) => {
      setPhase(p);
      setBannerPhase(p);
      if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
      bannerTimer.current = window.setTimeout(() => setBannerPhase(null), 1800);
    };
    const onAdapt = (event: AdaptationEvent) => {
      if (event.decision === "maintain") return;
      setAdaptToast(event);
      if (adaptTimer.current) window.clearTimeout(adaptTimer.current);
      adaptTimer.current = window.setTimeout(() => setAdaptToast(null), 3200);
    };
    const onUltimate = (payload: { current: number; max: number }) => setUltimate(payload);
    const onShield = (value: number) => setShield(value);

    eventBus.on(GameEvent.PlayerHpChange, onPlayer);
    eventBus.on(GameEvent.BossHpChange, onBoss);
    eventBus.on(GameEvent.PhaseChange, onPhase);
    eventBus.on(GameEvent.AdaptationApplied, onAdapt);
    eventBus.on(GameEvent.UltimateChargeChange, onUltimate);
    eventBus.on(GameEvent.PlayerShieldChange, onShield);

    return () => {
      eventBus.off(GameEvent.PlayerHpChange, onPlayer);
      eventBus.off(GameEvent.BossHpChange, onBoss);
      eventBus.off(GameEvent.PhaseChange, onPhase);
      eventBus.off(GameEvent.AdaptationApplied, onAdapt);
      eventBus.off(GameEvent.UltimateChargeChange, onUltimate);
      eventBus.off(GameEvent.PlayerShieldChange, onShield);
      if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
      if (adaptTimer.current) window.clearTimeout(adaptTimer.current);
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0 select-none text-forge-onSurface">
      <div className="pointer-events-none absolute inset-0 scanline-overlay crt-vignette opacity-35" />
      <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/65 to-transparent" />

      <div className="absolute left-4 right-4 top-4 md:left-[17rem] md:right-6 md:top-6">
        <div className="mx-auto max-w-4xl">
          <div className="mb-2 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-xl font-extrabold uppercase tracking-[0.1em] text-forge-error md:text-2xl">
                {BOSS_LABELS[runConfig.setup.boss]}
              </div>
              <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">
                {PHASE_LABEL[phase].title} · {ARENA_LABELS[runConfig.setup.arena]}
              </div>
            </div>
            <div className="font-label text-[11px] uppercase tracking-[0.18em] text-forge-error">
              {Math.round(bossPct * 100)}% integrity
            </div>
          </div>
          <div className="h-6 border border-forge-outlineVariant bg-forge-low p-1">
            <div className="dither-header h-full bg-forge-error" style={{ width: `${Math.max(0, Math.min(100, bossPct * 100))}%` }} />
          </div>
        </div>
      </div>

      <div className="absolute bottom-4 left-4 w-[15rem] space-y-3 md:bottom-6 md:left-6">
        <HudPanel title="Pilot Link" subtitle="Hull Integrity">
          <Bar label={`${playerHp}/${PLAYER.maxHp}`} pct={(playerHp / PLAYER.maxHp) * 100} tone="from-emerald-400 to-cyan-200" />
          <Bar label={`${Math.round(shield)}/60`} pct={(shield / 60) * 100} tone="from-forge-primaryContainer to-white" metric="Shield" />
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <SmallMetric label="Arena" value={ARENA_LABELS[runConfig.setup.arena]} />
            <SmallMetric label="Phase" value={PHASE_LABEL[phase].title} />
          </div>
        </HudPanel>
        <HudPanel title="Mobility" subtitle="Lane Assist">
          <div className="grid grid-cols-4 gap-1">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className={`h-4 border border-forge-outlineVariant ${idx < 3 ? "bg-forge-secondary" : "bg-forge-secondary/25"}`} />
            ))}
          </div>
        </HudPanel>
      </div>

      <div className="absolute bottom-4 right-4 w-[17rem] space-y-3 md:bottom-6 md:right-6">
        <HudPanel title="Loadout" subtitle={WEAPON_LABELS[runConfig.setup.weapon]}>
          <Bar
            label={`${ultimate.current}/${ultimate.max}`}
            pct={(ultimate.current / Math.max(ultimate.max, 1)) * 100}
            tone="from-amber-400 to-forge-primaryContainer"
          />
          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <SmallMetric label="Weapon" value={WEAPON_LABELS[runConfig.setup.weapon]} />
            <SmallMetric label="Boss" value={BOSS_LABELS[runConfig.setup.boss]} />
          </div>
        </HudPanel>
      </div>

      {bannerPhase && bannerPhase !== 1 && (
        <div className="absolute left-1/2 top-[28%] -translate-x-1/2">
          <div className="text-center">
            <div className="font-label text-[11px] uppercase tracking-[0.28em] text-forge-onSurfaceVariant">
              {PHASE_LABEL[bannerPhase].sub}
            </div>
            <div className={`mt-2 font-display text-4xl font-extrabold uppercase tracking-[0.16em] ${PHASE_LABEL[bannerPhase].tone}`}>
              {PHASE_LABEL[bannerPhase].title}
            </div>
          </div>
        </div>
      )}

      {adaptToast && (
        <div className="absolute bottom-24 left-1/2 max-w-md -translate-x-1/2 md:bottom-28">
          <div className="border border-forge-outlineVariant bg-black/75 px-4 py-3 backdrop-blur">
            <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">
              Adaption Labs · {adaptToast.source === "remote" ? "Live" : adaptToast.source === "fallback" ? "Fallback" : "Local"} ·{" "}
              {adaptToast.decision === "increase" ? "Escalating" : "Easing"}
            </div>
            <div className="mt-1 text-sm text-forge-onSurface">{adaptToast.reason}</div>
            {adaptToast.hint && <div className="mt-1 text-xs text-forge-onSurfaceVariant">{adaptToast.hint}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function HudPanel({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="border border-forge-outlineVariant bg-forge-low/90 p-3 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-primaryFixed">{title}</div>
          <div className="text-xs text-forge-onSurfaceVariant">{subtitle}</div>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Bar({ label, pct, tone, metric = "Charge" }: { label: string; pct: number; tone: string; metric?: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="font-label text-[10px] uppercase tracking-[0.18em] text-forge-onSurfaceVariant">{metric}</span>
        <span className="text-xs text-forge-onSurface">{label}</span>
      </div>
      <div className="h-2 border border-forge-outlineVariant bg-black/35">
        <div className={`h-full bg-gradient-to-r ${tone}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function SmallMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-forge-outlineVariant bg-black/20 px-2 py-2">
      <div className="font-label text-[9px] uppercase tracking-[0.16em] text-forge-onSurfaceVariant">{label}</div>
      <div className="mt-1 text-xs text-forge-onSurface">{value}</div>
    </div>
  );
}
