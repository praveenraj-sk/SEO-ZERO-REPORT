import { BusinessData, ProcessedData, Insights } from '../types';

interface StoredReportData {
  businessData: BusinessData;
  processedData: ProcessedData;
  insights: Insights;
}

class DataStore {
  private store: Map<string, StoredReportData> = new Map();

  set(reportId: string, data: StoredReportData): void {
    this.store.set(reportId, data);
  }

  get(reportId: string): StoredReportData | undefined {
    return this.store.get(reportId);
  }

  has(reportId: string): boolean {
    return this.store.has(reportId);
  }

  delete(reportId: string): void {
    this.store.delete(reportId);
  }
}

export const dataStore = new DataStore();
