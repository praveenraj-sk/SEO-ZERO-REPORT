import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { PipelineOrchestrator } from './src/pipeline/PipelineOrchestrator';
import { reportStore } from './src/services/ReportStore';
import { BusinessData } from './src/types';

const businessData: BusinessData = {
  business_name: 'Aachi Global School',
  service: 'school',
  location: 'chennai',
  website: 'aachiglobalschool.com',
  competitors: ['dibber.in'],
};

async function main() {
  const runId = 'test-run-001';

  console.log('\n========================================');
  console.log('  FULL PIPELINE TEST');
  console.log(`  Client: ${businessData.business_name} (${businessData.website})`);
  console.log(`  Competitors: ${businessData.competitors.join(', ')}`);
  console.log(`  Location: ${businessData.location}`);
  console.log('========================================\n');

  const pipeline = new PipelineOrchestrator(runId, businessData);

  try {
    const startTime = Date.now();
    const reportId = await pipeline.run();
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    console.log(`\n  Pipeline completed in ${elapsed}s`);
    console.log(`  Report ID: ${reportId}`);

    // Save the report to file
    const reportHtml = reportStore.get(reportId);
    if (reportHtml) {
      const outputPath = path.join(__dirname, 'output', 'full-pipeline-report.html');
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, reportHtml, 'utf-8');
      console.log(`  Report saved: ${outputPath}`);
      console.log(`  Report size: ${(reportHtml.length / 1024).toFixed(1)} KB`);
    } else {
      console.log('  WARNING: Report HTML not found in store');
    }
  } catch (err: any) {
    console.error(`\n  Pipeline FAILED: ${err.message}`);
    console.error(err.stack);
  }

  console.log('\n========================================\n');
  process.exit(0);
}

main();
