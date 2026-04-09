const STORAGE_KEY = 'seo-competitor-overlap';

// Fields the user can map. Keyword and Rank are required; others are optional and can be disabled.
const FIELDS = [
    { key: 'keyword',    label: 'Keyword',    required: true  },
    { key: 'rank',       label: 'Rank',       required: true  },
    { key: 'volume',     label: 'Volume',     required: false },
    { key: 'difficulty', label: 'Difficulty', required: false },
    { key: 'url',        label: 'Ranking URL',required: false }
];

const state = {
    client: null,       // { displayName, site, headers, rawRows }
    competitors: [],    // same shape each
    columnMap: {},      // { keyword: colIdx, rank: colIdx, volume: colIdx|null, ... }
    disabledFields: []  // field keys the user toggled off
};
let overlapData = [];
let competitorSites = [];
let sortCol = null, sortAsc = true;
let currentView = 'upload';

// --- LocalStorage ---
function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            client: state.client,
            competitors: state.competitors,
            columnMap: state.columnMap,
            disabledFields: state.disabledFields,
            overlapData, competitorSites,
            sortCol, sortAsc, currentView
        }));
    } catch(e) {}
}

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return false;
        const s = JSON.parse(raw);
        if (s.client) state.client = s.client;
        if (s.competitors) state.competitors = s.competitors;
        if (s.columnMap) state.columnMap = s.columnMap;
        if (s.disabledFields) state.disabledFields = s.disabledFields;
        if (s.overlapData) overlapData = s.overlapData;
        if (s.competitorSites) competitorSites = s.competitorSites;
        if (s.sortCol !== undefined) sortCol = s.sortCol;
        if (s.sortAsc !== undefined) sortAsc = s.sortAsc;
        if (s.currentView) currentView = s.currentView;
        return true;
    } catch(e) { return false; }
}

function resetAll() {
    if (!confirm('Clear all uploaded data and results?')) return;
    localStorage.removeItem(STORAGE_KEY);
    state.client = null;
    state.competitors = [];
    state.columnMap = {};
    state.disabledFields = [];
    overlapData = [];
    competitorSites = [];
    sortCol = null; sortAsc = true;
    currentView = 'upload';
    document.getElementById('client-info').classList.add('d-none');
    document.getElementById('competitor-list').innerHTML = '';
    renderMappingUI();
    updateAnalyzeBtn();
    showView('upload');
}

// --- Display Name helpers ---
function getClientDisplayName() {
    return (state.client && state.client.displayName) || (state.client && state.client.site) || 'Client';
}
function getCompDisplayNameBySite(site) {
    const c = state.competitors.find(x => x.site === site);
    return (c && c.displayName) || site;
}
function onClientNameChange() {
    if (!state.client) return;
    state.client.displayName = document.getElementById('client-display-name').value.trim() || '';
    saveState();
}
function onCompNameChange(index) {
    const input = document.getElementById('comp-name-' + index);
    if (!input || !state.competitors[index]) return;
    state.competitors[index].displayName = input.value.trim() || '';
    saveState();
}

// --- Field active check ---
function isFieldActive(key) {
    const f = FIELDS.find(x => x.key === key);
    if (f && f.required) return true;
    if (state.disabledFields.includes(key)) return false;
    return state.columnMap[key] != null;
}

// --- View Management ---
function showView(view) {
    currentView = view;
    document.getElementById('upload-section').style.display = view === 'upload' ? 'block' : 'none';
    document.getElementById('results-section').style.display = view === 'results' ? 'block' : 'none';
}

// --- CSV Parsing (generic) ---
function parseCSVLine(line) {
    const result = [];
    let current = '', inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
            else if (ch === '"') inQuotes = false;
            else current += ch;
        } else {
            if (ch === '"') inQuotes = true;
            else if (ch === ',') { result.push(current); current = ''; }
            else current += ch;
        }
    }
    result.push(current);
    return result;
}

function parseRawCSV(text) {
    const lines = text.trim().split('\n');
    if (lines.length < 2) return null;
    const headers = parseCSVLine(lines[0]);
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const cols = parseCSVLine(lines[i]);
        if (cols.length >= 2) rows.push(cols);
    }
    return { headers, rows };
}

// Extract keywords from raw rows using the current column map
function extractKeywords(rawRows) {
    const cm = state.columnMap;
    const keywords = [];
    for (const cols of rawRows) {
        const kw = cols[cm.keyword];
        const rank = cols[cm.rank];
        if (kw == null || rank == null) continue;
        keywords.push({
            keyword: kw.toLowerCase().trim(),
            keywordOriginal: kw.trim(),
            volume: cm.volume != null ? (parseFloat(cols[cm.volume]) || 0) : 0,
            difficulty: cm.difficulty != null ? (parseInt(cols[cm.difficulty]) || 0) : 0,
            rank: parseInt(rank) || 999,
            url: cm.url != null ? (cols[cm.url] || '') : ''
        });
    }
    return keywords;
}

// --- Column Mapping UI ---
function renderMappingUI() {
    const body = document.getElementById('mapping-body');
    if (!state.client) {
        body.innerHTML = '<p class="text-secondary mb-0">Upload a client CSV to configure column mapping.</p>';
        return;
    }

    const headers = state.client.headers;
    const opts = headers.map((h, i) => `<option value="${i}">${escHtml(h)}</option>`).join('');
    const noneOpt = '<option value="">-- None --</option>';

    let html = '<div class="row g-2">';
    FIELDS.forEach(f => {
        const isReq = f.required;
        const isDisabled = state.disabledFields.includes(f.key);

        html += `<div class="col-sm-6 col-md-4">
            <div class="p-2 rounded ${isReq ? 'mapping-required' : 'mapping-optional'} ${!isReq && isDisabled ? 'field-disabled' : ''}">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <label class="form-label mb-0 small fw-bold">${f.label}${isReq ? ' *' : ''}</label>
                    ${!isReq ? `<div class="form-check form-switch mb-0">
                        <input class="form-check-input" type="checkbox" id="toggle-${f.key}" ${!isDisabled ? 'checked' : ''} onchange="toggleField('${f.key}')">
                    </div>` : ''}
                </div>
                <select class="form-select form-select-sm" id="map-${f.key}" onchange="onMappingChange('${f.key}')" ${!isReq && isDisabled ? 'disabled' : ''}>
                    ${isReq ? opts : noneOpt + opts}
                </select>
            </div>
        </div>`;
    });
    html += '</div>';
    html += '<small class="text-secondary d-block mt-2">* Required fields. Toggle optional fields off if your CSV doesn\'t have them.</small>';
    body.innerHTML = html;

    // Set saved/auto-detected values
    FIELDS.forEach(f => {
        const sel = document.getElementById('map-' + f.key);
        if (state.columnMap[f.key] != null) {
            sel.value = state.columnMap[f.key];
        }
    });
}

function autoDetectColumns(headers) {
    const map = {};
    const lower = headers.map(h => h.toLowerCase());

    // Keyword
    const kwIdx = lower.findIndex(h => h === 'keyword' || h === 'keywords' || h === 'query' || h === 'search query');
    if (kwIdx !== -1) map.keyword = kwIdx;

    // Rank - look for "rank" but not "ranking url"
    const rankIdx = lower.findIndex(h => /rank/i.test(h) && !/url/i.test(h));
    if (rankIdx !== -1) map.rank = rankIdx;

    // Volume
    const volIdx = lower.findIndex(h => /volume/i.test(h) || /search vol/i.test(h));
    if (volIdx !== -1) map.volume = volIdx;

    // Difficulty
    const diffIdx = lower.findIndex(h => /difficulty/i.test(h) || /^kd$/i.test(h));
    if (diffIdx !== -1) map.difficulty = diffIdx;

    // URL
    const urlIdx = lower.findIndex(h => /ranking url/i.test(h) || /top url/i.test(h) || (h.includes('url') && h.includes('rank')));
    if (urlIdx !== -1) map.url = urlIdx;

    return map;
}

function toggleField(key) {
    const cb = document.getElementById('toggle-' + key);
    const sel = document.getElementById('map-' + key);
    if (cb.checked) {
        state.disabledFields = state.disabledFields.filter(k => k !== key);
        sel.disabled = false;
        sel.closest('.p-2').classList.remove('field-disabled');
    } else {
        if (!state.disabledFields.includes(key)) state.disabledFields.push(key);
        state.columnMap[key] = null;
        sel.value = '';
        sel.disabled = true;
        sel.closest('.p-2').classList.add('field-disabled');
    }
    saveState();
    updateAnalyzeBtn();
}

function onMappingChange(key) {
    const sel = document.getElementById('map-' + key);
    const val = sel.value;
    state.columnMap[key] = val !== '' ? parseInt(val) : null;
    saveState();
    updateAnalyzeBtn();
}

// --- File Upload Handling ---
document.querySelectorAll('.upload-zone').forEach(zone => {
    const role = zone.dataset.role;
    const input = zone.querySelector('input[type="file"]');
    zone.addEventListener('click', () => input.click());
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
        e.preventDefault();
        zone.classList.remove('dragover');
        handleFiles(role, e.dataTransfer.files);
    });
    input.addEventListener('change', () => { handleFiles(role, input.files); input.value = ''; });
});

function handleFiles(role, files) {
    Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = e => {
            const raw = parseRawCSV(e.target.result);
            if (!raw || raw.rows.length === 0) return alert('Could not parse CSV or file is empty.');

            const site = file.name.replace(/\.csv$/i, '');

            if (role === 'client') {
                state.client = { displayName: '', site, headers: raw.headers, rawRows: raw.rows };
                // Auto-detect columns
                const detected = autoDetectColumns(raw.headers);
                state.columnMap = detected;
                // Enable all detected optional fields, disable undetected ones
                state.disabledFields = [];
                FIELDS.forEach(f => {
                    if (!f.required && detected[f.key] == null) {
                        state.disabledFields.push(f.key);
                    }
                });
                renderClientInfo();
                renderMappingUI();
            } else {
                if (state.competitors.some(c => c.site === site)) return;
                state.competitors.push({ displayName: '', site, headers: raw.headers, rawRows: raw.rows });
                renderCompetitorList();
            }
            updateAnalyzeBtn();
            saveState();
        };
        reader.readAsText(file);
    });
}

function renderClientInfo() {
    if (!state.client) {
        document.getElementById('client-info').classList.add('d-none');
        return;
    }
    document.getElementById('client-display-name').value = state.client.displayName || '';
    document.getElementById('client-display-name').placeholder = state.client.site;
    document.getElementById('client-count').textContent = `${state.client.rawRows.length} rows`;
    document.getElementById('client-info').classList.remove('d-none');
}

function removeFile(role) {
    if (role === 'client') {
        state.client = null;
        state.columnMap = {};
        state.disabledFields = [];
        document.getElementById('client-info').classList.add('d-none');
        renderMappingUI();
    }
    updateAnalyzeBtn();
    saveState();
}

function removeCompetitor(index) {
    state.competitors.splice(index, 1);
    renderCompetitorList();
    updateAnalyzeBtn();
    saveState();
}

function renderCompetitorList() {
    const el = document.getElementById('competitor-list');
    el.innerHTML = state.competitors.map((c, i) =>
        `<div class="d-flex align-items-center gap-2 mt-2 flex-wrap">
            <input type="text" class="form-control form-control-sm name-input" id="comp-name-${i}"
                value="${escHtml(c.displayName || '')}" placeholder="${escHtml(c.site)}" oninput="onCompNameChange(${i})">
            <span class="text-secondary">${c.rawRows.length} rows</span>
            <button class="btn btn-sm btn-outline-danger" onclick="removeCompetitor(${i})">Remove</button>
        </div>`
    ).join('');
}

function updateAnalyzeBtn() {
    const hasClient = !!state.client;
    const hasComps = state.competitors.length > 0;
    const hasKeyword = state.columnMap.keyword != null;
    const hasRank = state.columnMap.rank != null;
    document.getElementById('analyze-btn').disabled = !(hasClient && hasComps && hasKeyword && hasRank);
}

// --- Analysis ---
function analyze() {
    const clientKws = extractKeywords(state.client.rawRows);
    const clientMap = new Map();
    clientKws.forEach(kw => clientMap.set(kw.keyword, kw));

    competitorSites = state.competitors.map(c => c.site);

    const compMaps = state.competitors.map(comp => {
        const kws = extractKeywords(comp.rawRows);
        const m = new Map();
        kws.forEach(kw => { if (!m.has(kw.keyword)) m.set(kw.keyword, kw); });
        return m;
    });

    overlapData = [];
    const allOverlapKeys = new Set();
    compMaps.forEach(m => { m.forEach((_, k) => { if (clientMap.has(k)) allOverlapKeys.add(k); }); });

    allOverlapKeys.forEach(kwKey => {
        const clientKw = clientMap.get(kwKey);
        const row = {
            keyword: clientKw.keywordOriginal,
            volume: clientKw.volume,
            difficulty: clientKw.difficulty,
            clientRank: clientKw.rank,
            clientUrl: clientKw.url,
            competitors: {}
        };
        competitorSites.forEach((site, i) => {
            const ckw = compMaps[i].get(kwKey);
            row.competitors[site] = ckw ? { rank: ckw.rank, url: ckw.url } : null;
        });
        overlapData.push(row);
    });

    const filterEl = document.getElementById('filter-competitor');
    filterEl.innerHTML = '<option value="all">All Competitors</option>' +
        competitorSites.map(s => `<option value="${s}">${escHtml(getCompDisplayNameBySite(s))}</option>`).join('');

    sortCol = isFieldActive('volume') ? 'volume' : 'keyword';
    sortAsc = isFieldActive('volume') ? false : true;
    currentView = 'results';
    saveState();
    showView('results');
    renderTable();
}

function getFilteredData() {
    const compFilter = document.getElementById('filter-competitor').value;
    const rankFilter = document.getElementById('filter-rank').value;
    const minVol = parseInt(document.getElementById('filter-min-volume').value) || 0;
    const kwFilter = document.getElementById('filter-keyword').value.toLowerCase().trim();

    return overlapData.filter(row => {
        if (minVol && row.volume < minVol) return false;
        if (kwFilter && !row.keyword.toLowerCase().includes(kwFilter)) return false;
        if (compFilter !== 'all' && !row.competitors[compFilter]) return false;

        const relevantSites = compFilter !== 'all' ? [compFilter] : competitorSites;
        if (rankFilter === 'client-better') {
            if (!relevantSites.some(s => row.competitors[s] && row.competitors[s].rank > row.clientRank)) return false;
        }
        if (rankFilter === 'competitor-better') {
            if (!relevantSites.some(s => row.competitors[s] && row.competitors[s].rank < row.clientRank)) return false;
        }
        if (rankFilter === 'client-top10' && row.clientRank > 10) return false;
        if (rankFilter === 'competitor-top10') {
            if (!relevantSites.some(s => row.competitors[s] && row.competitors[s].rank <= 10)) return false;
        }
        return true;
    });
}

function renderTable() {
    let data = getFilteredData();
    const compFilter = document.getElementById('filter-competitor').value;
    const visibleComps = compFilter !== 'all' ? [compFilter] : competitorSites;

    // Hide volume filter if volume is disabled
    document.getElementById('filter-min-volume').style.display = isFieldActive('volume') ? '' : 'none';

    if (sortCol) {
        data.sort((a, b) => {
            let va, vb;
            if (sortCol.startsWith('comp_')) {
                const site = sortCol.slice(5);
                va = a.competitors[site] ? a.competitors[site].rank : 9999;
                vb = b.competitors[site] ? b.competitors[site].rank : 9999;
            } else {
                va = a[sortCol]; vb = b[sortCol];
            }
            if (typeof va === 'string') { va = va.toLowerCase(); vb = vb.toLowerCase(); }
            if (va < vb) return sortAsc ? -1 : 1;
            if (va > vb) return sortAsc ? 1 : -1;
            return 0;
        });
    }

    document.getElementById('results-summary').textContent =
        `${data.length} overlapping keyword${data.length !== 1 ? 's' : ''} found`;

    const arrow = col => sortCol === col ? (sortAsc ? ' &#9650;' : ' &#9660;') : '';
    const clientName = getClientDisplayName();

    // Build header
    let headerHtml = '<tr>';
    headerHtml += `<th role="button" onclick="sortBy('keyword')">Keyword${arrow('keyword')}</th>`;
    if (isFieldActive('volume'))
        headerHtml += `<th role="button" onclick="sortBy('volume')">Volume${arrow('volume')}</th>`;
    if (isFieldActive('difficulty'))
        headerHtml += `<th role="button" onclick="sortBy('difficulty')">Difficulty${arrow('difficulty')}</th>`;
    headerHtml += `<th role="button" onclick="sortBy('clientRank')">${escHtml(clientName)} Rank${arrow('clientRank')}</th>`;
    visibleComps.forEach(site => {
        const colKey = 'comp_' + site;
        headerHtml += `<th role="button" onclick="sortBy('${colKey}')">${escHtml(getCompDisplayNameBySite(site))} Rank${arrow(colKey)}</th>`;
    });
    headerHtml += '</tr>';
    document.querySelector('#results-table thead').innerHTML = headerHtml;

    // Build rows
    const showUrl = isFieldActive('url');
    const tbody = document.querySelector('#results-table tbody');
    tbody.innerHTML = data.map(row => {
        let html = '<tr>';
        html += `<td>${escHtml(row.keyword)}</td>`;
        if (isFieldActive('volume'))
            html += `<td>${Math.round(row.volume).toLocaleString()}</td>`;
        if (isFieldActive('difficulty'))
            html += `<td>${row.difficulty}</td>`;
        html += `<td>${row.clientRank}${showUrl && row.clientUrl ? ` <a href="${escHtml(row.clientUrl)}" target="_blank" class="text-info" title="${escHtml(row.clientUrl)}">&#128279;</a>` : ''}</td>`;
        visibleComps.forEach(site => {
            const comp = row.competitors[site];
            if (comp) {
                const diff = comp.rank - row.clientRank;
                const cls = diff > 0 ? 'rank-better' : diff < 0 ? 'rank-worse' : 'rank-equal';
                html += `<td class="${cls}">${comp.rank}${showUrl && comp.url ? ` <a href="${escHtml(comp.url)}" target="_blank" class="text-info" title="${escHtml(comp.url)}">&#128279;</a>` : ''}</td>`;
            } else {
                html += `<td class="text-secondary">&mdash;</td>`;
            }
        });
        html += '</tr>';
        return html;
    }).join('');
}

function sortBy(col) {
    if (sortCol === col) sortAsc = !sortAsc;
    else { sortCol = col; sortAsc = true; }
    saveState();
    renderTable();
}

function escHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function backToUpload() {
    currentView = 'upload';
    saveState();
    showView('upload');
}

// --- CSV Export ---
function exportCSV() {
    let data = getFilteredData();
    if (!data.length) return alert('No data to export.');

    const compFilter = document.getElementById('filter-competitor').value;
    const visibleComps = compFilter !== 'all' ? [compFilter] : competitorSites;
    const clientName = getClientDisplayName();
    const showUrl = isFieldActive('url');

    if (sortCol) {
        data.sort((a, b) => {
            let va, vb;
            if (sortCol.startsWith('comp_')) {
                const site = sortCol.slice(5);
                va = a.competitors[site] ? a.competitors[site].rank : 9999;
                vb = b.competitors[site] ? b.competitors[site].rank : 9999;
            } else { va = a[sortCol]; vb = b[sortCol]; }
            if (typeof va === 'string') { va = va.toLowerCase(); vb = vb.toLowerCase(); }
            if (va < vb) return sortAsc ? -1 : 1;
            if (va > vb) return sortAsc ? 1 : -1;
            return 0;
        });
    }

    const headers = ['Keyword'];
    if (isFieldActive('volume')) headers.push('Volume');
    if (isFieldActive('difficulty')) headers.push('Difficulty');
    headers.push(`${clientName} Rank`);
    if (showUrl) headers.push(`${clientName} URL`);
    visibleComps.forEach(s => {
        const name = getCompDisplayNameBySite(s);
        headers.push(`${name} Rank`);
        if (showUrl) headers.push(`${name} URL`);
    });

    const csvContent = [
        headers.map(h => `"${h}"`).join(','),
        ...data.map(row => {
            const cols = [`"${row.keyword.replace(/"/g, '""')}"`];
            if (isFieldActive('volume')) cols.push(Math.round(row.volume));
            if (isFieldActive('difficulty')) cols.push(row.difficulty);
            cols.push(row.clientRank);
            if (showUrl) cols.push(`"${row.clientUrl}"`);
            visibleComps.forEach(site => {
                const comp = row.competitors[site];
                cols.push(comp ? comp.rank : '');
                if (showUrl) cols.push(comp ? `"${comp.url}"` : '""');
            });
            return cols.join(',');
        })
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `seo-overlap-${clientName.replace(/[^a-z0-9]/gi, '-')}-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

// --- Init ---
(function init() {
    const hadState = loadState();
    if (hadState && state.client) renderClientInfo();
    if (hadState && state.client) renderMappingUI();
    if (hadState && state.competitors.length) renderCompetitorList();
    updateAnalyzeBtn();

    if (hadState && currentView === 'results' && overlapData.length) {
        const filterEl = document.getElementById('filter-competitor');
        filterEl.innerHTML = '<option value="all">All Competitors</option>' +
            competitorSites.map(s => `<option value="${s}">${escHtml(getCompDisplayNameBySite(s))}</option>`).join('');
        showView('results');
        renderTable();
    } else {
        showView('upload');
    }
})();
