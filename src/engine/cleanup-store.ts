/**
 * Persistance des ménages (IndexedDB).
 *
 * Base à part de `CheckpointStore`, et c'est voulu : y ajouter des tables
 * monterait la version de la base des exports, et revenir à une version
 * précédente de Vespry rendrait alors TOUS les exports illisibles.
 *
 * Chaque message traité est enregistré avec les compteurs dans la même
 * transaction : après un plantage, ce qui reste est exactement ce qui n'a pas
 * de résultat écrit.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { CLEANUP_DB_NAME, type CleanupJob, type CleanupTarget, type TargetState } from './cleanup-types';

const DB_VERSION = 1;

interface CleanupDB extends DBSchema {
  jobs: { key: string; value: CleanupJob };
  targets: {
    key: [string, number];
    value: CleanupTarget;
    indexes: { 'by-state': [string, TargetState, number] };
  };
}

const allOf = (jobId: string): IDBKeyRange => IDBKeyRange.bound([jobId], [jobId, []]);
const pendingOf = (jobId: string): IDBKeyRange => IDBKeyRange.bound([jobId, 'pending'], [jobId, 'pending', []]);

export class CleanupStore {
  private db: IDBPDatabase<CleanupDB> | null = null;

  constructor(private readonly dbName = CLEANUP_DB_NAME) {}

  /**
   * Appelé quand la réinitialisation de Vespry efface la base. La connexion se
   * ferme aussitôt pour la laisser faire ; le ménage en cours doit s'arrêter,
   * sinon il continuerait à supprimer sans plus rien noter.
   */
  onWiped: (() => void) | null = null;

  async init(): Promise<void> {
    if (this.db) return;
    this.db = await openDB<CleanupDB>(this.dbName, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('jobs', { keyPath: 'id' });
        const targets = db.createObjectStore('targets', { keyPath: ['jobId', 'seq'] });
        targets.createIndex('by-state', ['jobId', 'state', 'seq']);
      },
      blocking: () => {
        this.db?.close();
        this.db = null;
        this.onWiped?.();
      },
      terminated: () => { this.db = null; },
    });
  }

  private get conn(): IDBPDatabase<CleanupDB> {
    if (!this.db) throw new Error('CleanupStore non initialisé');
    return this.db;
  }

  async createJob(job: CleanupJob): Promise<void> {
    await this.conn.add('jobs', job);
  }

  async listJobs(): Promise<CleanupJob[]> {
    return (await this.conn.getAll('jobs')).sort((a, b) => a.createdAt - b.createdAt);
  }

  /**
   * Enregistre l'état du ménage, avec les messages qui ont changé. Un ménage
   * effacé entre-temps ne réapparaît pas : rien n'est écrit, `false`.
   */
  async commit(job: CleanupJob, targets: CleanupTarget[] = []): Promise<boolean> {
    job.updatedAt = Date.now();
    const tx = this.conn.transaction(['jobs', 'targets'], 'readwrite');
    const jobs = tx.objectStore('jobs');
    const alive = (await jobs.getKey(job.id)) !== undefined;
    await Promise.all([
      ...(alive ? [jobs.put(job), ...targets.map((t) => tx.objectStore('targets').put(t))] : []),
      tx.done,
    ]);
    return alive;
  }

  async nextPending(jobId: string): Promise<CleanupTarget | undefined> {
    return this.conn.getFromIndex('targets', 'by-state', pendingOf(jobId));
  }

  countPending(jobId: string): Promise<number> {
    return this.conn.countFromIndex('targets', 'by-state', pendingOf(jobId));
  }

  /** Ce qui reste à traiter dans un salon. */
  async pendingIn(jobId: string, channelId: string): Promise<CleanupTarget[]> {
    return (await this.conn.getAllFromIndex('targets', 'by-state', pendingOf(jobId)))
      .filter((t) => t.channelId === channelId);
  }

  async targets(jobId: string): Promise<CleanupTarget[]> {
    return this.conn.getAll('targets', allOf(jobId));
  }

  async deleteJob(jobId: string): Promise<void> {
    const tx = this.conn.transaction(['jobs', 'targets'], 'readwrite');
    await Promise.all([tx.objectStore('jobs').delete(jobId), tx.objectStore('targets').delete(allOf(jobId)), tx.done]);
  }
}
