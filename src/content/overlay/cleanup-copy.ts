/**
 * Copie faite avant un ménage : quoi copier, et quand le ménage peut partir.
 * Ce qui va être effacé doit être dans la copie ; au moindre doute, rien ne part.
 */
import type { CleanupChannel } from '../../engine/cleanup-types';
import type { RawChannel } from '../../engine/types';
import type { QueueItemView } from '../../messaging';

/**
 * Salons à copier : ceux où le plan a retenu des messages, et eux seuls. Copier
 * tout le serveur échouait dès qu'un salon sans rapport était illisible.
 */
export function channelsToCopy(foundIn: readonly CleanupChannel[], displayed: readonly RawChannel[]): RawChannel[] {
  const known = new Map(displayed.map((c) => [c.id, c]));
  return foundIn.map((c) => known.get(c.id) ?? c);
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

/**
 * Dernière marche : enregistrer la copie, PUIS lancer. Rien ne part si le
 * fichier n'est pas entier sur le disque, ni si l'utilisateur a abandonné ou
 * fermé l'écran pendant l'enregistrement. Rend un code d'erreur, ou null.
 */
export async function saveThenStart<E extends string>(
  save: () => Promise<boolean>, stillWanted: () => boolean, start: () => Promise<E | null>,
): Promise<E | 'copy' | null> {
  const saved = await save().catch(() => false);
  if (!stillWanted()) return null;
  return saved ? start() : 'copy';
}
