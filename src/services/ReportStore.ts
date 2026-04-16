/**
 * In-memory store for rendered report HTML, keyed by UUID.
 */
class ReportStore {
  private store: Map<string, string> = new Map();

  set(reportId: string, html: string): void {
    this.store.set(reportId, html);
  }

  get(reportId: string): string | undefined {
    return this.store.get(reportId);
  }

  has(reportId: string): boolean {
    return this.store.has(reportId);
  }

  delete(reportId: string): void {
    this.store.delete(reportId);
  }
}

export const reportStore = new ReportStore();
