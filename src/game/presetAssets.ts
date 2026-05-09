import { DEFAULT_PALETTE, GeneratedAssets, RunSetup } from "./runConfig";

export type PresetAssetPack = {
  id: string;
  label: string;
  description: string;
  suggestedPrompt: string;
  setup: Partial<RunSetup>;
  assets: GeneratedAssets;
};

export const PRESET_ASSET_PACKS: PresetAssetPack[] = [
  {
    id: "techno_serpent",
    label: "Techno-Serpent Lab",
    description: "Jungle research facility, neon operative, and adaptive cyber-serpent boss.",
    suggestedPrompt:
      "A neon jungle research sector where a cybernetic techno-serpent adapts through combat against a black-armored jungle operative.",
    setup: { boss: "crystal_titan", tags: ["neon_lights"] },
    assets: {
      backgroundUrl: "/preset-assets/techno-serpent-background.png",
      bossSplashUrl: "/preset-assets/techno-serpent-boss-p2.png",
      characterUrl: "/preset-assets/techno-serpent-character.png",
      phase3BossUrl: "/preset-assets/techno-serpent-boss-p3.png",
      sourceAssetId: "techno_serpent",
      sourceAssetLabel: "Techno-Serpent Lab",
      usingGenerated: true,
      palette: {
        ...DEFAULT_PALETTE,
        projectileFill: 0x66ff66,
        projectileGlow: 0xff2bd6,
        warningMarker: 0xff2bd6,
        areaEffect: 0x19ff8a,
        playerBullet: 0xff4de3,
        bossAura: 0x22aa66,
        shockwave: 0x88ff44,
      },
    },
  },
  {
    id: "void_conductor",
    label: "Void Train",
    description: "Dimensional transit storm, rogue bounty hunter, and evolved conductor boss.",
    suggestedPrompt:
      "A violet dimensional void train crossing an unstable sector, hunted by a rogue bounty hunter and controlled by a cosmic conductor boss.",
    setup: { boss: "shadow_frost", tags: ["storm_clouds"] },
    assets: {
      backgroundUrl: "/preset-assets/void-conductor-background.png",
      bossSplashUrl: "/preset-assets/void-conductor-boss-p2.png",
      characterUrl: "/preset-assets/void-conductor-character.png",
      phase3BossUrl: "/preset-assets/void-conductor-boss-p3.png",
      sourceAssetId: "void_conductor",
      sourceAssetLabel: "Void Train",
      usingGenerated: true,
      palette: {
        ...DEFAULT_PALETTE,
        projectileFill: 0x9b4dff,
        projectileGlow: 0xff4dff,
        warningMarker: 0x00ccff,
        areaEffect: 0x7b2dff,
        playerBullet: 0x44ddff,
        bossAura: 0x8c2dff,
        shockwave: 0xff4dff,
      },
    },
  },
];

export function getPresetAssetPack(id: string | null): PresetAssetPack | undefined {
  if (!id) return undefined;
  return PRESET_ASSET_PACKS.find((pack) => pack.id === id);
}
