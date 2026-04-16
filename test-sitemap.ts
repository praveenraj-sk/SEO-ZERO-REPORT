import axios from 'axios';

async function run() {
  // Fetch post-sitemap.xml directly
  const resp = await axios.get('https://campusk.in/post-sitemap.xml', { timeout: 10000 });
  const xml: string = resp.data;
  const regex = /<loc>(.*?)<\/loc>/g;
  const urls: string[] = [];
  let match;
  while ((match = regex.exec(xml)) !== null) urls.push(match[1]);

  console.log(`Blog posts in post-sitemap.xml: ${urls.length}`);
  urls.forEach((u, i) => console.log(`  ${i + 1}. ${u}`));
}

run().catch(console.error);
