import {
  getHarborEncounter,
  DEFAULT_CONTENT,
  describeTraitBehavior,
  describeTraitEffect,
  getActiveTraits,
  getActiveTraitsForUnits,
  getEffectiveUnitTraits,
  getKobyTrainingBattles,
  getStageDefinition,
  getUnitDefinition,
  getUnitFormDefinition,
  isComponentItem,
  resolveItemRecipe,
  resolvePersistentFormId,
  resolveUnitDefinition,
} from "@/game";
import { presentBattleEnvironment } from "./battleEnvironmentPresentation";
import { FOOD_STOCK_CAP, canReceiveFood, getFoodDefinition, mealForUnit } from "../game/food";
import type {
  BattleEnvironment,
  ActiveTrait,
  BattleUnitSnapshot,
  GameContent,
  ItemEffect,
  ItemKind,
  MatchBattleResult,
  MatchState,
  PlayerState,
  PvEEnemyDefinition,
  RecentBattleRecord,
  TraitTier,
  UnitDefinition,
  UnitInstance,
} from "@/game";
import type {
  BoardUnit,
  CombatFxEvent,
} from "@/components/PhaserBoard";
import { sequentialAbilityHitDelayMs } from "@/components/boardCombatPresentation";
import type { CarouselParticipantView } from "@/components/PhaserCarousel";
import {
  buildBattleOutcome,
  type BattleOutcomeRecap,
} from "@/components/battleOutcome";
import {
  buildShopDecisionPreview,
  rankItemDecisionPreviews,
  type AvailableItemDecisionPreview,
} from "@/components/decisionSupport";
import { itemVisual, traitVisual } from "@/components/gameVisualManifest";

export const CAROUSEL_COLORS = [
  "#f4cf67",
  "#df6259",
  "#62b9d1",
  "#73c68b",
  "#b986d7",
  "#e58e52",
  "#d7e1e0",
  "#4f78bb",
] as const;

export type TraitView = {
  id: string;
  name: string;
  icon: string;
  imagePath: string;
  count: number;
  next: number | null;
  tier: number;
  description: string;
  category: "Origin" | "Role";
  tierLabel: string;
  scopeLabel: "Crew-wide" | "Trait holders only" | "Triggered effect";
  staticEffects: string[];
  behaviorDescriptions: string[];
  semanticDescription: string;
  color: string;
  thresholds: Array<{ required: number; label: string; scope: string; effects: string[] }>;
  members: Array<{ id: string; name: string; cost: number; portrait: string; rarity: string }>;
};

export type RecentBattleView = RecentBattleRecord & {
  opponentName: string;
};

export type CrewPreviewView = {
  id: string;
  name: string;
  star: number;
  portrait: string;
};

export type StandingView = {
  id: string;
  name: string;
  hp: number;
  gold: number;
  level: number;
  streak: number;
  alive: boolean;
  isHuman: boolean;
  traits: TraitView[];
  inventory: ChoiceView[];
  boardUnits: BoardUnit[];
  crewPreview: CrewPreviewView[];
  recentBattles: RecentBattleView[];
  selectedDefinitionByUnit: Map<string, ShopUnitView>;
};

export type ShopUnitView = {
  id: string;
  name: string;
  shortName: string;
  cost: number;
  rarity: string;
  traits: string[];
  portrait: string;
  token: string;
  color: string;
  description: string;
  kobyTrainingBattles?: number;
  stats: {
    health: number;
    attack: number;
    defense: number;
    specialDefense?: number;
    range: number;
    attackIntervalMs: number;
  };
  ability: {
    name: string;
    description: string;
    power: number;
    effect: string;
  };
  traitDetails: Array<{
    id: string;
    name: string;
    description: string;
  }>;
  ownedCopies: number;
  mergeProgress: string;
  purchaseUpgrade: 2 | 3 | null;
  affordable: boolean;
  canReceive: boolean;
  disabledReason: string | null;
  traitPreview: Array<{
    id: string;
    name: string;
    current: number;
    next: number | null;
    activatesIfFielded: boolean;
    deltaIfFielded: 0 | 1;
  }>;
};

export type ItemEffectView = {
  kind: string;
  value: number;
  label: string;
};

export type ChoiceView = {
  id: string;
  contentId: string;
  name: string;
  description: string;
  icon: string;
  imagePath: string;
  portrait?: string;
  color: string;
  effects: ItemEffectView[];
  kind?: ItemKind;
  grantedTrait?: { id: string; name: string };
  recipeComponents?: Array<{ id: string; name: string }>;
  recipeResults?: Array<{
    componentId: string;
    componentName: string;
    resultId: string;
    resultName: string;
  }>;
  decision?: AvailableItemDecisionPreview & { recommended: boolean };
  takenByPlayerId?: string | null;
  orbitIndex?: number;
  claimedAtTick?: number | null;
};

export type FoodView = { id: string; name: string; description: string; imagePath: string; count: number };
export type GalleyView = { stock: FoodView[]; capacity: number; meal: { name: string; target: string } | null };

export type CarouselEventView = {
  id: string;
  tick: number;
  type: string;
  playerId?: string;
  choiceId?: string;
  itemId?: string;
  playerAId?: string;
  playerBId?: string;
  playerIds?: string[];
  from?: { x: number; y: number };
  to?: { x: number; y: number };
};

export type CarouselSessionView = {
  tick: number;
  durationTicks: number;
  finishAtTick: number | null;
  participants: CarouselParticipantView[];
  events: CarouselEventView[];
};

export type MatchView = {
  environment: BattleEnvironment;
  playerId: string;
  phase: MatchState["phase"];
  phaseLabel: string;
  alive: boolean;
  round: number;
  stageLabel: string;
  stagePath: Array<{ round: number; kind: string; name: string }>;
  gold: number;
  hp: number;
  level: number;
  xp: number;
  xpToNext: number;
  deployed: number;
  capacity: number;
  shopLocked: boolean;
  shop: Array<ShopUnitView | null>;
  inventory: ChoiceView[];
  boardUnits: BoardUnit[];
  galley: GalleyView;
  resultCrew: BoardUnit[];
  resultLineup: { deployed: BoardUnit[]; reserve: BoardUnit[] } | null;
  resultTraits: TraitView[];
  traits: TraitView[];
  standings: StandingView[];
  opponent: StandingView | null;
  choices: ChoiceView[];
  voyageRecruits: ShopUnitView[];
  recruitmentRoute: string | null;
  harbor: { name: string; portrait: string; offers: Array<{ id: string; name: string; description: string; imagePath: string; icon: string; isFood: boolean; goldCost: number; disabled: boolean; disabledReason: string | null }> } | null;
  carouselSession: CarouselSessionView | null;
  selectedDefinitionByUnit: Map<string, ShopUnitView>;
  itemsById: Map<string, ChoiceView>;
  economy: {
    base: number;
    interest: number;
    streak: number;
    total: number;
  };
  events: CombatFxEvent[];
  eventSequence: number;
  battleDurationSeconds: number;
  placement: number;
  winnerName: string;
  battleOutcome: BattleOutcomeRecap | null;
};

export type BattlePresentationView = {
  environment: BattleEnvironment;
  perspectivePlayerId: string;
  perspectiveName: string;
  opponentName: string;
  isGhost: boolean;
  boardUnits: BoardUnit[];
  traits: TraitView[];
  selectedDefinitionByUnit: Map<string, ShopUnitView>;
  events: CombatFxEvent[];
  eventSequence: number;
  battleDurationSeconds: number;
};

export function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function hashColor(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  const palette = [
    0xc74f3d, 0x3f8ea6, 0xd19a3a, 0x667fbe, 0x55966d, 0xa25e92, 0xc47b41,
    0x548d88,
  ];
  return palette[hash % palette.length];
}

export function cssColor(value: string): string {
  return `#${hashColor(value).toString(16).padStart(6, "0")}`;
}

function effectView(effect: ItemEffect): ItemEffectView {
  const labels: Record<ItemEffect["kind"], string> = {
    "health-flat": "Health",
    "attack-flat": "Attack",
    "defense-flat": "Defense",
    "special-defense-flat": "Special Defense",
    "shield-flat": "Shield",
    "attack-speed-percent": "Attack Speed",
    "critical-chance-percent": "Critical Chance",
    "critical-power-percent": "Critical Power",
    "luck-flat": "Luck",
    "dodge-percent": "Dodge",
    "ability-crit": "Ability Critical",
    "ability-power-percent": "Ability Power",
    "starting-energy": "Starting Energy",
    "starting-shield-max-health-percent": "Max HP Starting Shield",
    "range-flat": "Range",
    "omnivamp-percent": "Omnivamp",
  };
  const value = "value" in effect ? effect.value : 0;
  return {
    kind: effect.kind,
    value,
    label:
      effect.kind === "ability-crit"
        ? labels[effect.kind]
        : effect.kind === "starting-shield-max-health-percent"
          ? `${value}% ${labels[effect.kind]}`
        : `+${value}${effect.kind.endsWith("-percent") ? "%" : ""} ${labels[effect.kind]}`,
  };
}

export function createItemView(
  itemId: string,
  content: GameContent = DEFAULT_CONTENT,
): ChoiceView {
  const item = content.items.find((candidate) => candidate.id === itemId);
  const visual = itemVisual(itemId, item?.icon ?? "✦");
  const grantedTrait = item?.grantedTraitId
    ? content.traits.find((trait) => trait.id === item.grantedTraitId)
    : undefined;
  const recipeEntry = item?.kind === "completed"
    ? Object.entries(content.itemRecipes).find(([, resultId]) => resultId === item.id)
    : undefined;
  const recipeComponents = recipeEntry?.[0].split("::").flatMap((componentId) => {
    const component = content.items.find((candidate) => candidate.id === componentId);
    return component ? [{ id: component.id, name: component.name }] : [];
  });
  const recipeResults = item?.kind === "component"
    ? content.items
        .filter((candidate) => candidate.kind === "component")
        .flatMap((component) => {
          const resultId = resolveItemRecipe(item.id, component.id, content);
          const result = resultId
            ? content.items.find((candidate) => candidate.id === resultId)
            : undefined;
          return result
            ? [{
                componentId: component.id,
                componentName: component.name,
                resultId: result.id,
                resultName: result.name,
              }]
            : [];
        })
    : undefined;
  return {
    id: itemId,
    contentId: itemId,
    name: item?.name ?? titleCase(itemId),
    description:
      item?.description ?? "Equip this treasure to a selected crew member.",
    icon: visual.fallbackGlyph,
    imagePath: visual.imagePath,
    color: cssColor(itemId),
    effects: item?.effects.map(effectView) ?? [],
    ...(item ? { kind: item.kind } : {}),
    ...(grantedTrait
      ? { grantedTrait: { id: grantedTrait.id, name: grantedTrait.name } }
      : {}),
    ...(recipeComponents ? { recipeComponents } : {}),
    ...(recipeResults ? { recipeResults } : {}),
  };
}

export type ItemEquipPreviewView = {
  eligible: boolean;
  kind: "direct" | "craft";
  resultId: string;
  resultName: string;
  heldComponentName?: string;
  returnsToInventory: boolean;
  message: string;
};

export function createItemEquipPreview(
  unit: Pick<UnitInstance, "definitionId" | "formId" | "items">,
  incomingItemId: string,
  content: GameContent = DEFAULT_CONTENT,
): ItemEquipPreviewView | null {
  const incoming = content.items.find((item) => item.id === incomingItemId);
  if (!incoming) return null;
  const heldComponent = isComponentItem(incoming)
    ? unit.items
        .map((itemId) => content.items.find((item) => item.id === itemId))
        .find(isComponentItem)
    : undefined;
  const resultId = heldComponent
    ? resolveItemRecipe(heldComponent.id, incoming.id, content)
    : null;
  const result = resultId
    ? content.items.find((item) => item.id === resultId)
    : incoming;
  if (!result) return null;
  const effectiveTraits = getEffectiveUnitTraits(unit, content);
  const returnsToInventory = Boolean(
    heldComponent &&
    (unit.items.includes(result.id) ||
      (result.grantedTraitId && effectiveTraits.includes(result.grantedTraitId))),
  );
  const duplicateDirect = !heldComponent && unit.items.includes(result.id);
  const redundantDirect = Boolean(
    !heldComponent &&
    result.grantedTraitId &&
    effectiveTraits.includes(result.grantedTraitId),
  );
  const eligible = heldComponent
    ? true
    : !duplicateDirect && !redundantDirect && unit.items.length < content.config.itemCap;
  const kind = heldComponent ? "craft" as const : "direct" as const;
  const message = heldComponent
    ? returnsToInventory
      ? `${heldComponent.name} + ${incoming.name} crafts ${result.name}; the redundant result moves to inventory.`
      : `${heldComponent.name} + ${incoming.name} crafts and equips ${result.name}.`
    : duplicateDirect
      ? `${result.name} cannot be equipped twice on the same unit.`
    : redundantDirect
      ? `${result.name} cannot be equipped because this unit already has ${result.grantedTraitId}.`
      : eligible
        ? `${result.name} equips directly.`
        : `This unit already holds the maximum number of items.`;
  return {
    eligible,
    kind,
    resultId: result.id,
    resultName: result.name,
    ...(heldComponent ? { heldComponentName: heldComponent.name } : {}),
    returnsToInventory,
    message,
  };
}

export function activateItemEquip(
  itemId: string,
  preview: ItemEquipPreviewView | null,
  disabled: boolean,
  onEquip: (itemId: string) => void,
): void {
  if (disabled || preview?.eligible === false) return;
  onEquip(itemId);
}

function rarityForCost(cost: number): string {
  return ["Common", "Common", "Rare", "Epic", "Legendary", "Mythic"][cost] ?? "Common";
}

export function createUnitReferenceView(
  definition: UnitDefinition | PvEEnemyDefinition,
  content: GameContent,
): ShopUnitView {
  const playable = "cost" in definition;
  const ability = definition.ability;
  const traits = playable ? definition.traits : [];
  const sharedPlaceholder = definition.assetPath.endsWith("/placeholder.svg")
    ? definition.assetPath
    : null;
  return {
    id: definition.id,
    name: definition.name,
    shortName: definition.name.split(" ")[0],
    cost: playable ? definition.cost : 1,
    rarity: rarityForCost(playable ? definition.cost : 1),
    traits,
    portrait: sharedPlaceholder ?? `/assets/portraits/${slugify(definition.id)}.png`,
    token: sharedPlaceholder ?? `/assets/tokens/${slugify(definition.id)}.png`,
    color: cssColor(definition.id),
    description:
      ability?.description ??
      (traits.length ? traits.map(titleCase).join(" · ") : "Grand Line fighter"),
    stats: {
      health: definition.stats.health,
      attack: definition.stats.attack,
      defense: definition.stats.defense,
      specialDefense: definition.stats.specialDefense ?? definition.stats.defense,
      range: definition.stats.range,
      attackIntervalMs: definition.stats.attackIntervalMs,
    },
    ability: {
      name: ability?.name ?? "Crew Technique",
      description:
        ability?.description ??
        "Unleashes a signature technique at full energy.",
      power: ability?.power ?? 0,
      effect: ability?.effect ?? "damage",
    },
    traitDetails: traits.map((traitId) => {
      const trait = content.traits.find((candidate) => candidate.id === traitId);
      return {
        id: traitId,
        name: trait?.name ?? titleCase(traitId),
        description:
          trait?.description ??
          "Deploy distinct crew members to strengthen this bond.",
      };
    }),
    ownedCopies: 0,
    mergeProgress: "0 / 3 → ★★",
    purchaseUpgrade: null,
    affordable: true,
    canReceive: true,
    disabledReason: null,
    traitPreview: [],
  };
}

function definitionView(
  definitionId: string,
  content: GameContent,
  formId?: string,
): ShopUnitView {
  const playable = resolveUnitDefinition(definitionId, formId, content);
  if (playable) {
    const view = createUnitReferenceView(playable, content);
    const form = getUnitFormDefinition(formId, content);
    if (form?.baseDefinitionId !== definitionId) return view;
    return {
      ...view,
      portrait: form.presentation?.portrait ?? view.portrait,
      token: form.presentation?.token ?? view.token,
    };
  }
  const enemy = content.enemies.find(
    (candidate) => candidate.id === definitionId,
  );
  if (enemy) return createUnitReferenceView(enemy, content);
  const fallback: PvEEnemyDefinition = {
    id: definitionId,
    name: titleCase(definitionId),
    stats: {
      health: 100,
      attack: 10,
      defense: 0,
      range: 1,
      attackIntervalMs: 1_000,
      moveIntervalMs: 500,
    },
    assetPath: `/assets/tokens/${slugify(definitionId)}.png`,
  };
  return createUnitReferenceView(fallback, content);
}

function ownedCopies(
  instances: readonly UnitInstance[],
  definitionId: string,
): number {
  return instances.reduce((total, instance) => {
    if (instance.definitionId !== definitionId) return total;
    return total + (instance.star === 3 ? 9 : instance.star === 2 ? 3 : 1);
  }, 0);
}

function enrichUnitView(
  base: ShopUnitView,
  owner: PlayerState,
  content: GameContent,
): ShopUnitView {
  const definition = content.units.find((candidate) => candidate.id === base.id);
  if (!definition) return base;
  const preview = buildShopDecisionPreview(definition.id, owner, content);
  if (!preview.available) return base;
  return {
    ...base,
    ownedCopies: ownedCopies(Object.values(owner.units), definition.id),
    mergeProgress: preview.merge.progress.label,
    purchaseUpgrade: preview.merge.purchaseUpgrade,
    affordable: preview.affordable,
    canReceive: preview.canReceive,
    disabledReason:
      preview.disabledReason?.code.replaceAll("_", " ") ?? null,
    traitPreview: preview.traits.map((trait) => ({
      id: trait.id,
      name: trait.name,
      current: trait.currentCount,
      next: trait.nextThreshold,
      activatesIfFielded: trait.activatesTier,
      deltaIfFielded: trait.deltaIfFielded,
    })),
  };
}

function itemHealth(instance: Pick<UnitInstance, "items">, content: GameContent): number {
  return instance.items.reduce((sum, itemId) => {
    const item = content.items.find((candidate) => candidate.id === itemId);
    return (
      sum +
      (item?.effects.reduce(
        (itemSum, effect) =>
          itemSum + (effect.kind === "health-flat" ? effect.value : 0),
        0,
      ) ?? 0)
    );
  }, 0);
}

function planningMaxHp(
  instance: Pick<UnitInstance, "definitionId" | "formId" | "star" | "items">,
  content: GameContent,
): number {
  const definition = resolveUnitDefinition(
    instance.definitionId,
    resolvePersistentFormId(instance, content),
    content,
  );
  const scale = instance.star === 3 ? 3.24 : instance.star === 2 ? 1.8 : 1;
  return (
    Math.round((definition?.stats.health ?? 100) * scale) +
    itemHealth(instance, content)
  );
}

function boardLocation(
  player: PlayerState,
): Map<string, { x: number; y: number }> {
  return new Map(
    Object.entries(player.board).map(([key, unitId]) => {
      const [x = 0, y = 0] = key.split(",").map(Number);
      return [unitId, { x, y }];
    }),
  );
}

function resultForPlayer(
  state: MatchState,
  playerId: string,
): MatchBattleResult | null {
  return (
    state.lastResults.find(
      (result) =>
        result.playerAId === playerId || result.playerBId === playerId,
    ) ?? null
  );
}

function unitInstanceForSnapshot(
  snapshot: BattleUnitSnapshot,
  players: readonly PlayerState[],
): UnitInstance | null {
  const instanceId = snapshot.id.split(":").at(-1);
  if (!instanceId) return null;
  for (const player of players) {
    const instance = player.units[instanceId];
    if (instance) return instance;
  }
  return null;
}

function buildBoardUnits(
  state: MatchState,
  player: PlayerState,
  opponent: PlayerState | null,
  content: GameContent,
  includeBattleResult = true,
): { units: BoardUnit[]; views: Map<string, ShopUnitView> } {
  const units: BoardUnit[] = [];
  const views = new Map<string, ShopUnitView>();
  const pairing = state.pairings.find(
    (candidate) =>
      candidate.playerAId === player.id || candidate.playerBId === player.id,
  );
  const ghostOwnerId =
    pairing?.playerBId === null ? pairing?.ghostOfPlayerId : null;

  const addOwner = (owner: PlayerState, team: "player" | "enemy") => {
    const locations = boardLocation(owner);
    for (const instance of Object.values(owner.units)) {
      const location = locations.get(instance.id);
      const benchSlot = owner.bench.indexOf(instance.id);
      if (!location && benchSlot < 0) continue;
      if (team === "enemy" && !location) continue;
      const prefix =
        state.phase === "battle"
          ? team === "enemy" && owner.id === ghostOwnerId
            ? `ghost-${owner.id}`
            : owner.id
          : null;
      const id = prefix ? `${prefix}:${instance.id}` : instance.id;
      const formId = resolvePersistentFormId(instance, content) ?? undefined;
      const view = enrichUnitView(
        definitionView(instance.definitionId, content, formId),
        owner,
        content,
      );
      const maxHp = planningMaxHp(instance, content);
      views.set(id, team === "player" && instance.definitionId === "koby" && !formId
        ? { ...view, kobyTrainingBattles: getKobyTrainingBattles(instance) }
        : view);
      units.push({
        id,
        contentId: instance.definitionId,
        ...(formId ? { formId } : {}),
        name: view.name,
        shortName: view.shortName,
        color: hashColor(instance.definitionId),
        team,
        zone: location ? "board" : "bench",
        x:
          team === "enemy"
            ? content.config.boardWidth - 1 - (location?.x ?? 0)
            : location?.x ?? 0,
        y:
          team === "enemy"
            ? content.config.boardHeight - 1 - (location?.y ?? 0)
            : location?.y ?? 0,
        slot: Math.max(0, benchSlot),
        star: instance.star,
        items: instance.items.slice(0, 3),
        ...(mealForUnit(owner.pendingMeal, instance.id) ? { foodId: owner.pendingMeal?.foodId } : {}),
        hp: maxHp,
        maxHp,
        shield: 0,
        energy: 0,
        maxEnergy: 100,
        portrait: view.token,
      });
    }
  };

  addOwner(player, "player");
  if (opponent) addOwner(opponent, "enemy");
  if (!includeBattleResult) return { units, views };

  const result = resultForPlayer(state, player.id);
  if (!result) return { units, views };
  const mirror = result.playerBId === player.id;
  for (const snapshot of result.initialUnits) {
    const view = definitionView(
      snapshot.definitionId,
      content,
      snapshot.formId,
    );
    const instance = unitInstanceForSnapshot(snapshot, state.players);
    const owner = instance
      ? state.players.find((candidate) => candidate.units[instance.id])
      : null;
    const enriched = instance && owner
      ? enrichUnitView(view, owner, content)
      : view;
    const x = mirror
      ? content.config.boardWidth - 1 - snapshot.x
      : snapshot.x;
    const y = mirror
      ? content.config.boardHeight - 1 - snapshot.y
      : snapshot.y;
    const existing = units.find((candidate) => candidate.id === snapshot.id);
    views.set(snapshot.id, enriched);
    if (existing) {
      Object.assign(existing, {
        contentId: snapshot.definitionId,
        formId: snapshot.formId,
        foodId: snapshot.foodId,
        name: enriched.name,
        shortName: enriched.shortName,
        color: hashColor(snapshot.definitionId),
        team: snapshot.teamId === player.id ? "player" : "enemy",
        zone: "board",
        x,
        y,
        star: snapshot.star,
        items: (snapshot.items ?? instance?.items ?? []).slice(0, 3),
        hp: snapshot.hp,
        maxHp: snapshot.maxHp,
        shield: snapshot.shield,
        energy: snapshot.energy,
        maxEnergy: snapshot.maxEnergy,
        portrait: enriched.token,
      });
      continue;
    }
    units.push({
      id: snapshot.id,
      contentId: snapshot.definitionId,
      ...(snapshot.formId ? { formId: snapshot.formId } : {}),
      ...(snapshot.foodId ? { foodId: snapshot.foodId } : {}),
      name: enriched.name,
      shortName: enriched.shortName,
      color: hashColor(snapshot.definitionId),
      team: snapshot.teamId === player.id ? "player" : "enemy",
      zone: "board",
      x,
      y,
      slot: 0,
      star: snapshot.star,
      items: (snapshot.items ?? instance?.items ?? []).slice(0, 3),
      hp: snapshot.hp,
      maxHp: snapshot.maxHp,
      shield: snapshot.shield,
      energy: snapshot.energy,
      maxEnergy: snapshot.maxEnergy,
      portrait: enriched.token,
    });
  }
  for (const snapshot of result.finalUnits) {
    const existing = units.find((candidate) => candidate.id === snapshot.id);
    if (!existing) continue;
    existing.hp = existing.maxHp;
    existing.finalHp = snapshot.hp;
    existing.finalShield = snapshot.shield;
    existing.finalEnergy = snapshot.energy;
  }
  return { units, views };
}

function traitScopeLabel(tier: TraitTier | null): TraitView["scopeLabel"] {
  if (tier && tier.effects.length === 0 && tier.behaviors?.length) return "Triggered effect";
  return tier?.effectScope === "holders" ? "Trait holders only" : "Crew-wide";
}

export function createTraitViews(
  activeTraits: readonly ActiveTrait[],
  content: GameContent,
): TraitView[] {
  const definitions = new Map(content.traits.map((trait) => [trait.id, trait]));
  return activeTraits
    .filter((active) => active.count > 0)
    .map((active) => {
      const definition = definitions.get(active.traitId);
      const visual = traitVisual(active.traitId);
      const nextTier = definition?.tiers.find(
        (tier) => tier.required > active.count,
      );
      const presentationTier = active.tier ?? nextTier ?? null;
      const scopeLabel = traitScopeLabel(presentationTier);
      const staticEffects =
        presentationTier?.effects.map(describeTraitEffect) ?? [];
      const behaviorDescriptions =
        presentationTier?.behaviors?.map(describeTraitBehavior) ?? [];
      const tierLabel = active.tier
        ? active.tier.label
        : nextTier
          ? `Next at ${nextTier.required}: ${nextTier.label}`
          : "No active tier";
      const thresholdDescription = active.tier
        ? nextTier
          ? `Current count: ${active.count}. Active threshold: ${active.tier.required}. Next threshold: ${nextTier.required}.`
          : `Current count: ${active.count}. Active threshold: ${active.tier.required}. Maximum tier reached.`
        : `Current count: ${active.count}. Inactive. Next threshold: ${nextTier?.required ?? "none"}.`;
      const name = definition?.name ?? titleCase(active.traitId);
      const description =
        definition?.description ??
        "Field more crew with this bond to strengthen its effect.";
      const category = definition?.category === "role"
        ? "Role" as const
        : "Origin" as const;
      return {
        id: active.traitId,
        name,
        icon: visual.fallbackGlyph,
        imagePath: visual.imagePath,
        count: active.count,
        next: nextTier?.required ?? null,
        tier: active.tierIndex + 1,
        description,
        category,
        tierLabel,
        scopeLabel,
        staticEffects,
        behaviorDescriptions,
        semanticDescription: [
          `${name}, ${category}.`,
          thresholdDescription,
          `${scopeLabel}.`,
          staticEffects.join(", "),
          behaviorDescriptions.join(" "),
        ].filter(Boolean).join(" "),
        color: visual.imagePath ? visual.color : cssColor(active.traitId),
        thresholds: definition?.tiers.map(tier => ({
          required: tier.required, label: tier.label,
          scope: traitScopeLabel(tier),
          effects: [...tier.effects.map(describeTraitEffect), ...(tier.behaviors?.map(describeTraitBehavior) ?? [])],
        })) ?? [],
        members: content.units.filter(unit => unit.traits.includes(active.traitId))
          .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id))
          .map(unit => {
            const { portrait, rarity } = createUnitReferenceView(unit, content);
            return { id: unit.id, name: unit.name, cost: unit.cost, portrait, rarity };
          }),
      };
    })
    .sort(
      (left, right) =>
        right.tier - left.tier || right.count - left.count,
    );
}

function traitViews(
  player: PlayerState,
  content: GameContent,
): TraitView[] {
  return createTraitViews(getActiveTraits(player, content), content);
}

function recentBattleViews(
  player: PlayerState,
  names: ReadonlyMap<string, string>,
): RecentBattleView[] {
  return player.recentBattles.slice(-5).reverse().map((battle) => ({
    ...battle,
    opponentName:
      names.get(battle.opponentId) ??
      (battle.isGhost ? "Ghost Fleet" : "Unknown Captain"),
  }));
}

function combatEvents(
  state: MatchState,
  playerId: string,
  content: GameContent,
): { events: CombatFxEvent[]; sequence: number; durationSeconds: number } {
  const result = resultForPlayer(state, playerId) ?? state.lastResults[0] ?? null;
  if (!result) {
    return {
      events: [],
      sequence: state.round * 100,
      durationSeconds: 1,
    };
  }
  const mirror = result.playerBId === playerId;
  const abilityById = new Map(
    [
      ...content.units.flatMap((definition) => [definition.ability]),
      ...content.enemies.flatMap((definition) =>
        definition.ability ? [definition.ability] : [],
      ),
      ...content.forms.flatMap((form) => form.ability ? [form.ability] : []),
    ].map((ability) => [ability.id, ability] as const),
  );
  const definitionByUnit = new Map(
    result.initialUnits.map((unit) => [unit.id, unit]),
  );
  const formIdByUnit = new Map(
    result.initialUnits.map((unit) => [unit.id, unit.formId]),
  );
  const criticalAttacks = new Set(
    result.events.flatMap((event) =>
      event.type === "attack" && event.critical
        ? [`${event.tick}:${event.sourceId}:${event.targetId}`]
        : [],
    ),
  );
  const presentationOffsetByEventIndex = new Map<number, number>();
  const lastDamageOffsetByTarget = new Map<
    string,
    { tick: number; offsetMs: number }
  >();
  let activeSequentialHit: {
    tick: number;
    sourceId: string;
    targetId: string;
    offsetMs: number;
  } | null = null;
  result.events.forEach((event, index) => {
    if (event.type === "ability-hit") {
      const offsetMs = sequentialAbilityHitDelayMs(event.hitIndex);
      activeSequentialHit = {
        tick: event.tick,
        sourceId: event.sourceId,
        targetId: event.targetId,
        offsetMs,
      };
      presentationOffsetByEventIndex.set(index, offsetMs);
      return;
    }
    if (
      activeSequentialHit &&
      event.tick === activeSequentialHit.tick &&
      event.type === "damage" &&
      event.damageKind === "ability" &&
      event.sourceId === activeSequentialHit.sourceId &&
      event.targetId === activeSequentialHit.targetId
    ) {
      presentationOffsetByEventIndex.set(index, activeSequentialHit.offsetMs);
      lastDamageOffsetByTarget.set(event.targetId, {
        tick: event.tick,
        offsetMs: activeSequentialHit.offsetMs,
      });
      return;
    }
    if (
      activeSequentialHit &&
      event.tick === activeSequentialHit.tick &&
      (event.type === "energy" ||
        event.type === "heal" ||
        event.type === "shield" ||
        event.type === "status")
    ) {
      presentationOffsetByEventIndex.set(index, activeSequentialHit.offsetMs);
      return;
    }
    if (event.type === "death") {
      const damageTiming = lastDamageOffsetByTarget.get(event.unitId);
      if (damageTiming?.tick === event.tick) {
        presentationOffsetByEventIndex.set(index, damageTiming.offsetMs);
      }
      return;
    }
    if (
      event.type === "cast" ||
      event.type === "attack" ||
      event.type === "unit-move" ||
      event.type === "unit-displace"
    ) {
      activeSequentialHit = null;
    }
  });
  const point = (value: { x: number; y: number }) =>
    mirror
      ? {
          x: content.config.boardWidth - 1 - value.x,
          y: content.config.boardHeight - 1 - value.y,
        }
      : { ...value };
  const events = result.events.flatMap((event, index): CombatFxEvent[] => {
    if (event.type === "battle-start") return [];
    const id = `${state.round}-${index}`;
    if (event.type === "battle-end") return [{ id, tick: event.tick, kind: "end" }];
    const offsetMs = presentationOffsetByEventIndex.get(index);
    const presentationTiming =
      offsetMs === undefined ? {} : { presentationOffsetMs: offsetMs };
    if (event.type === "unit-move") {
      const to = point(event.to);
      return [{
        id,
        tick: event.tick,
        kind: "move",
        sourceId: event.unitId,
        toX: to.x,
        toY: to.y,
      }];
    }
    if (event.type === "unit-displace") {
      return [{
        id,
        tick: event.tick,
        kind: "displace",
        sourceId: event.sourceId,
        unitId: event.unitId,
        abilityId: event.abilityId,
        movementKind: event.movementKind,
        from: point(event.from),
        to: point(event.to),
      }];
    }
    if (event.type === "unit-transform") {
      formIdByUnit.set(event.unitId, event.toFormId);
      const form = getUnitFormDefinition(event.toFormId, content);
      return [{
        id,
        tick: event.tick,
        kind: "transform",
        sourceId: event.unitId,
        targetId: event.unitId,
        unitId: event.unitId,
        fromFormId: event.fromFormId,
        toFormId: event.toFormId,
        hp: event.hp,
        maxHp: event.maxHp,
        label: form?.name ?? titleCase(event.toFormId),
      }];
    }
    if (event.type === "unit-resurrect") {
      formIdByUnit.set(event.unitId, event.formId);
      return [{
        id,
        tick: event.tick,
        kind: "resurrect",
        sourceId: event.unitId,
        targetId: event.unitId,
        unitId: event.unitId,
        hp: event.hp,
        maxHp: event.maxHp,
        ...(event.formId ? { toFormId: event.formId } : {}),
        label: "Phoenix Feather",
      }];
    }
    if (event.type === "attack") {
      return [{
        id,
        tick: event.tick,
        kind: "attack",
        sourceId: event.sourceId,
        targetId: event.targetId,
        critical: event.critical,
      }];
    }
    if (event.type === "cast") {
      const ability = abilityById.get(event.abilityId);
      const sourceSnapshot = definitionByUnit.get(event.sourceId);
      const sourceAbility = sourceSnapshot
        ? resolveUnitDefinition(
            sourceSnapshot.definitionId,
            formIdByUnit.get(event.sourceId),
            content,
          )?.ability ?? content.enemies.find(
            (definition) => definition.id === sourceSnapshot.definitionId,
          )?.ability
        : undefined;
      const presentedAbility = sourceAbility ?? ability;
      const pattern = presentedAbility?.pattern ?? "single";
      const telegraph: CombatFxEvent["telegraph"] =
        pattern === "line"
          ? "line"
          : event.targetIds.length > 1 ||
              pattern === "adjacent" ||
              pattern === "all-enemies"
            ? "area"
            : "target";
      return [{
        id,
        tick: event.tick,
        kind: "cast",
        sourceId: event.sourceId,
        targetId: event.targetIds[0],
        targetIds: [...event.targetIds],
        abilityId: event.abilityId,
        abilityName:
          presentedAbility?.name ?? titleCase(event.abilityId),
        telegraph,
        deferImpactToAbilityHits: Boolean(
          presentedAbility?.sequentialStrike,
        ),
      }];
    }
    if (event.type === "ability-hit") {
      return [{
        id,
        tick: event.tick,
        ...presentationTiming,
        kind: "ability-hit",
        sourceId: event.sourceId,
        targetId: event.targetId,
        abilityId: event.abilityId,
        hitIndex: event.hitIndex,
        hitCount: event.hitCount,
        finisher: event.finisher,
      }];
    }
    if (event.type === "homie-attack") {
      return [{
        id,
        tick: event.tick,
        kind: "homie-attack",
        sourceId: event.sourceId,
        targetId: event.targetId,
        targetIds: event.targetIds,
        to: point(event.center),
      }];
    }
    if (event.type === "damage") {
      return [{
        id,
        tick: event.tick,
        ...presentationTiming,
        kind: "damage",
        sourceId: event.sourceId,
        targetId: event.targetId,
        amount: event.amount,
        healthDamage: event.healthDamage,
        shieldDamage: event.shieldDamage,
        damageKind: event.damageKind,
        critical: criticalAttacks.has(
          `${event.tick}:${event.sourceId}:${event.targetId}`,
        ),
      }];
    }
    if (event.type === "energy") {
      return [{
        id,
        tick: event.tick,
        ...presentationTiming,
        kind: "energy",
        sourceId: event.sourceId ?? event.unitId,
        targetId: event.unitId,
        energyDelta: event.amount,
        energyValue: event.value,
        reason: event.reason,
      }];
    }
    if (event.type === "dodge") {
      return [{
        id,
        tick: event.tick,
        kind: "dodge",
        sourceId: event.sourceId,
        targetId: event.targetId,
      }];
    }
    if (event.type === "buff") {
      return [{
        id,
        tick: event.tick,
        kind: "buff",
        sourceId: event.sourceId,
        targetId: event.targetId,
        amount: event.amount,
        stat: event.stat,
        reason: event.reason,
      }];
    }
    if (event.type === "heal" || event.type === "shield") {
      return [{
        id,
        tick: event.tick,
        ...presentationTiming,
        kind: event.type,
        sourceId: event.sourceId,
        targetId: event.targetId,
        amount: event.amount,
      }];
    }
    if (event.type === "status") {
      return [{
        id,
        tick: event.tick,
        ...presentationTiming,
        kind: "status",
        sourceId: event.sourceId,
        targetId: event.targetId,
        status: event.status,
        durationTicks: event.durationTicks,
      }];
    }
    if (event.type === "status-end") return [{ id, tick: event.tick, kind: "status-end", targetId: event.targetId, status: event.status }];
    if (event.type === "death") {
      return [{
        id,
        tick: event.tick,
        ...presentationTiming,
        kind: "defeat",
        sourceId: event.sourceId ?? undefined,
        targetId: event.unitId,
      }];
    }
    return [];
  });
  return {
    events,
    sequence:
      state.round * 100 +
      Math.max(0, state.lastResults.indexOf(result)) * 2 +
      (result.playerBId === playerId ? 2 : 1),
    durationSeconds: Math.max(
      1,
      Math.ceil(
        (result.durationTicks * content.config.combatTickMs) / 1_000,
      ),
    ),
  };
}

export function selectBattlePresentation(
  state: MatchState,
  perspectivePlayerId: string,
  content: GameContent = DEFAULT_CONTENT,
): BattlePresentationView | null {
  if (state.phase !== "battle") return null;
  const perspectivePlayer = state.players.find(
    (candidate) => candidate.id === perspectivePlayerId,
  );
  const result = resultForPlayer(state, perspectivePlayerId);
  if (!perspectivePlayer || !result) return null;

  const isPlayerA = result.playerAId === perspectivePlayerId;
  const isGhost =
    isPlayerA && result.playerBId === null && result.ghostOfPlayerId !== null;
  const opponentId = isPlayerA
    ? result.playerBId ?? result.ghostOfPlayerId
    : result.playerAId;
  const opponentPlayer = opponentId
    ? state.players.find((candidate) => candidate.id === opponentId) ?? null
    : null;
  const board = buildBoardUnits(
    state,
    perspectivePlayer,
    opponentPlayer,
    content,
  );
  const combat = combatEvents(state, perspectivePlayerId, content);
  const stage = getStageDefinition(state.round, content);
  const frozenTraits = getActiveTraitsForUnits(
    result.initialUnits.filter(
      (snapshot) => snapshot.teamId === perspectivePlayerId,
    ),
    content,
  );

  return {
    perspectivePlayerId,
    environment: presentBattleEnvironment(result.environment, !isPlayerA, content.config.boardWidth, content.config.boardHeight),
    perspectiveName: perspectivePlayer.name,
    opponentName: isGhost
      ? `Ghost of ${opponentPlayer?.name ?? "Unknown Captain"}`
      : opponentPlayer?.name ?? stage.name,
    isGhost,
    boardUnits: board.units,
    traits: createTraitViews(frozenTraits, content),
    selectedDefinitionByUnit: board.views,
    events: combat.events,
    eventSequence: combat.sequence,
    battleDurationSeconds: combat.durationSeconds,
  };
}

function itemChoices(
  state: MatchState,
  player: PlayerState,
  content: GameContent,
): ChoiceView[] {
  if (state.phase === "carousel") {
    return selectCarouselView(state, content).choices;
  }
  return (state.pendingItemChoices[player.id] ?? []).map((itemId) =>
    createItemView(itemId, content),
  );
}

function enrichChoiceDecisions(
  choices: ChoiceView[],
  player: PlayerState,
  content: GameContent,
): ChoiceView[] {
  const ranked = rankItemDecisionPreviews(
    choices
      .filter((choice) => !choice.takenByPlayerId)
      .map((choice) => choice.contentId),
    player,
    content,
  );
  const decisionById = new Map(
    ranked.flatMap((decision) =>
      decision.available ? [[decision.itemId, decision] as const] : [],
    ),
  );
  const recommendedItemId = ranked.find(
    (decision) => decision.available,
  )?.itemId;
  const recommendedChoiceId = choices
    .filter(
      (choice) =>
        !choice.takenByPlayerId && choice.contentId === recommendedItemId,
    )
    .sort((left, right) => left.id.localeCompare(right.id))[0]?.id;
  return choices.map((choice) => {
    const decision = decisionById.get(choice.contentId);
    return decision
      ? {
          ...choice,
          decision: {
            ...decision,
            recommended: choice.id === recommendedChoiceId,
          },
        }
      : choice;
  });
}

function finalCrewUnits(
  player: PlayerState,
  board: { units: BoardUnit[]; views: Map<string, ShopUnitView> },
  content: GameContent,
): BoardUnit[] {
  if (player.finalCrew.length === 0) {
    return resultCrewUnits(Object.values(player.units), player, board, content, "final");
  }
  return resultCrewUnits(player.finalCrew, player, board, content, "final");
}

function resultCrewUnits(
  units: readonly Pick<UnitInstance, "id" | "definitionId" | "formId" | "star" | "items">[],
  player: PlayerState,
  board: { views: Map<string, ShopUnitView> },
  content: GameContent,
  prefix: string,
): BoardUnit[] {
  return units.map((instance, index) => {
    const formId = prefix === "deployed"
      ? instance.formId
      : resolvePersistentFormId(instance, content) ?? undefined;
    const view = enrichUnitView(
      definitionView(
        instance.definitionId,
        content,
        formId,
      ),
      player,
      content,
    );
    const id = `${prefix}:${instance.id}`;
    const maxHp = planningMaxHp(instance, content);
    board.views.set(id, view);
    return {
      id,
      contentId: instance.definitionId,
      ...(formId ? { formId } : {}),
      name: view.name,
      shortName: view.shortName,
      color: hashColor(instance.definitionId),
      team: "player",
      zone: "bench",
      x: index % content.config.boardWidth,
      y: content.config.boardHeight - 1,
      slot: index,
      star: instance.star,
      items: [...instance.items],
      hp: maxHp,
      maxHp,
      portrait: view.token,
    };
  });
}

export function selectCarouselView(
  state: MatchState,
  content: GameContent = DEFAULT_CONTENT,
  perspectivePlayerId?: string,
) {
  const player = perspectivePlayerId === undefined
    ? state.players.find((candidate) => !candidate.isBot) ?? state.players[0]
    : state.players.find((candidate) => candidate.id === perspectivePlayerId);
  if (!player) throw new Error("Carousel view requires a living captain.");
  const choices = state.carouselChoices.map((choice) => ({
    ...createItemView(choice.itemId, content),
    id: choice.id,
    takenByPlayerId: choice.takenByPlayerId,
    orbitIndex: choice.orbitIndex,
    claimedAtTick: choice.claimedAtTick,
  }));
  const enrichedChoices = enrichChoiceDecisions(choices, player, content);
  const names = new Map(
    state.players.map((candidate) => [candidate.id, candidate.name]),
  );
  const session = state.carouselSession;
  return {
    playerId: player.id,
    phase: state.phase,
    round: state.round,
    choices: enrichedChoices,
    carouselSession: session
      ? {
          tick: session.tick,
          durationTicks: session.durationTicks,
          finishAtTick: session.finishAtTick,
          participants: session.participants.map((participant, index) => ({
            playerId: participant.playerId,
            name: names.get(participant.playerId) ?? "Rival",
            rank: participant.rank,
            paletteIndex:
              participant.playerId === player.id ? 0 : (index % 7) + 1,
            color:
              CAROUSEL_COLORS[
                participant.playerId === player.id ? 0 : (index % 7) + 1
              ],
            spawnPosition: { ...participant.spawnPosition },
            position: { ...participant.position },
            targetPosition: { ...participant.targetPosition },
            releaseTick: participant.releaseTick,
            reactionDelayTicks: participant.reactionDelayTicks,
            moving: participant.moving,
            claimedChoiceId: participant.claimedChoiceId,
          })),
          events: session.events.map((event) => ({ ...event })),
        }
      : null,
  };
}

export function selectMatchView(
  state: MatchState,
  content: GameContent = DEFAULT_CONTENT,
  perspectivePlayerId?: string,
): MatchView {
  const player = perspectivePlayerId === undefined
    ? state.players.find((candidate) => !candidate.isBot) ?? state.players[0]
    : state.players.find((candidate) => candidate.id === perspectivePlayerId);
  if (!player) throw new Error("Cannot build a match view without players.");
  const stage = getStageDefinition(state.round, content);
  const pairing = state.pairings.find(
    (candidate) =>
      candidate.playerAId === player.id || candidate.playerBId === player.id,
  );
  const opponentId = pairing
    ? pairing.playerAId === player.id
      ? pairing.playerBId ?? pairing.ghostOfPlayerId
      : pairing.playerAId
    : null;
  const opponentPlayer = opponentId
    ? state.players.find((candidate) => candidate.id === opponentId) ?? null
    : null;
  const board = buildBoardUnits(state, player, opponentPlayer, content);
  const names = new Map(
    state.players.map((candidate) => [candidate.id, candidate.name]),
  );
  const standings = state.players
    .map((candidate): StandingView => {
      const scoutingBoard = buildBoardUnits(
        state,
        candidate,
        null,
        content,
        false,
      );
      const privateScouting = perspectivePlayerId !== undefined && candidate.id !== player.id;
      const scoutingUnits = privateScouting
        ? scoutingBoard.units.filter((unit) => unit.zone === "board")
        : scoutingBoard.units;
      const crewPreview = scoutingBoard.units
        .filter((unit) => unit.zone === "board")
        .sort(
          (left, right) =>
            right.star - left.star || left.id.localeCompare(right.id),
        )
        .slice(0, 5)
        .map((unit) => ({
          id: unit.id,
          name: unit.name,
          star: unit.star,
          portrait:
            scoutingBoard.views.get(unit.id)?.portrait ?? unit.portrait ?? "",
        }));
      return {
        id: candidate.id,
        name: candidate.name,
        hp: Math.max(0, candidate.hp),
        gold: Math.max(0, candidate.gold),
        level: Math.max(1, candidate.level),
        streak: candidate.winStreak || -candidate.lossStreak,
        alive: candidate.alive,
        isHuman: candidate.id === player.id,
        traits: traitViews(candidate, content),
        inventory: (privateScouting ? [] : candidate.inventory).map((itemId) =>
          createItemView(itemId, content),
        ),
        boardUnits: scoutingUnits,
        crewPreview,
        recentBattles: recentBattleViews(candidate, names),
        selectedDefinitionByUnit: privateScouting
          ? new Map(scoutingUnits.map((unit) => [unit.id, definitionView(unit.contentId ?? "", content, unit.formId)]))
          : scoutingBoard.views,
      };
    })
    .sort(
      (left, right) =>
        Number(right.alive) - Number(left.alive) ||
        right.hp - left.hp ||
        right.level - left.level,
    );
  const opponent: StandingView | null =
    stage.kind === "pve"
      ? {
          id: stage.id,
          name: stage.name,
          hp: 100,
          gold: 0,
          level: state.round,
          streak: 0,
          alive: true,
          isHuman: false,
          traits: [],
          inventory: [],
          boardUnits: [],
          crewPreview: [],
          recentBattles: [],
          selectedDefinitionByUnit: new Map(),
        }
      : standings.find((standing) => standing.id === opponentId) ?? null;
  const shop = Array.from({ length: content.config.shopSize }, (_, index) => {
    const definitionId = player.shop[index];
    return definitionId
      ? enrichUnitView(definitionView(definitionId, content), player, content)
      : null;
  });
  for (const [unitId, view] of board.views) {
    board.views.set(unitId, enrichUnitView(view, player, content));
  }
  const itemsById = new Map(
    content.items.map((item) => [
      item.id,
      createItemView(item.id, content),
    ]),
  );
  const choices = enrichChoiceDecisions(
    itemChoices(state, player, content),
    player,
    content,
  );
  const voyageRecruits = (state.pendingVoyageRecruitOffers[player.id] ?? []).map((id) =>
    enrichUnitView(definitionView(id, content), player, content)
  );
  const encounter = getHarborEncounter(state.round, content);
  const harbor = encounter ? { name: encounter.name, portrait: definitionView(encounter.portraitUnitId, content).portrait,
    offers: (state.pendingHarborOffers[player.id] ?? []).map(offer => {
      const food = offer.kind === "food" ? getFoodDefinition(offer.foodId, content) : null;
      const item = offer.kind !== "food" ? createItemView(offer.itemId, content) : null;
      const disabledReason = player.gold < offer.goldCost ? "Not enough gold" : offer.kind === "food" && !canReceiveFood(player) ? "Galley stock is full (3 portions)" : null;
      return { id: offer.id, name: food?.name ?? item?.name ?? "Unknown supply", description: food?.description ?? item?.description ?? "",
        imagePath: food?.assetPath ?? item?.imagePath ?? "", icon: item?.icon ?? "♨", isFood: offer.kind === "food",
        goldCost: offer.goldCost, disabled: !!disabledReason, disabledReason };
    }) } : null;
  const pendingMeal = player.pendingMeal ?? state.battleMeals?.[player.id];
  const galley: GalleyView = { capacity: FOOD_STOCK_CAP, stock: [...new Set(player.foodInventory ?? [])].flatMap(id => {
    const food = getFoodDefinition(id, content);
    return food ? [{ id, name: food.name, description: food.description, imagePath: food.assetPath, count: player.foodInventory?.filter(entry => entry === id).length ?? 0 }] : [];
  }), meal: pendingMeal ? { name: getFoodDefinition(pendingMeal.foodId, content)?.name ?? pendingMeal.foodId,
    target: player.units[pendingMeal.unitId] ? getUnitDefinition(player.units[pendingMeal.unitId].definitionId, content)?.name ?? "Crew" : "departed crew (portion forfeited)" } : null };
  const carouselSlice =
    state.phase === "carousel" ? selectCarouselView(state, content, player.id) : null;
  const events = combatEvents(state, player.id, content);
  const interest = Math.min(
    content.config.maxInterest,
    Math.floor(player.gold / 10),
  );
  const streakLength = Math.max(player.winStreak, player.lossStreak);
  const streak = Math.min(
    content.config.maxStreakBonus,
    Math.max(0, streakLength - 1),
  );
  const humanStandingIndex = standings.findIndex(
    (standing) => standing.isHuman,
  );
  const winner = standings.find((standing) => standing.id === state.winnerId);
  const phaseLabel =
    state.phase === "starter-choice" ? "FIRST CREW" : state.phase === "harbor-choice" ? "HARBOR" : state.phase === "preparation"
      ? "PREPARE"
      : state.phase === "battle"
        ? "BATTLE"
        : state.phase === "item-choice"
          ? "TREASURE"
          : state.phase === "carousel"
            ? "CAROUSEL"
            : state.phase === "voyage-choice"
              ? "RECRUITMENT"
            : "VOYAGE ENDED";
  const resultLineup = player.finalLineup
    ? {
        deployed: resultCrewUnits(player.finalLineup.deployed, player, board, content, "deployed"),
        reserve: resultCrewUnits(player.finalLineup.reserve, player, board, content, "reserve"),
      }
    : null;
  const environmentResult = state.phase === "battle" ? resultForPlayer(state, player.id) : null;
  return {
    playerId: player.id,
    environment: presentBattleEnvironment(state.phase === "battle" ? environmentResult?.environment : state.battleEnvironment,
      environmentResult?.playerBId === player.id, content.config.boardWidth, content.config.boardHeight),
    phase: state.phase,
    phaseLabel,
    alive: player.alive,
    round: state.round,
    stageLabel: `${Math.floor((state.round - 1) / 5) + 1}-${((state.round - 1) % 5) + 1}`,
    stagePath: Array.from({ length: 7 }, (_, index) => Math.max(1, state.round - 3) + index).map(round => {
      const definition = getStageDefinition(round, content);
      return { round, kind: definition.kind, name: definition.name };
    }),
    gold: player.gold,
    hp: Math.max(0, player.hp),
    level: player.level,
    xp: Math.max(0, player.xp),
    xpToNext: Math.max(
      1,
      content.config.xpToNextByLevel[String(player.level)] ?? 1,
    ),
    deployed: Object.keys(player.board).length,
    capacity: player.level,
    shopLocked: player.shopLocked,
    shop,
    inventory: player.inventory.map(
      (itemId) => itemsById.get(itemId) ?? createItemView(itemId, content),
    ),
    boardUnits: board.units,
    galley,
    resultCrew: finalCrewUnits(player, board, content),
    resultLineup,
    resultTraits: player.finalLineup
      ? createTraitViews(getActiveTraitsForUnits(player.finalLineup.deployed, content), content)
      : [],
    traits: traitViews(player, content),
    standings,
    opponent,
    choices,
    voyageRecruits,
    recruitmentRoute: content.recruitmentRoutes.find(route => route.id === state.pendingRecruitmentRoutes[player.id])?.name ?? null,
    harbor,
    carouselSession: carouselSlice?.carouselSession ?? null,
    selectedDefinitionByUnit: board.views,
    itemsById,
    economy: {
      base: content.config.baseIncome,
      interest,
      streak,
      total: content.config.baseIncome + interest + streak,
    },
    events: events.events,
    eventSequence: events.sequence,
    battleDurationSeconds: events.durationSeconds,
    placement: Math.max(
      1,
      player.placement ?? humanStandingIndex + 1,
    ),
    winnerName:
      winner?.name ??
      (state.winnerId === player.id ? "Your Crew" : "A rival captain"),
    battleOutcome: buildBattleOutcome({
      state,
      playerId: player.id,
      content,
    }),
  };
}
