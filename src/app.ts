import express from 'express';
import cors from 'cors';
import path from 'path';
import { PUBLIC_DIR } from './config/settings';

import miscRoutes from './routes/miscRoutes';
import extractRoutes from './routes/extractRoutes';
import reportRoutes from './routes/reportRoutes';
import editorRoutes from './routes/editorRoutes';
import pdfRoutes from './routes/pdfRoutes';
import keywordRoutes from './routes/keywordRoutes';
import editorV2Routes from './routes/editorV2Routes';

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Static files
app.use('/css', express.static(path.join(PUBLIC_DIR, 'css')));
app.use('/js', express.static(path.join(PUBLIC_DIR, 'js')));
app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets')));

// Routes
app.use('/', miscRoutes);      // GET /, GET /api/domains, GET /api/keywords/:domain
app.use('/', extractRoutes);   // POST /extract, GET /extract/stream/:runId
app.use('/', reportRoutes);    // GET /report, POST /report/generate, GET /report/stream/:runId
app.use('/', editorRoutes);    // GET /editor/:reportId, GET /report-html/:reportId
app.use('/', pdfRoutes);       // POST /generate-pdf, GET /output/:filename
app.use('/', keywordRoutes);   // GET+POST /api/keywords/:reportId
app.use('/', editorV2Routes);  // GET /editor-v2/:reportId, GET+POST /api/editor-v2/*

export default app;
