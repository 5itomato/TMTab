/** Stale async image decodes cannot overwrite a newer user selection in this page. */
export class LatestOperations {
  private revisions = new Map<string, number>()
  begin(key: string): () => boolean {
    const revision = (this.revisions.get(key) ?? 0) + 1
    this.revisions.set(key, revision)
    return () => this.revisions.get(key) === revision
  }
  cancel(key: string): void {
    this.begin(key)
  }
}

export const pendingOperations = new LatestOperations()
