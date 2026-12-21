/**
 * Groupe de réglages replié, qui dit son état sans qu'on l'ouvre (« Filtres : 2 actifs »).
 *
 * Remplace le choix Simple / Avancé : le mode Simple cachait des réglages que
 * personne ne retrouvait (retour du 21/05/2026), le mode Avancé les montrait
 * tous d'un coup et rendait la colonne illisible (retour du 21/12/2026).
 */
import type { ComponentChildren, JSX } from 'preact';
import { IconChevronRight } from '../../ui/icons';

export function SettingsGroup({ name, title, state, active = false, children }: {
  /** Repère stable pour les tests et les captures (`data-group`). */
  name: string;
  title: string;
  state: string;
  /** Un réglage du groupe a quitté sa valeur de départ : l'état ressort. */
  active?: boolean;
  children: ComponentChildren;
}): JSX.Element {
  return (
    <details class="v-group" data-group={name}>
      <summary>
        <IconChevronRight />
        <span>{title}</span>
        <em class={active ? 'on' : ''}>{state}</em>
      </summary>
      <div class="v-group-body">{children}</div>
    </details>
  );
}
