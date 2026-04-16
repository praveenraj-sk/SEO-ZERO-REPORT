// ============================================================
// SEO Blocks — Data-bound GrapesJS blocks for editor-v2
// ============================================================

// ===== DATA RESOLVER =====

function resolveClient(seoData) {
  if (!seoData || !seoData.processedData) return null;
  const website = seoData.businessData?.website || '';
  return seoData.processedData.competitors?.find(c => c.domain === website) || null;
}

function resolveCompetitors(seoData) {
  if (!seoData || !seoData.processedData) return [];
  const website = seoData.businessData?.website || '';
  return seoData.processedData.competitors?.filter(c => c.domain !== website) || [];
}

function fmtNum(val) {
  const n = Number(val) || 0;
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
  return String(n);
}

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function scoreColor(score) {
  if (score >= 90) return 'green';
  if (score >= 50) return 'orange';
  return 'red';
}

function stars(rating) {
  const full = Math.floor(rating || 0);
  const half = (rating || 0) - full >= 0.5 ? 1 : 0;
  return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(5 - full - half);
}

// ===== BLOCK REGISTRATIONS =====

function registerSeoBlocks(editor, seoData) {
  const bm = editor.BlockManager;
  const client = resolveClient(seoData);
  const competitors = resolveCompetitors(seoData);
  const bd = seoData?.businessData || {};
  const insights = seoData?.insights || {};
  const clientInsight = insights.competitor_insights?.[bd.website] || {};

  // ─── COVER PAGE ───
  bm.add('cover-page', {
    label: '📄 Cover Page',
    category: 'SEO Sections',
    content: `<div class="page" data-block="cover-page">
      ${bd.logo ? `<div style="margin-bottom:30px;"><img src="${bd.logo}" alt="Client Logo" style="height:80px; object-fit:contain;"></div>` : ''}
      <h1 class="cover-title">${escHtml(bd.business_name || 'Business Name')}</h1>
      <p class="cover-subtitle">SEO Site Audit Report</p>
      <div class="cover-info-box">
        ${client?.platform && client.platform !== 'Unknown' ? `<p><strong>Website Platform:</strong> ${escHtml(client.platform)}</p>` : ''}
        <p><strong>Domain:</strong><br>
          <a href="https://${escHtml(bd.website)}">${escHtml(bd.website)}</a>
        </p>
      </div>
      <div class="summary-section">
        <h2 class="summary-title">Site Audit Report Summary</h2>
        <div class="metric-row">
          <div class="metric-box">
            <div class="metric-value red">${client?.authority_score || 0}</div>
            <div class="metric-label">Authority Score</div>
            <div class="metric-sublabel">Out of 100</div>
          </div>
          <div class="metric-box">
            <div class="metric-value red">${client?.organic_traffic_display || '0'}</div>
            <div class="metric-label">Organic Traffic</div>
            <div class="metric-sublabel">Estimated Monthly</div>
          </div>
          <div class="metric-box">
            <div class="metric-value red">${client?.organic_keywords || 0}</div>
            <div class="metric-label">Organic Keywords</div>
            <div class="metric-sublabel">Ranked Keywords</div>
          </div>
        </div>
      </div>
      <hr>
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });

  // ─── WEB VITALS ───
  const wv = client?.web_vitals || {};
  const mob = wv.mobile || {};
  const desk = wv.desktop || {};
  bm.add('web-vitals', {
    label: '⚡ Web Vitals',
    category: 'SEO Sections',
    content: `<div class="page" data-block="web-vitals">
      <h2 class="section-title" style="font-size:22px;">Core Web Vitals — ${escHtml(client?.business_name || bd.business_name)}</h2>
      <div class="metric-row" style="margin-top:30px;">
        <div class="metric-box">
          <div class="metric-value ${scoreColor(mob.score?.value)}">${mob.score?.value || '—'}</div>
          <div class="metric-label">Mobile Score</div>
        </div>
        <div class="metric-box">
          <div class="metric-value ${scoreColor(desk.score?.value)}">${desk.score?.value || '—'}</div>
          <div class="metric-label">Desktop Score</div>
        </div>
      </div>
      <div style="display:flex; gap:30px; margin-top:30px;">
        <div style="flex:1;">
          <h4 style="font-size:14px; color:#555; margin-bottom:10px;">Mobile Metrics</h4>
          <table>
            <tr><td>FCP</td><td><strong style="color:${mob.fcp?.color || '#333'}">${mob.fcp?.value || '—'}s</strong></td></tr>
            <tr><td>LCP</td><td><strong style="color:${mob.lcp?.color || '#333'}">${mob.lcp?.value || '—'}s</strong></td></tr>
            <tr><td>CLS</td><td><strong>${mob.cls?.value || '—'}</strong></td></tr>
            <tr><td>TBT</td><td><strong>${mob.tbt?.value || '—'}ms</strong></td></tr>
            <tr><td>Speed Index</td><td><strong>${mob.speed_index?.value || '—'}s</strong></td></tr>
          </table>
        </div>
        <div style="flex:1;">
          <h4 style="font-size:14px; color:#555; margin-bottom:10px;">Desktop Metrics</h4>
          <table>
            <tr><td>FCP</td><td><strong style="color:${desk.fcp?.color || '#333'}">${desk.fcp?.value || '—'}s</strong></td></tr>
            <tr><td>LCP</td><td><strong style="color:${desk.lcp?.color || '#333'}">${desk.lcp?.value || '—'}s</strong></td></tr>
            <tr><td>CLS</td><td><strong>${desk.cls?.value || '—'}</strong></td></tr>
            <tr><td>TBT</td><td><strong>${desk.tbt?.value || '—'}ms</strong></td></tr>
            <tr><td>Speed Index</td><td><strong>${desk.speed_index?.value || '—'}s</strong></td></tr>
          </table>
        </div>
      </div>
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });

  // ─── TECHNICAL CHECKS ───
  const op = client?.onpage || {};
  bm.add('technical-checks', {
    label: '🔧 Technical Checks',
    category: 'SEO Sections',
    content: `<div data-block="technical-checks">
      <h3 style="font-size:16px; color:#2c3e50; margin-top:20px;">Technical SEO Checks</h3>
      <div class="card-row" style="margin-top:12px;">
        <div class="card">
          <div class="card-title">Custom 404 Page</div>
          <div class="card-body">${op.has_custom_404 ? '<span class="highlight-green">Found ✓</span>' : '<span class="highlight-red">Missing — Create a custom 404 page</span>'}</div>
        </div>
        <div class="card">
          <div class="card-title">Noindex Pages</div>
          <div class="card-body">${(op.noindex_pages?.length || 0) > 0 ? `<span class="highlight-orange">${op.noindex_pages.length} pages set to noindex</span>` : '<span class="highlight-green">No noindex issues ✓</span>'}</div>
        </div>
      </div>
      <div class="card-row">
        <div class="card">
          <div class="card-title">Sitemap</div>
          <div class="card-body">${op.has_sitemap ? '<span class="highlight-green">Found ✓</span>' : '<span class="highlight-red">Missing — Add XML sitemap</span>'}</div>
        </div>
        <div class="card">
          <div class="card-title">Robots.txt</div>
          <div class="card-body">${op.has_robots_txt ? '<span class="highlight-green">Found ✓</span>' : '<span class="highlight-red">Missing — Add robots.txt</span>'}</div>
        </div>
      </div>
    </div>`,
  });

  // ─── ON-PAGE SEO ───
  bm.add('onpage-seo', {
    label: '📝 On-Page SEO',
    category: 'SEO Sections',
    content: `<div class="page" data-block="onpage-seo">
      <h2 class="section-title">On-Page SEO Analysis</h2>
      <p class="section-subtitle">${escHtml(client?.business_name || '')} — ${escHtml(client?.domain || '')}</p>
      <div class="card-row" style="margin-top:15px;">
        <div class="card">
          <div class="card-title">Pages Crawled</div>
          <div class="card-body"><strong>${op.pages_crawled || 0}</strong> pages (${op.total_pages || 0} total)</div>
        </div>
        <div class="card">
          <div class="card-title">Total Images</div>
          <div class="card-body"><strong>${op.total_images || 0}</strong> images across all pages</div>
        </div>
      </div>
      <div class="card-row">
        <div class="card">
          <div class="card-title">Missing Alt Tags</div>
          <div class="card-body"><span class="${(op.missing_alt || 0) > 0 ? 'highlight-red' : 'highlight-green'}">${op.missing_alt || 0}</span> images without alt text</div>
        </div>
        <div class="card">
          <div class="card-title">Large Images</div>
          <div class="card-body"><span class="${(op.large_images || 0) > 0 ? 'highlight-orange' : 'highlight-green'}">${op.large_images || 0}</span> oversized images</div>
        </div>
      </div>
      <div class="card-row">
        <div class="card">
          <div class="card-title">Max Image Size</div>
          <div class="card-body"><span class="highlight-red">${op.max_image_size_kb || 0} KB</span></div>
        </div>
        <div class="card">
          <div class="card-title">Image Format</div>
          <div class="card-body">${clientInsight.format_recommendation || (op.image_formats?.join(', ') || 'N/A')}</div>
        </div>
      </div>
      ${op.has_schema ? `<div class="success-box"><strong>Schema markup found:</strong> ${(op.schema_types || []).join(', ')}</div>` : '<div class="warning-box"><strong>No schema markup detected.</strong> Add structured data.</div>'}
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });

  // ─── OFF-PAGE SEO ───
  const rankingKws = seoData?.client_ranking_keywords || client?.top_keywords?.slice(0, 10) || [];
  bm.add('offpage-seo', {
    label: '🔗 Off-Page SEO',
    category: 'SEO Sections',
    content: `<div class="page" data-block="offpage-seo">
      <h2 class="section-title">Off Page SEO</h2>
      <div class="metric-row" style="margin-top:20px;">
        <div class="metric-box">
          <div class="metric-value dark">${op.blog_count || 0}</div>
          <div class="metric-label">Blogs Posted</div>
          <div class="metric-sublabel">Content creation is vital for organic traffic.</div>
        </div>
        <div class="metric-box">
          <div class="metric-value dark">${fmtNum(client?.backlinks)}</div>
          <div class="metric-label">Backlinks Created</div>
          <div class="metric-sublabel">Backlinks improve domain authority.</div>
        </div>
      </div>
      ${clientInsight.offpage_insight ? `<p style="margin-top:20px; font-size:13px; color:#555;">${escHtml(clientInsight.offpage_insight)}</p>` : ''}
      ${rankingKws.length > 0 ? `
      <h2 class="section-title" style="margin-top:30px;">Top Ranking Keywords Analysis</h2>
      <table style="margin-top:16px;">
        <thead><tr><th>Keywords</th><th>Position</th><th>Volume</th></tr></thead>
        <tbody>
          ${rankingKws.map(kw => `<tr><td>${escHtml(kw.keyword)}</td><td>${kw.position}</td><td>${fmtNum(kw.volume)}</td></tr>`).join('')}
        </tbody>
      </table>` : ''}
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });

  // ─── COMPETITOR DETAIL (first competitor) ───
  const topComp = competitors[0];
  if (topComp) {
    const compInsight = insights.competitor_insights?.[topComp.domain] || {};
    bm.add('competitor-detail', {
      label: '🏢 Competitor Detail',
      category: 'SEO Sections',
      content: `<div class="page" data-block="competitor-detail">
        <h2 class="section-title">Competitor Analysis</h2>
        <h3 style="font-size:22px; color:#2c3e50; margin-top:30px;">Top Competitor: ${escHtml(topComp.business_name)}</h3>
        <p style="font-size:15px; color:#555; margin-top:12px;">SEO Status: <strong>${escHtml(topComp.seo_status)}</strong></p>
        ${compInsight.description ? `<p style="font-size:14px; color:#d63031; margin:16px 0;"><strong>Description:</strong> ${escHtml(compInsight.description)}</p>` : ''}
        <div class="metric-row" style="margin-top:20px;">
          <div class="metric-box">
            <div class="metric-value dark" style="font-size:40px;">${topComp.authority_score || 0}</div>
            <div class="metric-label">DA Score</div>
          </div>
          <div class="metric-box">
            <div class="metric-value dark" style="font-size:40px;">${topComp.organic_traffic_display || '0'}</div>
            <div class="metric-label">Organic Traffic</div>
          </div>
          <div class="metric-box">
            <div class="metric-value dark" style="font-size:40px;">${fmtNum(topComp.backlinks)}</div>
            <div class="metric-label">Backlinks</div>
          </div>
        </div>
        ${topComp.top_keywords?.length > 0 ? `
        <p style="font-size:14px; line-height:2; margin-top:20px;"><strong>Top Keywords:</strong></p>
        <ol style="font-size:13px; padding-left:20px;">
          ${topComp.top_keywords.slice(0, 5).map(kw => `<li>${escHtml(kw.keyword)} (#${kw.position}, vol: ${fmtNum(kw.volume)})</li>`).join('')}
        </ol>` : ''}
        <div class="page-footer">
          ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
          <div class="footer-logo-right"></div>
        </div>
      </div>`,
    });
  }

  // ─── COMPETITOR COMPARISON TABLE ───
  const allComps = seoData?.processedData?.competitors || [];
  bm.add('competitor-table', {
    label: '📊 Competitor Table',
    category: 'SEO Sections',
    content: `<div class="page" data-block="competitor-table">
      <h2 class="section-title">Detailed Competitor Comparison</h2>
      <table style="table-layout:fixed; width:100%; margin-top:20px;">
        <colgroup>
          <col style="width:14%"><col style="width:48%"><col style="width:13%"><col style="width:12%"><col style="width:13%">
        </colgroup>
        <thead><tr><th>Competitor</th><th>Description</th><th>Organic Traffic</th><th>Total Pages</th><th>SEO Score</th></tr></thead>
        <tbody>
          ${competitors.map(c => `<tr>
            <td><strong>${escHtml(c.business_name)}</strong></td>
            <td style="font-size:12px; line-height:2; color:#555;">
              - Add description line 1 here<br>
              - Add description line 2 here<br>
              - Add description line 3 here<br>
              - Add description line 4 here
            </td>
            <td>${c.organic_traffic_display || '0'}</td>
            <td>${c.indexed_pages || 0}</td>
            <td>${c.seo_score || 0}/10</td>
          </tr>`).join('')}
        </tbody>
      </table>
      ${client ? `
      <div style="text-align:center; margin-top:30px;">
        <p style="font-size:16px; font-weight:bold;">vs</p>
        <p style="font-size:18px; color:#2c3e50; font-weight:bold;">${escHtml(bd.business_name)}</p>
      </div>
      <table style="table-layout:fixed; width:100%; margin-top:10px;">
        <colgroup>
          <col style="width:14%"><col style="width:48%"><col style="width:13%"><col style="width:12%"><col style="width:13%">
        </colgroup>
        <thead><tr><th>Competitor</th><th>Description</th><th>Organic Traffic</th><th>Total Pages</th><th>SEO Score</th></tr></thead>
        <tbody>
          <tr>
            <td><strong>${escHtml(client.business_name)}</strong></td>
            <td style="font-size:12px; line-height:2; color:#555;">
              - Add description line 1 here<br>
              - Add description line 2 here<br>
              - Add description line 3 here<br>
              - Add description line 4 here
            </td>
            <td class="text-red">${client.organic_traffic_display || '0'}</td>
            <td class="text-red">${client.indexed_pages || 0}</td>
            <td>${client.seo_score || 0}/10</td>
          </tr>
        </tbody>
      </table>` : ''}
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });

  // ─── COMPETITOR INSIGHTS (Cards) ───
  bm.add('competitor-insights', {
    label: '💡 Competitor Insights',
    category: 'SEO Sections',
    content: `<div class="page" data-block="competitor-insights">
      <h2 class="section-title">Key Competitor Insights</h2>
      <div class="comp-grid">
        ${competitors.map(c => `<div class="comp-card">
          <h4>${escHtml(c.business_name)}</h4>
          <p><strong>Location Target:</strong> ${escHtml(c.location_target?.description || 'N/A')}</p>
          <p><strong>Top 1-10 Keywords Position:</strong> ${c.top_10_keywords_count || 0}</p>
          <p><strong>Top 3 Keywords:</strong></p>
          <ol style="font-size:13px; padding-left:20px; margin-top:5px;">
            ${(c.top_keywords || []).slice(0, 3).map(kw => `<li>${escHtml(kw.keyword)}</li>`).join('')}
            ${(!c.top_keywords || c.top_keywords.length === 0) ? '<li style="color:#888;">No keywords found</li>' : ''}
          </ol>
          <p><strong>Backlinks (+30):</strong> ${fmtNum(c.backlinks)}</p>
        </div>`).join('')}
      </div>
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });

  // ─── GBP ANALYSIS ───
  const gbp = client?.gbp || {};
  if (gbp.has_gbp) {
    bm.add('gbp-analysis', {
      label: '📍 GBP Analysis',
      category: 'SEO Sections',
      content: `<div class="page" data-block="gbp-analysis">
        <h2 class="section-title">Google Business Profile Analysis</h2>
        <p class="section-subtitle">${escHtml(client.business_name)} — ${escHtml(client.domain)}</p>
        <div style="display:flex; gap:20px; margin-top:15px;">
          <div class="card" style="flex:1; text-align:center; padding:15px;">
            <div style="font-size:28px; font-weight:bold; color:#2c3e50;">${gbp.rating > 0 ? gbp.rating : '—'}</div>
            <div style="font-size:13px; color:#666;">Rating</div>
            ${gbp.rating > 0 ? `<div class="stars">${stars(gbp.rating)}</div>` : ''}
          </div>
          <div class="card" style="flex:1; text-align:center; padding:15px;">
            <div style="font-size:28px; font-weight:bold; color:#2c3e50;">${gbp.review_count || 0}</div>
            <div style="font-size:13px; color:#666;">Reviews</div>
          </div>
        </div>
        ${gbp.review_details?.length > 0 ? `
        <h3 style="font-size:14px; margin-top:20px; color:#555;">Recent Reviews</h3>
        ${gbp.review_details.slice(0, 3).map(r => `
          <div class="gbp-review">
            <strong>${escHtml(r.author)}</strong> — <span class="stars">${'★'.repeat(r.rating)}</span> ${escHtml(r.relative_time)}<br>
            ${escHtml(r.text?.substring(0, 200))}${r.text?.length > 200 ? '...' : ''}
          </div>`).join('')}` : ''}
        <div class="page-footer">
          ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
          <div class="footer-logo-right"></div>
        </div>
      </div>`,
    });
  }

  // ─── GBP ACTIONS ───
  bm.add('gbp-actions', {
    label: '📋 GBP Actions',
    category: 'SEO Sections',
    content: `<div class="page" data-block="gbp-actions">
      <h1 style="font-size:32px; font-weight:700; color:#2c3e50; margin-bottom:8px;">Provide updates regularly.</h1>
      <p style="font-size:16px; color:#555; margin-bottom:30px;">Post updates regularly, at least twice a month.</p>
      <div style="width:100%; height:220px; border:1.5px dashed #ccc; border-radius:6px; margin-bottom:40px;"></div>
      <h1 style="font-size:32px; font-weight:700; color:#c0392b; text-align:center; margin-bottom:20px;">
        Try to get more reviews.${gbp.review_count ? ` — ${gbp.review_count} Reviews` : ''}
      </h1>
      <div style="width:100%; height:220px; border:1.5px dashed #ccc; border-radius:6px; margin-bottom:30px;"></div>
      <p style="font-size:20px; color:#2c3e50; margin-top:10px;">Respond to reviews, not just by liking them.</p>
      <div class="page-footer">
        ${bd.logo ? `<div class="footer-logo-left"><img src="${bd.logo}" alt="Client Logo"></div>` : '<div class="footer-logo-left"></div>'}
        <div class="footer-logo-right"></div>
      </div>
    </div>`,
  });
}
