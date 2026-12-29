# Clear Air — implementation notes

These notes record places where the bible and the engine disagreed, or where the bible left a hole. The story intent is kept. This file is for the author, not for players.

## Engine changes

Only these engine edits were required. Cadmon, Cherwood and Third Bell data were not changed.

- `SceneObject` and scene compile now carry `requiresCounters`, `minRound` and `maxRound`, so NPC pins can follow the bible schedule.
- Inspect compile and `TurnEngine` apply `clearStateId` and `setNpcAttitude`. The apothecary heal and Mary’s rescue need those effects on an inspect.
- `ItemUseOn` may carry `grantItem`, `clearStateId`, `setNpcAttitude` and `moveNpcTo`. `resolveUseItem` applies them. Item rules in the bible grant items, change attitudes and move Toby.

## Bible holes and engine limits

- Exit gates that are not flags fail during round resolution, because the round resolver has no player context. Locked routes therefore open with flags (`unlock_*`, `assembly_front_open`, `barge_passage`, `side2_ferry_freed`, `side4_orphans_cured`, `ded_clinic_shortcut_open`, `sewer_lord_allied`).
- `requiresItemId` and `requiresCharacterId` on world events and on the top-level ending condition do not see the acting player. Personal outcomes use `perPlayer.when` with `heldItemId` and `presentedDeductionBySelf`.
- `useOn.targetId` is not enforced for every target kind. Uses that must happen in one room also set a flag that later content checks.
- The journal’s dangerous carry is tracked by the engine counter `item_held:item_crane_journal` (`trackHeldRounds` / `onHeldRounds` at 4 rounds), not by a separate bible counter `cnt_crane_journal_rounds`.
- There is no twentieth item that is a Weiss-office key. The office opens at round 6 via Holt’s visit (`ev_r06_boiler_awakens` / `weiss_office_open`), and Krome’s confession also sets `unlock_fac_weiss_office`.
- Launch dates in the clue documents disagree (14 / 15 / 16 August). Document texts are copied as written; the dates were not normalised.
- `npc_crane` attitude `revealed_underground` was never assigned a trigger in the NPC sheet. Events set it on exposure or at round 16, and the clinic confrontation also moves her underground.
- `krome_flipped` is a flag. The fire and flee events hide on that flag. The flipped attitude is set from the same talk.
- If Crane is exposed before round 7, `ev_r07_crane_moves_clinic` would be skipped. `ev_r07_fallback_if_exposed` still opens the ward from round 7.
- `cnt_clara_rescued_workers` gains 5 when the refuge is found, and again on the union evacuation event, matching the two bible beats that both mention the rescued workers.
- Personal outcome bodies were not written in the bible, only titles. The bodies in `endings.ts` follow those titles.
- Nora’s prudent outcome cannot ask “item not held”. It matches after `nora_sender_found`, once the stricter triumph checks have been ordered first.
- Ending variants share one ending id so personal `endingId` checks still match. Higher priority variants are listed so the richer text wins.
- The bible lists 28 events. Extra timeline and world-event rows exist only to unlock rooms the engine would otherwise leave locked, to place Holt, and to fall back when a timed beat is skipped. They are named `ev_unlock_*`, `ev_r07_*`, `ev_r08_expo_*`, `ev_holt_casket`, `ev_weiss_office_holt_visit` and `ev_deadline_choir`.
- `cnt_boiler_step` does not cycle every two rounds. Ready world events chain inside one pass, so an automatic cycle would skip the patrol. Round 6 activates the boiler and sets the step to 0. A later ready event advances the step from 0 to 1 once. Lily’s valve choice can set the step back to 0.
- Several secondary NPC lines in the bible have no player prompt. The talk label is the player’s approach; the NPC reply is the bible line.
- The bible gives no spoken reply for publishing the uncensored story. That one reply was written in Mary’s voice so the third press choice can be played.
- A talk option can require only one character. Crane’s glove question is open to the party; the bible named Arthur or Nora.
- Inspect nodes can grant a clue to anyone who looks. Clues the bible sources from an NPC conversation are also granted by that conversation. A free inspect of the same clue is a second way to obtain it, so a deduction is not blocked if the conversation is missed.
- Anonymous crowd figures have no portrait of their own. They stay inspect hotspots. A borrowed NPC portrait is not used.
- Final art lives under `public/clear-air/`. `ART_MANIFEST.md` lists the files. Scene figures use the framing-map file for each crop: `_full.png` when the crop is full and that file exists, and `npc_holt_half.png` for Holt’s closer scenes.
- `LocationScene` crops a framed figure by `framing.crop`. Close-up keeps the head and shoulders and draws them larger, bust cuts at mid-chest, half cuts at the waist, and full shows the whole figure. The cut sits on the bottom edge of the placement so the figure reads as standing behind furniture. Pins with no framing keep the previous contain/cover rendering.
