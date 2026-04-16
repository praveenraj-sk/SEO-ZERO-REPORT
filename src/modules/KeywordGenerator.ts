import { createModuleLogger } from '../config/logger';
import { BusinessData } from '../types';

const log = createModuleLogger('KeywordGenerator');

export class KeywordGenerator {
  private service: string;
  private location: string;

  constructor(businessData: BusinessData) {
    this.service = businessData.service.trim();
    this.location = businessData.location.trim();
    if (!this.service || !this.location) {
      throw new Error("KeywordGenerator requires both 'service' and 'location'.");
    }
  }

  generate(): string[] {
    const keywords: string[] = [];

    keywords.push(`${this.service} in ${this.location}`);
    keywords.push(`${this.service} near me`);

    const svcLower = this.service.toLowerCase();
    if (svcLower.includes('school') || svcLower.includes('preschool')) {
      keywords.push(`best play school in ${this.location}`);
      keywords.push(`montessori ${this.location}`);
    } else if (svcLower.includes('plumber') || svcLower.includes('electrician')) {
      keywords.push(`emergency ${this.service} ${this.location}`);
    }

    const unique = [...new Set(keywords.map((k) => k.toLowerCase()))];
    log.info(`Generated ${unique.length} keywords`);
    return unique;
  }
}
