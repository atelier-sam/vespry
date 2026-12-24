# Ménage : note pour l'écran

Agir en masse sur SES PROPRES messages : supprimer (`delete`), remplacer le texte (`edit`), retirer ses réactions
(`unreact`). Types : `src/engine/cleanup-types.ts`. Le code fait foi.

## Appels (`RemoteController`)

| Appel | Effet |
|---|---|
| `planCleanup(request)` → `{ id }` ou `{ error }` | Cherche. Ne touche à aucun message. |
| `startCleanup(id)` | **Irréversible.** Agit sur la liste du plan. À n'appeler qu'après confirmation (mot à taper). |
| `pauseCleanup(id)` / `resumeCleanup(id)` | Pause ; reprise où il en était. Reprendre lève aussi l'arrêt `halt`. |
| `deleteCleanup(id)` | Arrête et oublie. Ce qui a été supprimé le reste. |

Les quatre derniers rendent `null` si c'est accepté, sinon un code. L'avancement se lit dans `controller.cleanups`
(`CleanupView[]`, du plus ancien au plus récent), diffusé avec le reste de l'état.

```ts
await controller.planCleanup({
  action: 'delete',
  scope: { kind: 'guild', guildId, guildName, channels: 'all' }, // ou une liste { id, name, type }
  // conversations privées : { kind: 'dm', channels: [{ id, name, type }] }
  filters: { afterMs, beforeMs, keyword, hasAttachment, hasLink, keepPinned }, // tous facultatifs, combinés en ET
  // replacement: '…'  obligatoire avec `edit` (1 à 2 000 caractères), interdit sinon
  // messageIds: ['…']  messages cochés à la main : `delete` seulement, un seul salon, liste non vide
});
```

- `channels: 'all'` comprend les fils. Avec une liste, seuls les salons ET les fils cités sont traités.
- `afterMs` et `beforeMs` sont inclus : pour « jusqu'au 5 », passer la dernière milliseconde du 5.
- `keepPinned` vaut vrai si absent.
- `messageIds` : le plan lit l'historique du salon au lieu de chercher. Un message coché introuvable est compté dans
  `skipped.unreadable`. La vue ne rend que leur nombre (`picked`).

## États

`planning` → `planned` → (`startCleanup`) `running` → `completed`, ou `partial` s'il y a eu des refus ou des échecs.
`paused` à tout moment : `phase` dit si c'était la recherche (`plan`) ou l'action (`run`), `stop` dit pourquoi.

- `t(stopKey(view.stop))` donne le texte de la pause. `no-tab` et `no-client` reprennent seuls à l'ouverture d'un onglet.
  Après une fermeture du navigateur (`interrupted`), il faut toujours un clic.
- `waiting: 'export'` : un export tourne, le ménage passe après. L'inverse est vrai aussi, sauvegarde planifiée comprise.
- `estimatedMs` : durée de ce qui reste au rythme actuel, pauses comprises ; `null` pendant la recherche.
- `counts` : `found` retenus par le plan ; `done` faits ; `gone` déjà disparus ; `refused` refus de Discord ; `failed` ;
  `spared` épargnés au dernier contrôle (épinglés ou modifiés depuis) ; `skipped` écartés par le plan, par raison.
  Avancement : `processedOf(counts) / counts.found`.
- `foundIn` : salons et fils où le plan a trouvé des messages. La copie faite avant porte sur eux, et eux seuls.
- `refused` compte aussi les messages dont l'historique du salon revient vide : Discord répond ainsi quand on n'a plus le
  droit de le lire, le message existe peut-être encore.
- Une relecture de plus de 5 minutes au moment d'émettre (longue pause du rythme) est refaite avant d'agir.
- `sample` : 20 au plus, les dix plus récents puis les dix plus anciens de la liste.

Refus d'une commande : `t('cleanup.error.' + code)`, et `unreachable` si le moteur ne répond pas (pas de texte dédié).

## À dire à l'écran

- Les filtres DU PLAN (`filters`, `picked`), dans le panneau et dans la confirmation, et le nombre d'écartés.
- La confirmation ne vaut que pour le ménage affiché à son ouverture (`confirmableView`).
- Copie avant : lancer seulement après `downloadZip` vrai, c'est-à-dire le fichier entier sur le disque.
- `incomplete` : la liste peut manquer des messages (index de Discord en construction, salon illisible).
- Le mot-clé passe par la recherche de Discord, qui cherche des mots : « chat » peut ne pas trouver « chaton ».
- `unreact` lit tout l'historique des salons choisis (la recherche ne rend pas les réactions) : bien plus long.
- Une super-réaction n'est pas retirée, elle est comptée dans `skipped['super-reaction']`.
- `edit` garde les pièces jointes et laisse la mention « modifié ». Les messages sans texte sont sautés.
- Un ménage long fait attendre les sauvegardes automatiques.
- Les messages cochés dans l'aperçu d'export (`PurgeModal.tsx`) passent par ce moteur, avec `messageIds`.
