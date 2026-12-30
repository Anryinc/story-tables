import type { Clue } from "./graph/types";
import type { SceneFraming } from "./scenario/effects";

export type ActionIntent =
  | { type: "wait" }
  | { type: "move"; toLocationId: string }
  | { type: "inspect"; targetId: string }
  | { type: "talk"; npcId: string; optionId: string }
  | { type: "share"; clueId: string }
  | { type: "ability"; abilityId: string; targetId?: string; targetLabel?: string }
  | { type: "give"; itemId: string; toClientId: string }
  | { type: "use_item"; itemId: string; useOnId: string; targetId?: string }
  | { type: "encounter"; presenceId: string; choiceId: string }
  | { type: "finale_vote"; vote: "aye" | "nay" | "betray" }
  | { type: "bandage" }
  | { type: "board_open" }
  | { type: "board_join" }
  | { type: "board_place"; clueId: string }
  | { type: "board_conclude"; deductionId: string };

export type ActionOption = {
  id: string;
  intent: ActionIntent;
  label: string;
  detail?: string;
  needsTarget?: "person" | "spark" | "any" | "location";
  /** Сколько ходов ещё нельзя применить. 0 или пусто — готова. */
  cooldownLeft?: number;
};

export type Seat = {
  clientId: string;
  displayName: string;
  characterId: string | null;
};

export type SharePayload = {
  id: string;
  fromName: string;
  locationId: string;
  locationName: string;
  title: string;
  body: string;
  round: number;
};

export type PopupNotice = {
  id: string;
  title: string;
  body: string;
  round: number;
  imageUrl?: string;
  /** talk — ответ неписи, рисуется как реплика, не как карточка. */
  kind?: "talk" | "ending" | "encounter";
};

export type Memory = {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  source?: string;
  round: number;
};

export type InventoryItem = {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  /** Пока предмет у игрока, эта способность его. */
  abilityId?: string;
  inspectText?: string;
  consumable?: boolean;
  /** Rounds the current carrier has held this instance. Resets on give. */
  carriedRounds?: number;
  trackHeldRounds?: boolean;
  onHeldRounds?: {
    at: number;
    once?: boolean;
    setFlags?: string[];
    clearFlags?: string[];
    addCounters?: { id: string; by: number }[];
    setCounters?: { id: string; value: number }[];
    grantState?: ActorState;
    grantClue?: Clue;
    takeItemId?: string;
    title?: string;
    body?: string;
  };
  /** Fired onHeldRounds ids already applied for this carrier streak. */
  heldRoundsFired?: string[];
  useOn?: {
    id: string;
    label: string;
    targetId?: string;
    targetKind: "inspect" | "npc" | "location";
    outcomeTitle: string;
    outcomeBody: string;
    setFlags?: string[];
    clearFlags?: string[];
    addCounters?: { id: string; by: number }[];
    setCounters?: { id: string; value: number }[];
    grantClue?: Clue;
    grantItem?: InventoryItem;
    grantState?: ActorState;
    clearStateId?: string;
    setNpcAttitude?: { npcId: string; attitude: string };
    moveNpcTo?: { npcId: string; locationId: string | null };
    unlockLocationId?: string;
    consume?: boolean;
    requiresFlag?: string;
    requiresAnyFlags?: string[];
    requiresAllFlags?: string[];
    hideIfFlag?: string;
    hideIfFlags?: string[];
  }[];
};

export type StatusKind =
  | "mark"
  | "blessing"
  | "curse"
  | "restraint"
  | "wounded"
  | "unconscious"
  | "dead"
  | "insane";
export type StatusBlock = "move" | "talk" | "inspect" | "ability";

export type ActorState = {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  /** По умолчанию пометка. Оковы мешают действовать, проклятие и благословение — влияния. */
  kind?: StatusKind;
  /** Пока статус на персонаже, эти действия закрыты. */
  blocks?: StatusBlock[];
  /** Спадает в начале этого хода. Пусто — пока не снимут. */
  untilRound?: number;
};

export type JournalEntry = {
  id: string;
  round: number;
  title: string;
  body: string;
};

export type CharacterAbilityLine = {
  name: string;
  description: string;
  kind?: "active" | "passive" | "reaction";
};

export type CharacterOption = {
  id: string;
  /** Название роли, которую берут в лобби. */
  name: string;
  /** Личное имя. Пустое на карточке рисуется прочерком. */
  givenName?: string;
  blurb: string;
  /** Краткая вводная для игрока (если задана — вместо blurb в деле). */
  briefing?: string;
  /** Личная цель персонажа на партию. */
  personalGoal?: { title: string; body: string; progressHint?: string };
  /** Путь и последовательность, если заданы. */
  pathway?: string;
  abilities: CharacterAbilityLine[];
  portraitUrl?: string;
  gender?: "male" | "female";
};

export type SceneHotspot = {
  id: string;
  label: string;
  image?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "inspect" | "npc";
  inspectId?: string;
  npcId?: string;
  intro?: string;
  talkOptions?: { id: string; label: string; veracity?: "truth" | "lie" }[];
  pathway?: string;
  framing?: SceneFraming;
  /** Entity encounter presence (inspect/talk routes to encounter when wired). */
  presenceId?: string;
  /** World-scoped inspect: another player may claim it first. */
  contested?: boolean;
};

export type PartySeatView = {
  clientId: string;
  name: string;
  locationName: string | null;
  ready: boolean;
  playing: boolean;
  eliminated?: boolean;
  condition?: string | null;
  disconnected?: boolean;
};

export type EndingView = {
  id: string;
  title: string;
  body: string;
  personal?: { title: string; body: string } | null;
  stopGame?: boolean;
  /** Revealed when a sabotage/betrayal changed the group outcome. */
  betrayal?: { name: string; role: string; summary: string } | null;
};

export type EncounterView = {
  presenceId: string;
  title: string;
  body: string;
  choices: {
    id: string;
    label: string;
    /** Why this button appears for you (gated choices). */
    availabilityHint?: string;
    /** Present when the choice exists but you lack the gate — shown disabled. */
    locked?: boolean;
    lockHint?: string;
  }[];
};

/** Group confirmation for a chamber/finale decision that would end the game. */
export type FinaleProposalView = {
  presenceId: string;
  choiceId: string;
  label: string;
  consequence: string;
  proposedByName: string;
  locationName: string;
  /** Plain-language voting rule shown in the UI. */
  ruleText: string;
  /** Ayes needed among those present (unanimous). */
  ayesNeeded: number;
  ayesCount: number;
  naysCount: number;
  betrayCount: number;
  /** Rounds left before timeout resolves the proposal. */
  roundsLeft: number;
  /** What happens on timeout / tie. */
  timeoutRule: string;
  presentNames: string[];
  votes: { name: string; vote: "aye" | "nay" | "betray" | null; here: boolean }[];
  myVote: "aye" | "nay" | "betray" | null;
  canVote: boolean;
};

export type MapLocationView = {
  id: string;
  name: string;
  district?: string;
  mapX?: number;
  mapY?: number;
  visited: boolean;
  current: boolean;
  locked: boolean;
  /** How to reach an unlocked place that is not an adjacent exit. */
  routeHint?: string | null;
};

export type BoardClueView = {
  clueId: string;
  title: string;
  body: string;
  source: string;
  tags?: string[];
  placedByName: string;
  placedByClientId: string;
  round: number;
};

export type BoardDeductionView = {
  id: string;
  title: string;
  /** Whether the board currently has the required clues (no truth leak). */
  available: boolean;
  /**
   * Counter-evidence is on the board. If available is still true, presenting
   * takes the refutation path (never labelled true/false in UI).
   */
  refuted?: boolean;
  /** Already presented in this session or globally. */
  presented: boolean;
  presentedByName?: string;
  presentedByCharacterId?: string | null;
  /** Soft progress toward unlocking (no truth leak). */
  progress?: { have: number; need: number };
  progressHint?: string;
  /** Hidden until the player holds at least one related clue. */
  revealed?: boolean;
  /** After presenting: what changed (place/dialogue/event). */
  consequence?: string;
  /** Soft nudge toward personal goal — never says true/false. */
  personalProgress?: string;
};

export type BoardLogView = {
  id: string;
  round: number;
  text: string;
};

/** Per-player view of the joint deduction board at their location. */
export type DeductionBoardView = {
  locationId: string;
  locationName: string;
  active: boolean;
  participantNames: string[];
  /** Clues I hold that are not yet on this board. */
  myCluesToPlace: Clue[];
  boardClues: BoardClueView[];
  deductions: BoardDeductionView[];
  log: BoardLogView[];
  /** Host table display: same public board without myCluesToPlace. */
  isParticipant: boolean;
};

/** Host-only shared board strip (no private clue lists). */
export type HostBoardView = {
  locationId: string;
  locationName: string;
  participantNames: string[];
  boardClues: BoardClueView[];
  presented: { deductionId: string; title: string; byName: string; round: number }[];
  log: BoardLogView[];
};

export type TurnSnapshot = {
  code: string;
  projectId: string;
  projectTitle: string;
  /** Shared atmospheric prologue (host sees at start; also in memory). */
  prologue?: string | null;
  isHost: boolean;
  status: "lobby" | "playing" | "ended";
  phase: "lobby" | "planning" | "ended";
  round: number;
  seats: Seat[];
  characterOptions: CharacterOption[];
  myCharacterId: string | null;
  takenCharacterIds: string[];
  myLocationId: string | null;
  myLocationName: string | null;
  myLocationDescription: string | null;
  myLocationImage: string | null;
  myScene: SceneHotspot[];
  hereNpcs: { id: string; name: string; intro?: string; portraitUrl?: string }[];
  hereWith: string[];
  company: { clientId: string; name: string; portraitUrl?: string; appearance?: string; givenName?: string }[];
  availableActions: ActionOption[];
  myIntent: ActionIntent | null;
  intentsReady: number;
  intentsNeeded: number;
  /** Host/party: who still needs to submit a turn this round. */
  waitingPlayers?: { clientId: string; name: string; locationName: string | null }[];
  myClues: Clue[];
  myJournal: JournalEntry[];
  myMemories: Memory[];
  myItems: InventoryItem[];
  myStates: ActorState[];
  shareBoard: SharePayload[];
  myPopups: PopupNotice[];
  lastResult: string | null;
  lastPublicEvent: string | null;
  /** Открытые локации для шага сквозь пространство. */
  travelTo?: { id: string; name: string }[];
  /** Карта / сгруппированные локации. */
  locationMap?: MapLocationView[];
  /** Только у хоста: кто в какой комнате. Гостям не отправляется. */
  party?: PartySeatView[];
  /** Active ending for this client. */
  ending?: EndingView | null;
  /** Pending entity encounter requiring a choice. */
  pendingEncounter?: EncounterView | null;
  /** Group confirmation for a finale-defining choice. */
  finaleProposal?: FinaleProposalView | null;
  /** Player is dead/unconscious and skipped in resolveRound. */
  eliminated?: boolean;
  /** Host can skip this seat. */
  canSkip?: boolean;
  /** Joint deduction board at my location (phone). */
  deductionBoard?: DeductionBoardView | null;
  /** Host-only: all active boards without private slices. */
  hostBoards?: HostBoardView[];
  /** One sentence: how the case ends (spoiler-free framing). */
  caseHowEnds?: string;
};
