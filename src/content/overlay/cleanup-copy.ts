/**
 * Copie faite avant un ménage : quoi copier, et quand le ménage peut partir.
 * Ce qui va être effacé doit être dans la copie ; au moindre doute, rien ne part.
 */
import type { CleanupChannel, CleanupScope } from '../../engine/cleanup-types';
import type { RawChannel } from '../../engine/types';
import type { QueueItemView } from '../../messaging';

/**
 * Salons à copier. Sur tout un serveur, la liste affichée ne suffit pas : la
 * recherche trouve aussi des messages dans des fils et des salons vocaux que
 * l'export ne découvre pas toujours. On y ajoute donc chaque salon où le plan
 * a trouvé quelque chose.
 */
export function channelsToCopy(
  scope: CleanupScope, foundIn: readonly CleanupChannel[], displayed: readonly RawChannel[],
): RawChannel[] {
  const known = new Map(displayed.map((c) => [c.id, c]));
  const wanted = scope.channels === 'all' ? [...displayed, ...foundIn] : scope.channels;
  return [...new Map(wanted.map((c) => [c.id, known.get(c.id) ?? c])).values()];
}

export type CopyStep = 'wait' | 'go' | 'abort';

/** `sawPacking` : on a déjà vu l'archive se fabriquer ; si elle n'est pas là ensuite, elle a échoué. */
export function copyStep(copy: QueueItemView, sawPacking: boolean): CopyStep {
  if (copy.status === 'partial' || copy.status === 'failed') return 'abort';
  if (copy.status !== 'completed') return 'wait';
  // Une pièce jointe non copiée serait perdue pour toujours avec son message.
  if (copy.attachmentsFailed !== 0) return 'abort';
  if (copy.zipReady) return 'go';
  return sawPacking && !copy.zipPacking ? 'abort' : 'wait';
}
