/**
 * Clean a domain string: remove protocol, www, trailing slash.
 */
export function cleanDomain(input: string): string {
  return input
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '')
    .trim();
}

/**
 * Generate URL variations to try when loading a domain.
 */
export function getUrlVariations(domain: string): string[] {
  return [
    `https://${domain}`,
    `https://www.${domain}`,
    `http://${domain}`,
    `http://www.${domain}`,
  ];
}
