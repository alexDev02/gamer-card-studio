import { z } from "zod";
import { AVATAR_THEMES, GAME_MODES, modelIds } from "./catalog";
import { ADAPTER_IDS, RARITY_CODES, SCOPE } from "./constants";

export const HANDLE_MAX = 20;
export const PUNCHLINE_MAX = 44;
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const locale = z.enum(["fr-FR", "en-US"]);
const stat = z.number().int().min(1).max(100);

export const cardSchema = z.strictObject({
  slot: z.number().int().min(1).max(5),
  kind: z.enum(["hero", "gag", "wildcard"]),
  key: z.string().min(1),
  code: z.string().min(1),
  rarity: z.enum(RARITY_CODES),
  stats: z.strictObject({ ovr: stat, rig: stat, vel: stat, aura: stat }),
  customPunchline: z.string().nullable(),
  allowTranslation: z.literal(false),
  qrTarget: z.url(),
});

export const playerDeckSchema = z.strictObject({
  handle: z.string().trim().min(1).max(HANDLE_MAX),
  avatarSource: z.enum(["roblox", "preset"]),
  avatarThemeId: z.enum(AVATAR_THEMES),
  avatarModelId: z.string(),
  bonus: z.number().int().min(0).max(6),
  editionSeed: z.string().regex(/^sd_[0-9a-f]{16}$/),
  deckSeed: z.string().regex(/^[0-9a-f]{32}$/),
  cards: z.array(cardSchema).length(5),
}).refine((p) => modelIds(p.avatarThemeId).includes(p.avatarModelId), { path: ["avatarModelId"], message: "Modèle inconnu" })
  .refine((p) => p.avatarSource === "roblox" || p.bonus === 0, { path: ["bonus"], message: "Bonus réservé à l’avatar importé" });

export const deckSpecSchema = z.strictObject({
  schemaVersion: z.literal("1.3.0"),
  engineVersion: z.literal(2),
  gameMode: z.enum(GAME_MODES),
  adapterId: z.enum(ADAPTER_IDS),
  locale,
  scope: z.strictObject({ type: z.literal(SCOPE.type), value: z.literal(SCOPE.value) }),
  primary: playerDeckSchema,
  duo: playerDeckSchema.nullable(),
});

export const preflightIssueSchema = z.strictObject({ code: z.string(), field: z.string(), message: z.string() });

export const preflightResultSchema = z.strictObject({
  passed: z.boolean(),
  durationMs: z.number().nonnegative(),
  errors: z.array(preflightIssueSchema),
  warnings: z.array(preflightIssueSchema),
  computedSpecSha256: sha256.nullable(),
});

const orderBase = {
  sessionId: z.string().startsWith("cs_"),
  seed: z.string(),
  locale,
  offerTier: z.literal("v1_pdf"),
};

/** Seul l'état `ready` peut porter un lien ; l'endpoint est toujours relatif (jamais d'URL R2). */
export const orderStatusResponseSchema = z.discriminatedUnion("status", [
  z.strictObject({
    ...orderBase,
    status: z.literal("ready"),
    download: z.strictObject({
      endpoint: z.string().startsWith("/api/download?token="),
      expiresInSeconds: z.number().int().min(86400).max(259200),
    }),
    emailOptInSent: z.boolean(),
    shareUrl: z.url(),
  }),
  z.strictObject({ ...orderBase, status: z.enum(["processing", "failed", "refunded"]),
    stage: z.string().optional(), failedPage: z.number().int().optional(), errorCode: z.string().optional() }),
]);

const orderKey = z.string().regex(/^orders\/cs_[A-Za-z0-9_]+\/[a-z-]+\.pdf$/);

export const podJobSpecSchema = z.strictObject({
  provider: z.literal("print_europe"),
  transport: z.literal("manual_or_sftp_drop_pending_validation"),
  orderRef: z.string().startsWith("cs_"),
  locale,
  product: z.strictObject({
    sku: z.string().min(1), quantity: z.number().int().positive(), finish: z.string().min(1),
    bleedMm: z.literal(3), dpi: z.number().int().min(300),
  }),
  artifacts: z.strictObject({ frontSheetKey: orderKey, backSheetKey: orderKey, boxDiecutKey: orderKey }),
  preflightPassed: z.literal(true),
});

export type DeckSpec = z.infer<typeof deckSpecSchema>;
export type PlayerDeck = z.infer<typeof playerDeckSchema>;
export type PreflightIssue = z.infer<typeof preflightIssueSchema>;
export type PreflightResult = z.infer<typeof preflightResultSchema>;
export type OrderStatusResponse = z.infer<typeof orderStatusResponseSchema>;
export type PodJobSpec = z.infer<typeof podJobSpecSchema>;
