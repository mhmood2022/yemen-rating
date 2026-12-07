import {
  READINESS_META,
  REPORT_TIER_CATALOG,
  REPORT_TYPE_CATALOG,
  type BuiltCommercialDocument,
} from './commercialReportsService';

function esc(val: unknown): string {
  return String(val ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  return Number(val).toLocaleString('en-US');
}

function chunkRows<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [[]];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function ensureArabicFontLoaded(): Promise<void> {
  const id = 'yr-mi-pdf-arabic-font';
  if (!document.getElementById(id)) {
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap';
    document.head.appendChild(link);
  }
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    // Fallback gracefully to system Arabic fonts
  }
}

function renderTable(headers: string[], rows: Array<Array<string | number>>, emptyMsg = 'لا توجد بيانات كافية في هذا النطاق'): string {
  const ths = headers.map((h) => `<th>${esc(h)}</th>`).join('');
  const body = rows.length > 0
    ? rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${Math.max(1, headers.length)}" style="text-align:center;color:#64748b;padding:12px;">${esc(emptyMsg)}</td></tr>`;
  return `<table><thead><tr>${ths}</tr></thead><tbody>${body}</tbody></table>`;
}

function renderBars(title: string, items: Array<{ label: string; value: number; unit?: string }>): string {
  if (items.length === 0) return '';
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const bars = items.slice(0, 7).map((i) => {
    const pct = Math.max(4, Math.round((i.value / maxVal) * 100));
    return `<div style="margin-bottom:7px;">
      <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:2px;color:#1e293b;">
        <span style="font-weight:600;max-width:72%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(i.label)}</span>
        <span dir="ltr" style="font-weight:700;color:#0f172a;">${fmtNum(i.value)} ${esc(i.unit || '')}</span>
      </div>
      <div style="background:#e2e8f0;height:7px;border-radius:4px;overflow:hidden;">
        <div style="width:${pct}%;background:#f59e0b;height:100%;border-radius:4px;"></div>
      </div>
    </div>`;
  }).join('');
  return `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px;margin-top:10px;background:#f8fafc;">
    <div style="font-size:11px;font-weight:700;color:#0f172a;margin-bottom:8px;">${esc(title)}</div>
    ${bars}
  </div>`;
}

function wrapInnerPage(
  doc: BuiltCommercialDocument,
  pageTitle: string,
  bodyHtml: string,
  pageIndex: number,
  totalPages: number
): string {
  return `<div class="yr-a4-page" dir="rtl">
    <div class="yr-hdr">
      <div style="display:flex;align-items:center;gap:8px;">
        <span class="yr-badge">YR</span>
        <div>
          <div style="font-size:11px;font-weight:700;color:#0f172a;">ذكاء السوق اليمني — Yemen Rating Market Intelligence</div>
          <div style="font-size:9px;color:#64748b;">${esc(pageTitle)}</div>
        </div>
      </div>
      <div style="text-align:left;font-size:9px;color:#475569;" dir="ltr">
        <div>${esc(doc.reportNumber)} (v${doc.versionNumber})</div>
        <div>${esc(doc.config.periodStart)} → ${esc(doc.config.periodEnd)}</div>
      </div>
    </div>
    <div class="yr-body">${bodyHtml}</div>
    <div class="yr-ftr">
      <span>المصدر: البيانات المرصودة في منصة يمن ريتنج (مجمعة ومجهولة الهوية 100%)</span>
      <span>صفحة ${pageIndex} من ${totalPages}</span>
    </div>
  </div>`;
}

function buildCoverPageHtml(doc: BuiltCommercialDocument): string {
  const { config: c, raw } = doc;
  const typeLabel = REPORT_TYPE_CATALOG.find((t) => t.value === c.reportType)?.label || c.reportType;
  const tierLabel = REPORT_TIER_CATALOG.find((t) => t.value === c.reportTier)?.label || c.reportTier;
  const readiness = READINESS_META[raw.readiness.status];
  const geoScope = c.governorates.length > 0 ? c.governorates.join('، ') : 'جميع المحافظات اليمنية';
  const prodScope = c.products.length > 0 ? c.products.join('، ') : 'كافة المنتجات ضمن النطاق';
  const preparedDate = new Date(doc.preparedAt).toLocaleDateString('ar-YE', { year: 'numeric', month: 'long', day: 'numeric' });

  return `<div class="yr-a4-page" dir="rtl" style="background:linear-gradient(160deg,#0b0f17 0%,#111827 55%,#1e293b 100%);color:#f8fafc;justify-content:space-between;">
    <div style="padding:36px 40px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #FFC500;padding-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <div style="width:46px;height:46px;border-radius:12px;background:#FFC500;color:#000;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;">YR</div>
          <div>
            <div style="font-size:18px;font-weight:700;color:#FFC500;">يمن ريتنج — Yemen Rating</div>
            <div style="font-size:11px;color:#cbd5e1;">قسم ذكاء السوق اليمني | Market Intelligence</div>
          </div>
        </div>
        <div style="text-align:left;font-size:10px;color:#cbd5e1;" dir="ltr">
          <div style="color:#FFC500;font-weight:700;">${esc(doc.reportNumber)}</div>
          <div>Version ${doc.versionNumber}</div>
        </div>
      </div>

      <div style="margin-top:52px;">
        <div style="display:inline-block;padding:5px 12px;border-radius:20px;background:rgba(255,197,0,0.15);border:1px solid rgba(255,197,0,0.4);color:#FFC500;font-size:11px;font-weight:700;margin-bottom:14px;">
          ${c.classification === 'custom' ? 'دراسة تجارية مخصصة' : 'دراسة سوقية تجارية'} • ${esc(tierLabel)}
        </div>
        <h1 style="font-size:26px;line-height:1.45;font-weight:700;margin:0 0 12px;color:#ffffff;">${esc(c.title)}</h1>
        <p style="font-size:13px;color:#cbd5e1;margin:0;">${esc(typeLabel)}</p>
      </div>

      <div style="margin-top:38px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:18px 20px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;font-size:11px;">
          <div><span style="color:#94a3b8;">القطاع / السوق:</span><div style="font-weight:700;margin-top:3px;">${esc(c.sectionLabel || 'جميع القطاعات')}</div></div>
          <div><span style="color:#94a3b8;">المنتجات المشمولة:</span><div style="font-weight:700;margin-top:3px;">${esc(prodScope)}</div></div>
          <div><span style="color:#94a3b8;">النطاق الجغرافي:</span><div style="font-weight:700;margin-top:3px;">${esc(geoScope)}</div></div>
          <div><span style="color:#94a3b8;">الفترة الزمنية للتحليل:</span><div style="font-weight:700;margin-top:3px;" dir="ltr">${esc(c.periodStart)} → ${esc(c.periodEnd)}</div></div>
          <div><span style="color:#94a3b8;">تاريخ إعداد التقرير:</span><div style="font-weight:700;margin-top:3px;">${esc(preparedDate)}</div></div>
          <div><span style="color:#94a3b8;">حالة جاهزية البيانات:</span><div style="font-weight:700;margin-top:3px;color:#FFC500;">${esc(readiness.label)} (${raw.readiness.available_records} سجل)</div></div>
          ${c.clientName ? `<div style="grid-column:span 2;border-top:1px solid rgba(255,255,255,0.1);padding-top:10px;"><span style="color:#94a3b8;">أُعدت لصالح:</span><div style="font-weight:700;margin-top:3px;">${esc(c.clientName)}${c.clientCompany ? ` — ${esc(c.clientCompany)}` : ''}</div></div>` : ''}
        </div>
      </div>
    </div>

    <div style="padding:20px 40px;background:rgba(0,0,0,0.35);border-top:1px solid rgba(255,255,255,0.1);font-size:10px;color:#cbd5e1;line-height:1.6;">
      <strong style="color:#FFC500;">بيان المنهجية والمصدر:</strong>
      هذا التقرير مبني حصراً على البيانات الفعلية المرصودة ضمن منصة يمن ريتنج${raw.external.google_trends_connected ? ' والمصادر الخارجية المستوردة والمنفصلة' : ''}، مع الالتزام الكامل بالخصوصية وإخفاء هوية المستخدمين والتجار وعدم استخدام أي أرقام افتراضية.
    </div>
  </div>`;
}

function buildInnerPagesHtml(doc: BuiltCommercialDocument): Array<{ title: string; html: string }> {
  const { config: c, raw } = doc;
  const pages: Array<{ title: string; html: string }> = [];
  const enabled = new Set(c.enabledSections);
  const periodLbl = `${c.periodStart} إلى ${c.periodEnd}`;

  // Page 2: Executive Summary & Readiness
  const ansHtml = doc.executiveAnswers.map((a) =>
    `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;background:#f8fafc;">
      <div style="font-size:10px;font-weight:700;color:#0f172a;">${esc(a.question)}</div>
      <div style="font-size:10px;color:#334155;margin-top:3px;line-height:1.5;">${esc(a.answer)}</div>
    </div>`
  ).join('');
  const findingsHtml = doc.keyFindings.map((f) =>
    `<li style="margin-bottom:4px;">${esc(f.text)} <span style="color:#64748b;font-size:9px;">(المصدر: ${esc(f.source)})</span></li>`
  ).join('');
  pages.push({
    title: 'الملخص التنفيذي وتقييم جودة البيانات',
    html: `<h2 class="sec-h">الملخص التنفيذي للتاجر والمستورد</h2>
      <div class="info-box">حالة الجاهزية: <strong>${esc(READINESS_META[raw.readiness.status].label)}</strong> • السجلات المستخدمة: <strong>${fmtNum(raw.readiness.available_records)}</strong> • السجلات المستبعدة: <strong>${fmtNum(raw.readiness.excluded_records)}</strong></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">${ansHtml}</div>
      <h3 class="sub-h">أبرز النتائج المدعومة بالأدلة</h3>
      <ul style="margin:6px 0 0;padding-right:18px;font-size:10.5px;color:#1e293b;line-height:1.6;">${findingsHtml}</ul>`,
  });

  // Page 3: Market Indicators & Products Demand
  const k = raw.kpis;
  const kpiRows: Array<Array<string | number>> = [
    ['عمليات البحث', fmtNum(k.searches), periodLbl, 'سجل البحث (mi_search_logs)'],
    ['مشاهدات المنتجات والمنشآت', fmtNum(k.views), periodLbl, 'سجل المشاهدات (mi_events)'],
    ['الإعلانات والعروض المرصودة', fmtNum(k.supply_listings), periodLbl, 'جداول العروض النشطة'],
    ['عمليات التواصل المباشر', fmtNum(k.contacts), periodLbl, 'سجل التفاعل (mi_events)'],
    ['عمليات البحث بلا نتائج', fmtNum(k.zero_result_searches), periodLbl, 'سجل البحث (had_results=false)'],
    ['عدد التجار النشطين المرصودين', fmtNum(k.active_merchants), periodLbl, 'دليل المنشآت والعروض'],
  ];
  const prodChunks = chunkRows(raw.products_demand, 10);
  prodChunks.forEach((chunk, idx) => {
    const pRows = chunk.map((p) => {
      const chg = p.prev_searches_count > 0 ? `${Math.round(((p.searches_count - p.prev_searches_count) / p.prev_searches_count) * 100)}%` : '—';
      return [p.product_name, p.searches_count, p.views_count, p.listings_count, p.contacts_count, p.zero_results_count, chg];
    });
    const chartHtml = idx === 0 && c.includeCharts && raw.products_demand.length > 0
      ? renderBars('أعلى المنتجات اهتماماً (عمليات البحث + التواصل)', raw.products_demand.map((p) => ({ label: p.product_name, value: p.searches_count + p.contacts_count })))
      : '';
    pages.push({
      title: 'مؤشرات السوق العامة وتحليل المنتجات والطلب',
      html: `${idx === 0 ? `<h2 class="sec-h">القسم الثالث: مؤشرات السوق العامة</h2>${renderTable(['المؤشر', 'القيمة', 'الفترة', 'مصدر البيانات'], kpiRows)}<div class="src-note">تنبيه: كل مؤشر مستقل ولا تُخلط المشاهدات أو البحث بالمبيعات.</div>` : ''}
        <h2 class="sec-h" style="margin-top:${idx === 0 ? '14px' : '0'};">القسم الرابع: تحليل المنتجات والطلب ${prodChunks.length > 1 ? `(${idx + 1}/${prodChunks.length})` : ''}</h2>
        ${renderTable(['المنتج', 'البحث', 'المشاهدات', 'الإعلانات', 'التواصل', 'بحث بلا نتائج', 'التغير'], pRows)}
        <div class="src-note">المصدر: mi_search_logs + mi_events + جداول العروض النشطة (${esc(periodLbl)})</div>
        ${chartHtml}`,
    });
  });

  // Page 4+: Prices & Competition (strict currency separation)
  if (enabled.has('prices') || enabled.has('competition')) {
    const priceChunks = chunkRows(raw.prices_by_currency, 10);
    priceChunks.forEach((chunk, idx) => {
      const prRows = chunk.map((p) => [
        `${p.item_name} (${p.spec_group})`,
        p.currency,
        fmtNum(p.min_price),
        fmtNum(p.avg_price),
        p.median_price !== null ? fmtNum(p.median_price) : 'عينة < 3',
        fmtNum(p.max_price),
        p.listings_count,
      ]);
      const compHtml = idx === 0 && enabled.has('competition') ? `
        <h2 class="sec-h" style="margin-top:14px;">القسم السادس: تحليل المنافسة (مجمّع ومجهول الهوية)</h2>
        ${renderTable(['المؤشر التنافسي', 'القيمة المرصودة', 'التفسير'], [
          ['عدد التجار/المنشآت النشطة في النطاق', fmtNum(raw.competition.active_merchants_total), 'حسابات ومنشآت مرصودة دون كشف أسماء'],
          ['التجار أصحاب الإعلانات النشطة', fmtNum(raw.competition.merchants_with_active_listings), 'منشآت تعرض سلعاً حالياً'],
          ['إجمالي الإعلانات النشطة', fmtNum(raw.competition.active_listings_count), 'عروض فعالة في النطاق'],
          ['متوسط الإعلانات لكل تاجر', raw.competition.avg_listings_per_merchant, 'مؤشر كثافة العرض'],
          ['حصة التاجر الأكبر من العروض', `${raw.competition.top_merchant_share_pct}%`, raw.competition.concentration_level],
        ])}
        <div class="src-note">خصوصية: لا تُعرض أي بيانات شخصية أو أسماء تجار منافسين.</div>` : '';
      pages.push({
        title: 'تحليل الأسعار المعلنة والمنافسة',
        html: `${enabled.has('prices') ? `<h2 class="sec-h">القسم الخامس: تحليل الأسعار المعلنة ${priceChunks.length > 1 ? `(${idx + 1}/${priceChunks.length})` : ''}</h2>
          ${renderTable(['المنتج والمواصفات', 'العملة', 'أقل سعر', 'المتوسط', 'الوسيط', 'أعلى سعر', 'الإعلانات'], prRows, 'لم تتوفر أسعار معلنة مطابقة لشروط التدقيق.')}
          <div class="src-note">تم فصل العملات (YER/USD/SAR) والمواصفات. استُبعد ${raw.readiness.excluded_invalid_prices} سجل غير مكتمل و${raw.readiness.excluded_outlier_prices} قيمة شاذة. لا تشمل الأسعار التوصيل أو التركيب ما لم يُذكر.</div>` : ''}
          ${compHtml}`,
      });
    });
  }

  // Page 5+: Geographic & Trends
  if (enabled.has('geo') || enabled.has('trends')) {
    const geoChunks = chunkRows(raw.geo_analysis, 12);
    geoChunks.forEach((chunk, idx) => {
      const gRows = chunk.map((g) => [
        g.governorate,
        g.privacy_suppressed ? 'محجوب (<3 جلسات)' : fmtNum(g.searches),
        g.privacy_suppressed ? 'محجوب (<3 جلسات)' : fmtNum(g.views),
        fmtNum(g.supply_listings),
        g.privacy_suppressed ? 'محجوب (<3 جلسات)' : fmtNum(g.contacts),
        `${fmtNum(g.active_merchants)} تاجر (عينة: ${g.sample_sessions} جلسة)`,
      ]);
      const tr = raw.trends_comparison;
      const trendsHtml = idx === 0 && enabled.has('trends') ? `
        <h2 class="sec-h" style="margin-top:14px;">القسم الثامن: تحليل التغيرات والاتجاهات الزمنية</h2>
        ${renderTable(['المؤشر', 'الفترة الحالية', 'الفترة السابقة', 'نسبة التغير'], [
          ['عمليات البحث', fmtNum(k.searches), fmtNum(k.prev_searches), tr.searches_change_pct !== null ? `${tr.searches_change_pct}%` : 'بيانات سابقة غير كافية'],
          ['المشاهدات', fmtNum(k.views), fmtNum(k.prev_views), tr.views_change_pct !== null ? `${tr.views_change_pct}%` : 'بيانات سابقة غير كافية'],
          ['نقرات التواصل', fmtNum(k.contacts), fmtNum(k.prev_contacts), tr.contacts_change_pct !== null ? `${tr.contacts_change_pct}%` : 'بيانات سابقة غير كافية'],
        ])}
        <div class="src-note">طريقة الحساب: ((الحالي - السابق) ÷ السابق) × 100. زيادة البحث تعكس تغير الاهتمام فقط ولا تعني نمو المبيعات.</div>` : '';
      pages.push({
        title: 'التحليل الجغرافي والاتجاهات الزمنية',
        html: `${enabled.has('geo') ? `<h2 class="sec-h">القسم السابع: التحليل الجغرافي حسب المحافظة</h2>
          ${renderTable(['المحافظة', 'البحث', 'المشاهدات', 'الإعلانات', 'التواصل', 'العرض وحجم العينة'], gRows)}
          <div class="src-note">تُحجب أرقام التفاعل للعينات الصغيرة (< 3 جلسات مستقلة). بيانات المنصة لا تمثل إجمالي سكان المحافظة.</div>` : ''}
          ${trendsHtml}`,
      });
    });
  }

  return pages;
}

function buildClosingPagesHtml(doc: BuiltCommercialDocument): Array<{ title: string; html: string }> {
  const { config: c, raw } = doc;
  const pages: Array<{ title: string; html: string }> = [];
  const enabled = new Set(c.enabledSections);

  if (enabled.has('gaps') || enabled.has('opportunities')) {
    const gapRows = raw.supply_gaps.slice(0, 10).map((g) => [
      g.product_name, g.search_zero_count, g.observed_supply_count, g.evidence, g.confidence,
    ]);
    const oppRows = doc.opportunities.slice(0, 8).map((o) => [
      o.opportunity, o.evidence, o.region, o.competition, o.risks, o.confidence,
    ]);
    pages.push({
      title: 'فجوات العرض المحتملة والفرص التجارية',
      html: `${enabled.has('gaps') ? `<h2 class="sec-h">القسم التاسع: فجوات العرض والطلب المحتملة</h2>
        ${renderTable(['المنتج', 'بحث بلا نتائج', 'المعروض المرصود', 'الدليل والتفسير', 'الثقة'], gapRows, 'لم تُرصد فجوات بحث بلا نتائج واضحة.')}
        <div class="src-note">ملاحظة منهجية: غياب نتائج البحث يُعد «فجوة محتملة في العرض» وقد ينتج عن نقص بيانات المنصة أو اختلاف المسميات أو ضعف الفهرسة.</div>` : ''}
        ${enabled.has('opportunities') ? `<h2 class="sec-h" style="margin-top:14px;">القسم العاشر: الفرص التجارية المدعومة بالأدلة</h2>
        ${renderTable(['الفرصة', 'الأدلة', 'المنطقة', 'المنافسة', 'المخاطر', 'التقييم'], oppRows, 'لا توجد فرص موثقة بأدلة كافية في هذا النطاق بعد.')}` : ''}`,
    });
  }

  const recsHtml = doc.importerRecommendations.map((r) => `<li style="margin-bottom:5px;">${esc(r)}</li>`).join('');
  const defsHtml = doc.methodologyDefinitions.map((d) => `<tr><td style="font-weight:700;width:26%;">${esc(d.term)}</td><td>${esc(d.def)}</td></tr>`).join('');
  const limHtml = doc.limitations.map((l) => `<li style="margin-bottom:3px;">${esc(l)}</li>`).join('');

  pages.push({
    title: 'التوصيات للمستورد والمنهجية وحدود الدراسة',
    html: `<h2 class="sec-h">القسم الحادي عشر: التوصيات العملية للمستورد</h2>
      <ul style="margin:6px 0 0;padding-right:18px;font-size:10.5px;color:#1e293b;line-height:1.6;">${recsHtml}</ul>
      ${c.adminNotes?.trim() ? `<div class="info-box" style="margin-top:8px;"><strong>ملاحظات الإدارة:</strong> ${esc(c.adminNotes)}</div>` : ''}
      <h2 class="sec-h" style="margin-top:14px;">القسم الثاني عشر: المنهجية والمصادر وحدود التقرير</h2>
      <div style="font-size:10px;color:#334155;line-height:1.55;margin-bottom:8px;">
        <strong>1. بيانات يمن ريتنج الداخلية:</strong> mi_search_logs وmi_events وجداول المنشآت والعروض النشطة (${fmtNum(raw.readiness.available_records)} سجل، مستبعد ${fmtNum(raw.readiness.excluded_records)}).<br/>
        <strong>2. المصادر الخارجية (منفصلة):</strong> ${raw.external.google_trends_connected ? 'Google Trends (مؤشرات اهتمام نسبية 0–100 مستوردة رسمياً ومفصولة عن أرقام البحث).' : 'Google Trends غير متصل أو لا توجد بيانات مطابقة حالياً.'}<br/>
        <strong>3. الفصل التحليلي:</strong> الأرقام تعكس المرصود فعلاً؛ الاستنتاجات والتوصيات تتطلب تحققاً ميدانياً وتجاريّاً من الموردين قبل التعاقد.
      </div>
      <table><thead><tr><th>المصطلح / المؤشر</th><th>التعريف وطريقة الاحتساب</th></tr></thead><tbody>${defsHtml}</tbody></table>
      <h3 class="sub-h">حدود العينة وما لا يثبته التقرير</h3>
      <ul style="margin:4px 0 0;padding-right:18px;font-size:9.5px;color:#475569;line-height:1.5;">${limHtml}</ul>`,
  });

  return pages;
}

const PDF_CSS = `
  .yr-a4-page{width:794px;height:1123px;box-sizing:border-box;background:#ffffff;color:#0f172a;font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;position:relative;}
  .yr-hdr{padding:16px 28px 10px;border-bottom:2px solid #FFC500;display:flex;justify-content:space-between;align-items:center;}
  .yr-badge{width:28px;height:28px;border-radius:6px;background:#0f172a;color:#FFC500;font-weight:700;font-size:11px;display:inline-flex;align-items:center;justify-content:center;}
  .yr-body{padding:14px 28px;flex:1;overflow:hidden;}
  .yr-ftr{padding:10px 28px 14px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:9px;color:#64748b;}
  .sec-h{font-size:13px;font-weight:700;color:#0f172a;border-right:4px solid #FFC500;padding-right:8px;margin:0 0 8px;}
  .sub-h{font-size:11px;font-weight:700;color:#0f172a;margin:10px 0 4px;}
  .info-box{background:#fefce8;border:1px solid #fde047;border-radius:8px;padding:8px 10px;font-size:10px;color:#713f12;}
  .src-note{font-size:9px;color:#64748b;margin-top:5px;}
  table{width:100%;border-collapse:collapse;font-size:9.5px;table-layout:fixed;}
  th,td{border:1px solid #cbd5e1;padding:5px 6px;text-align:right;vertical-align:top;overflow-wrap:anywhere;word-break:break-word;}
  th{background:#f1f5f9;font-weight:700;color:#0f172a;}
`;

export async function generateCommercialReportPdfBlob(
  doc: BuiltCommercialDocument
): Promise<{ blob: Blob; filename: string }> {
  await ensureArabicFontLoaded();
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const innerPages = [...buildInnerPagesHtml(doc), ...buildClosingPagesHtml(doc)];
  const totalPages = 1 + innerPages.length;
  const pageHtmlList = [
    buildCoverPageHtml(doc),
    ...innerPages.map((p, i) => wrapInnerPage(doc, p.title, p.html, i + 2, totalPages)),
  ];

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px';
  host.style.zIndex = '-1';
  host.innerHTML = `<style>${PDF_CSS}</style>` + pageHtmlList.join('');
  document.body.appendChild(host);

  try {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pageEls = Array.from(host.querySelectorAll<HTMLElement>('.yr-a4-page'));
    for (let i = 0; i < pageEls.length; i++) {
      const canvas = await html2canvas(pageEls[i], {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: 794,
        height: 1123,
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    }
    const blob = pdf.output('blob');
    const safeNum = doc.reportNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${safeNum}-v${doc.versionNumber}.pdf`;
    return { blob, filename };
  } finally {
    host.remove();
  }
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
