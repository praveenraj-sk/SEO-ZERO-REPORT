import { Pool } from 'pg';
import { createModuleLogger } from '../config/logger';

const log = createModuleLogger('ReportProjectDAO');

export interface ReportProject {
  report_id: string;
  domain: string;
  business_name: string;
  title: string;
  gjs_components: any;
  gjs_styles: any;
  seo_data: any;
  created_at: Date;
  updated_at: Date;
}

export interface ReportProjectSummary {
  report_id: string;
  domain: string;
  business_name: string;
  title: string;
  created_at: Date;
  updated_at: Date;
}

export async function createProject(
  pool: Pool,
  reportId: string,
  domain: string,
  businessName: string,
  seoData: any,
  gjsComponents: any = [],
  gjsStyles: any = []
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO report_projects (report_id, domain, business_name, seo_data, gjs_components, gjs_styles)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (report_id) DO UPDATE SET
         gjs_components = $5, gjs_styles = $6, seo_data = $4, updated_at = NOW()`,
      [reportId, domain, businessName, JSON.stringify(seoData), JSON.stringify(gjsComponents), JSON.stringify(gjsStyles)]
    );
    log.info(`Project saved: ${reportId} (${domain})`);
  } catch (err: any) {
    log.warn(`Failed to save project: ${err.message}`);
    throw err;
  }
}

export async function getProject(pool: Pool, reportId: string): Promise<ReportProject | null> {
  try {
    const res = await pool.query(
      `SELECT report_id, domain, business_name, title, gjs_components, gjs_styles, seo_data, created_at, updated_at
       FROM report_projects WHERE report_id = $1`,
      [reportId]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      report_id: row.report_id,
      domain: row.domain,
      business_name: row.business_name,
      title: row.title,
      gjs_components: row.gjs_components,
      gjs_styles: row.gjs_styles,
      seo_data: row.seo_data,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  } catch (err: any) {
    log.warn(`Failed to get project: ${err.message}`);
    return null;
  }
}

export async function updateProject(
  pool: Pool,
  reportId: string,
  gjsComponents: any,
  gjsStyles: any
): Promise<void> {
  try {
    await pool.query(
      `UPDATE report_projects SET gjs_components = $2, gjs_styles = $3, updated_at = NOW() WHERE report_id = $1`,
      [reportId, JSON.stringify(gjsComponents), JSON.stringify(gjsStyles)]
    );
    log.info(`Project updated: ${reportId}`);
  } catch (err: any) {
    log.warn(`Failed to update project: ${err.message}`);
    throw err;
  }
}

export async function listProjects(pool: Pool): Promise<ReportProjectSummary[]> {
  try {
    const res = await pool.query(
      `SELECT report_id, domain, business_name, title, created_at, updated_at
       FROM report_projects ORDER BY updated_at DESC`
    );
    return res.rows;
  } catch (err: any) {
    log.warn(`Failed to list projects: ${err.message}`);
    return [];
  }
}

export async function deleteProject(pool: Pool, reportId: string): Promise<void> {
  try {
    await pool.query(`DELETE FROM report_projects WHERE report_id = $1`, [reportId]);
    log.info(`Project deleted: ${reportId}`);
  } catch (err: any) {
    log.warn(`Failed to delete project: ${err.message}`);
  }
}
