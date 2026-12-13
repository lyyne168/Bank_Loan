const $ = (s) => document.querySelector(s);
// Set window.LOAN_API_BASE before app.js when the UI and API use different hosts.
// In local development the frontend commonly runs on :3000 while the API runs on :5000.
const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const defaultApi = localHost && window.location.port && window.location.port !== '5000'
    ? `${window.location.protocol}//${window.location.hostname}:5000/api`
    : '/api';
const API = String(window.LOAN_API_BASE || defaultApi).replace(/\/$/, '');
const DOC_TYPES = ['national_id', 'proof_of_income', 'bank_statement', 'proof_of_address', 'employment_letter', 'collateral', 'other'];
const DOC_LABELS = { national_id: 'National ID', proof_of_income: 'Proof of income', bank_statement: 'Bank statement', proof_of_address: 'Proof of address', employment_letter: 'Employment letter', collateral: 'Collateral', other: 'Other' };
const S = {
    token: localStorage.getItem('token') || '',
    user: (() => { try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; } })()
};
const LIST_STATE = {};
const CUSTOMER_APPLICATION_STATUSES = [
    'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_DOCUMENTS_REQUIRED',
    'PENDING_APPROVAL', 'RETURNED_TO_OFFICER', 'APPROVED', 'REJECTED', 'ACTIVE', 'COMPLETED'
];
const CUSTOMER_APPLICATION_TRANSITIONS = {
    DRAFT: ['SUBMITTED'], SUBMITTED: ['UNDER_REVIEW'],
    UNDER_REVIEW: ['PENDING_APPROVAL', 'ADDITIONAL_DOCUMENTS_REQUIRED'],
    ADDITIONAL_DOCUMENTS_REQUIRED: ['UNDER_REVIEW'],
    PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'RETURNED_TO_OFFICER'],
    RETURNED_TO_OFFICER: ['UNDER_REVIEW', 'PENDING_APPROVAL'],
    APPROVED: ['ACTIVE'], ACTIVE: ['COMPLETED'], REJECTED: [], COMPLETED: [],
};
const CUSTOMER_APPLICATION_PAGE_SIZE = 8;
const CUSTOMER_APPLICATIONS = { items: [], loans: [], details: new Map(), filters: { search: '', product: '', status: '', sort: 'newest' }, page: 1, loaded: false, renderId: 0 };
const MENUS = {
    customer: [['Dashboard', 'dashboard'], ['Loan products', 'products'], ['My applications', 'applications'], ['My loans', 'loans'], ['Notifications', 'notifications']],
    loan_officer: [['Dashboard', 'dashboard'], ['Applications', 'applications'], ['Loans', 'loans']],
    admin: [['Dashboard', 'dashboard'], ['Applications', 'applications'], ['Agreements', 'agreements'], ['Repayments', 'repayments'], ['Products', 'products'], ['Users', 'users'], ['Reports', 'reports'], ['Notifications', 'notifications'], ['Settings', 'settings'], ['Audit logs', 'audit-logs']]
};
const pageDescriptions = {
    applications: 'Review applications, assign loan officers and record decisions',
    agreements: 'Review agreements and manage approved loan disbursements',
    repayments: 'Monitor scheduled installments and record received payments',
    products: 'Manage the loan products available to customers',
    users: 'Manage customer, officer and administrator accounts',
    reports: 'Analyze portfolio performance and export reports',
    notifications: 'Review notifications and send account announcements',
    settings: 'Manage loan policy and system-wide limits',
    'audit-logs': 'Review an auditable history of system activity',
    loans: 'Review loans assigned to your portfolio'
};
const ICON_PATHS = {
    dashboard: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="13.5" y="10.5" width="7" height="10" rx="1.5"/><rect x="3.5" y="12.5" width="7" height="8" rx="1.5"/>',
    applications: '<path d="M8 3.5h6l4.5 4.5v12a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6.5 20v-15A1.5 1.5 0 0 1 8 3.5Z"/><path d="M14 3.5V8h4.5M9.5 12h5M9.5 16h5"/>',
    products: '<path d="M20.5 13 13 20.5a2.1 2.1 0 0 1-3 0l-6.5-6.5v-10h10L20.5 10a2.1 2.1 0 0 1 0 3Z"/><circle cx="8.5" cy="8.5" r="1.2"/>',
    agreements: '<path d="M8 3.5h6l4.5 4.5v12a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6.5 20v-15A1.5 1.5 0 0 1 8 3.5Z"/><path d="M14 3.5V8h4.5M9 14l2.2 2.2L15.5 12"/>',
    repayments: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6.5L20 12M4 12l2 5.5A7 7 0 0 0 18.5 15"/>',
    users: '<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7" r="3.5"/><path d="M17 4a3.5 3.5 0 0 1 0 6.8M21 20v-1.5a4 4 0 0 0-3-3.87"/>',
    reports: '<path d="M4 20V11M10 20V5M16 20v-8M22 20H2"/>',
    notifications: '<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.2.9-1.2 2.1-1.4-.6a8 8 0 0 1-1.7 1l-.2 1.5h-2.4l-.3-1.5a8 8 0 0 1-1.8-1l-1.3.6-1.2-2.1 1.2-.9a7 7 0 0 1 0-2l-1.2-.9 1.2-2.1 1.4.6a8 8 0 0 1 1.7-1l.2-1.5h2.4l.3 1.5a8 8 0 0 1 1.8 1l1.3-.6 1.2 2.1-1.2.9a7 7 0 0 1-.1 1.9Z" transform="translate(-1 -1)"/>',
    'audit-logs': '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    loans: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M7 15h4M7 2v3M17 2v3"/>',
    logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    customers: '<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20"/><circle cx="9.5" cy="7" r="3.5"/><path d="M17 8h5M19.5 5.5v5"/>',
    approval: '<path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="9"/>',
    alert: '<path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v5M12 17h.01"/>',
    loan: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M7 15h4M8 2v3M16 2v3"/>'
};
function uiIcon(name) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.dashboard}</svg>`; }
const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(v || 0)) + ' USD';
const nice = s => String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const idOf = v => typeof v === 'object' ? (v?._id || '') : (v || '');
function toast(msg) { const el = $('#toast'); if (!el) return; el.textContent = msg; el.style.display = 'block'; clearTimeout(window.__toast); window.__toast = setTimeout(() => el.style.display = 'none', 4200); }
async function api(path, opts = {}) {
    const headers = { ...(S.token ? { Authorization: `Bearer ${S.token}` } : {}) };
    let body;
    if (opts.body instanceof FormData) body = opts.body;
    else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
    let res;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
        res = await fetch(API + path, { method: opts.method || 'GET', headers, body, signal: controller.signal });
    } catch (err) {
        if (err.name === 'AbortError') throw new Error('The server took too long to respond. Please try again.');
        throw new Error(`Cannot connect to the server at ${API}. Check that the backend is running and the API address is correct.`);
    } finally {
        clearTimeout(timeout);
    }
    const type = res.headers.get('content-type') || '';
    let out;
    try { out = type.includes('application/json') ? await res.json() : await res.text(); }
    catch { throw new Error('The server returned an invalid response. Please try again or contact support.'); }
    if (res.status === 401 && S.token) { logout(); throw new Error('Your session expired. Please sign in again.'); }
    if (!res.ok || out?.success === false) throw new Error(out?.message || out?.errors?.[0]?.msg || `Request failed (${res.status})`);
    if (out?.meta && Array.isArray(out.data)) return { items: out.data, meta: out.meta };
    return out?.data ?? out;
}
function setSession(data) { S.token = data.token; S.user = data.user; localStorage.setItem('token', S.token); localStorage.setItem('user', JSON.stringify(S.user)); }
function logout() {
    S.token = '';
    S.user = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    document.body.classList.remove('nav-open');
    history.replaceState(null, '', `${location.pathname}${location.search}`);
    authView();
    toast('You have signed out.');
}
function authView(register = false) {
    document.body.className = '';
    $('#app').innerHTML = `<main class="auth-page"><aside class="auth-visual" aria-label="Loan Bank financial services"><a class="auth-brand auth-brand-light" href="#" aria-label="Loan Bank home"><span class="logo">L</span><span>Loan Bank</span></a><div class="auth-visual-copy"><span class="visual-kicker">A CLEARER WAY TO MOVE FORWARD</span><h2>Good plans<br>start <em>here.</em></h2><p>Explore your options and take the next step with confidence.</p><div class="money-card"><div class="money-card-top"><span>LOAN BANK</span><span class="money-chip">$</span></div><div class="money-amount">Your goals.<br>Your pace.</div><div class="money-card-bottom"><span>Finance for what matters</span><span class="money-arrow">↗</span></div></div></div><small class="auth-visual-foot">A trusted partner for your next step.</small></aside><section class="auth-panel"><div class="auth"><div class="card auth-card"><a class="auth-brand auth-brand-mobile" href="#" aria-label="Loan Bank home"><span class="logo">L</span><span>Loan Bank</span></a><div class="auth-heading"><span class="eyebrow">${register ? 'GET STARTED' : 'YOUR FINANCIAL WORKSPACE'}</span><h1>${register ? 'Create your account' : 'Welcome back'}</h1><p class="mut">${register ? 'A few details are all it takes to get started.' : 'Sign in to pick up where you left off.'}</p></div><form id="authForm">${register ? '<label for="authName">Full name</label><input id="authName" name="name" required maxlength="100" autocomplete="name" placeholder="Your full name"><label for="authPhone">Phone <span class="optional-label">Optional</span></label><input id="authPhone" name="phone" type="tel" autocomplete="tel" placeholder="Your phone number">' : ''}<label for="authEmail">Email address</label><input id="authEmail" name="email" type="email" required autocomplete="email" placeholder="you@example.com"><label for="authPassword">Password</label><div class="password-field"><input id="authPassword" name="password" type="password" minlength="${register ? 8 : 1}" required autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="${register ? 'At least 8 characters' : 'Enter your password'}"><button type="button" class="password-toggle" aria-label="Show password">Show</button></div><p id="authError" class="auth-error" role="alert"></p><button id="authSubmit" type="submit" class="full">${register ? 'Create account' : 'Sign in'}<span aria-hidden="true">→</span></button></form><button id="authSwitch" class="auth-switch">${register ? 'Already have an account? <strong>Sign in</strong>' : 'New to Loan Bank? <strong>Create an account</strong>'}</button><p class="auth-footnote"><span aria-hidden="true">▣</span> Your information is protected and secure</p></div><p class="auth-copyright">Loan Bank <span>·</span> Your plans, moving forward.</p></div></section></main><div id="authLoading" class="auth-loading" role="status" aria-live="polite" hidden><span class="loading-spinner"></span><strong>${register ? 'Creating your account' : 'Signing you in'}</strong><span>${register ? 'Please wait while we set up your account.' : 'Please wait while we securely verify your details.'}</span></div>`;
    $('#authSwitch').onclick = () => authView(!register);
    $('.password-toggle').onclick = e => { const input = $('#authPassword'); const show = input.type === 'password'; input.type = show ? 'text' : 'password'; e.currentTarget.textContent = show ? 'Hide' : 'Show'; e.currentTarget.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} password`); };
    $('#authForm').onsubmit = async e => { e.preventDefault(); const b = $('#authSubmit'); b.disabled = true; $('#authSwitch').disabled = true; $('#authLoading').hidden = false; $('#authError').textContent = ''; try { const f = Object.fromEntries(new FormData(e.target)); const data = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body: f }); if (register) { authView(false); toast('Account created. Please sign in.'); return; } if (!data.token || !data.user || !MENUS[data.user.role]) throw new Error('The login response does not contain a supported user role.'); setSession(data); location.hash = '#dashboard'; render(); } catch (err) { $('#authLoading').hidden = true; $('#authError').textContent = err.message; b.disabled = false; $('#authSwitch').disabled = false; } };
}
function shell(page) {
    document.body.className = S.user.role;
    const menu = MENUS[S.user.role] || [];
    const navLinks = menu.map(([label, path]) => `<a href="#${path}" class="${path === page ? 'on' : ''}"><span class="nav-icon">${uiIcon(path)}</span>${label}</a>`).join('');
    const avatar = esc((S.user.name || 'U').slice(0, 1).toUpperCase());
    $('#app').innerHTML = `<div class="shell"><aside class="sidebar"><div class="brand"><span class="logo">L</span><span>Loan Bank<small>FINANCIAL WORKSPACE</small></span></div><div class="nav-caption">WORKSPACE</div><div class="navlinks">${navLinks}</div><div class="sidebar-bottom"><div class="sidebar-user"><span class="av">${avatar}</span><div><strong>${esc(S.user.name || 'User')}</strong><small>${esc(nice(S.user.role))}</small></div></div><a href="#" class="out" id="logoutBtn"><span class="nav-icon">${uiIcon('logout')}</span>Sign out</a></div></aside><div class="col"><header class="top"><button class="mobile-menu" id="mobileMenu" aria-label="Toggle navigation">${uiIcon('menu')}</button><div class="top-title">${esc(nice(page))}</div><div class="top-user"><span class="top-greeting">Signed in as</span><strong>${esc(S.user.name || 'User')}</strong><span class="chip">${esc(nice(S.user.role))}</span><span class="av">${avatar}</span><button type="button" class="ghost top-signout" id="topLogoutBtn" style="padding:.4rem .6rem;font-size:.75rem;white-space:nowrap">Sign out</button></div></header><main id="page"><div class="loading">Loading...</div></main></div><button class="sidebar-scrim" id="sidebarScrim" aria-label="Close navigation"></button></div>`;
    $('#logoutBtn').onclick = e => { e.preventDefault(); logout(); };
    $('#topLogoutBtn').onclick = logout;
    $('#mobileMenu').onclick = () => document.body.classList.toggle('nav-open');
    $('#sidebarScrim').onclick = () => document.body.classList.remove('nav-open');
    document.querySelectorAll('.navlinks a').forEach(a => a.addEventListener('click', () => document.body.classList.remove('nav-open')));
}async function render() {
    if (!S.token || !S.user || !MENUS[S.user.role]) { authView(); return; }
    const page = location.hash.slice(1) || 'dashboard';
    if (!MENUS[S.user.role].some(x => x[1] === page)) { location.hash = '#dashboard'; return; }
    shell(page); await loadPage(page);
}
window.addEventListener('hashchange', render);
async function loadPage(page) {
    const root = $('#page'); if (!root) return; root.innerHTML = '<div class="loading">Loading…</div>';
    try {
        if (S.user.role === 'customer') return await customerPage(page);
        if (S.user.role === 'loan_officer') return await staffPage(page, 'officer');
        return await staffPage(page, 'admin');
    } catch (e) { root.innerHTML = `<section class="card error"><h2>Could not load this page</h2><p>${esc(e.message)}</p><button id="retry">Try again</button></section>`; $('#retry').onclick = () => loadPage(page); }
}
function pageHead(title, sub = '', action = '') { return `<div class="page-heading"><div><p class="eyebrow">${esc(nice(S.user.role))}</p><h1>${esc(title)}</h1><p class="mut">${esc(sub)}</p></div>${action}</div>`; }
function metric(label, value, desc = '') { return `<article class="card metric-card"><p class="mut">${esc(label)}</p><strong>${esc(value)}</strong>${desc ? `<small class="mut">${esc(desc)}</small>` : ''}</article>`; }
function statusTag(s) { const tagClass = String(s || '').toLowerCase().replace(/\s+/g, '_'); return `<span class="tag ${esc(tagClass)}">${esc(nice(s || 'Unknown'))}</span>`; }
function table(rows, fields, actionPage = "") {
    if (!rows?.length) return '<div class="empty-state"><h3>No records yet</h3><p class="mut">When records are available, they will appear here.</p></div>';
    return `<div class="table-tools"><label class="table-search"><span aria-hidden="true">Search</span><input type="search" data-table-search placeholder="Search these records" aria-label="Search table"></label><span class="table-count">${rows.length} ${rows.length === 1 ? 'record' : 'records'}</span></div><div class="table-wrap"><table><thead><tr>${fields.map(([k]) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${fields.map(([, key]) => { let v = key.split('.').reduce((a, k) => a?.[k], r); if (key === '_adminAction') return `<td>${adminActionMarkup(r, actionPage)}</td>`; if (key === 'isActive') return `<td>${v ? statusTag('Active') : statusTag('Inactive')}</td>`; if (key === 'isRead') return `<td>${statusTag(v ? 'Read' : 'Unread')}</td>`; if (key === 'status') return `<td>${statusTag(v)}</td>`; if (v && typeof v === 'object') v = v.name || v.fullName || v.applicationNumber || v.loanNumber || ''; if (/Amount|Balance|principal|Paid|Income/i.test(key) && v !== undefined && v !== null) v = money(v); if (/At$|Date$|dueDate|createdAt|submittedAt/i.test(key) && v) v = new Date(v).toLocaleDateString(); return `<td>${esc(v ?? '—')}</td>`; }).join('')}</tr>`).join('')}</tbody></table><p class="table-no-results" hidden>No matching records. Try a different search.</p></div>`;
}
document.addEventListener('input', e => {
    if (!e.target.matches('[data-table-search]')) return;
    const wrap = e.target.closest('.data-section, .card, #page');
    const tableWrap = wrap?.querySelector('.table-wrap'); if (!tableWrap) return;
    const query = e.target.value.trim().toLowerCase(); let shown = 0;
    tableWrap.querySelectorAll('tbody tr').forEach(row => { row.hidden = !row.textContent.toLowerCase().includes(query); if (!row.hidden) shown++; });
    const count = wrap.querySelector('.table-count'); if (count) count.textContent = `${shown} ${shown === 1 ? 'record' : 'records'}`;
    const empty = tableWrap.querySelector('.table-no-results'); if (empty) empty.hidden = shown > 0;
});
function trendChart(points = [], title = 'Activity trend') {
    if (!points.length) return '';
    const max = Math.max(...points.map(p => Number(p.amount ?? p.count) || 0), 1);
    return `<section class="card trend-card"><div class="section-heading"><div><p class="eyebrow">PERFORMANCE</p><h2>${esc(title)}</h2></div><span class="mut small">Last ${points.length} months</span></div><div class="trend-bars" role="img" aria-label="${esc(title)} over the last ${points.length} months">${points.map(p => { const value = Number(p.amount ?? p.count) || 0; return `<div class="trend-point" title="${esc(p.month)}: ${money(value)}"><div class="trend-track"><span style="height:${Math.max(4, value / max * 100)}%"></span></div><small>${esc(p.month?.slice(5) || '')}</small></div>`; }).join('')}</div></section>`;
}
async function customerApplicationsPage(root) {
    const state = CUSTOMER_APPLICATIONS;
    state.loaded = false;
    state.details.clear();
    root.innerHTML = pageHead('My applications', 'Review your loan applications, documents, and decisions', '<a class="button-link" href="#products">Apply for a loan</a>') +
        `<section class="card application-filters"><label>Search by application number<input id="applicationSearch" type="search" placeholder="Search application number" value="${esc(state.filters.search)}"></label><label>Loan product<select id="applicationProduct"><option value="">All products</option></select></label><label>Status<select id="applicationStatus"><option value="">All statuses</option>${CUSTOMER_APPLICATION_STATUSES.map(status => `<option value="${status}" ${state.filters.status === status ? 'selected' : ''}>${esc(nice(status))}</option>`).join('')}</select></label><label>Sort<select id="applicationSort"><option value="newest" ${state.filters.sort === 'newest' ? 'selected' : ''}>Newest first</option><option value="oldest" ${state.filters.sort === 'oldest' ? 'selected' : ''}>Oldest first</option></select></label></section><div id="applicationResults" aria-live="polite"><div class="loading">Loading your applications...</div></div>`;
    const productSelect = $('#applicationProduct');
    try {
        if (!state.loaded) {
            const first = await api('/applications?page=1&limit=100&sort=-createdAt');
            state.items = [...(first.items || [])];
            const pages = first.meta?.pages || 1;
            for (let page = 2; page <= pages; page++) {
                const next = await api(`/applications?page=${page}&limit=100&sort=-createdAt`);
                state.items.push(...(next.items || []));
            }
            try {
                const loanData = await api('/loans?limit=100');
                state.loans = loanData.items || [];
            } catch { state.loans = []; }
            state.loaded = true;
        }
        const products = new Map();
        state.items.forEach(app => { if (app.product?._id && app.product?.name) products.set(String(app.product._id), app.product.name); });
        productSelect.innerHTML = '<option value="">All products</option>' + [...products].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => `<option value="${esc(id)}" ${state.filters.product === String(id) ? 'selected' : ''}>${esc(name)}</option>`).join('');
        $('#applicationSearch').oninput = e => { state.filters.search = e.target.value; state.page = 1; renderCustomerApplicationResults(); };
        productSelect.onchange = e => { state.filters.product = e.target.value; state.page = 1; renderCustomerApplicationResults(); };
        $('#applicationStatus').onchange = e => { state.filters.status = e.target.value; state.page = 1; renderCustomerApplicationResults(); };
        $('#applicationSort').onchange = e => { state.filters.sort = e.target.value; state.page = 1; renderCustomerApplicationResults(); };
        await renderCustomerApplicationResults();
    } catch (error) {
        root.querySelector('#applicationResults').innerHTML = `<section class="card error"><h2>Could not load your applications</h2><p>${esc(error.message)}</p><button id="retryApplications">Try again</button></section>`;
        root.querySelector('#retryApplications').onclick = () => { state.loaded = false; state.details.clear(); customerApplicationsPage(root); };
    }
}
async function renderCustomerApplicationResults() {
    const root = $('#applicationResults');
    if (!root) return;
    const state = CUSTOMER_APPLICATIONS;
    const thisRender = ++state.renderId;
    const query = state.filters.search.trim().toLowerCase();
    let rows = state.items.filter(app => {
        const number = String(app.applicationNumber || '').toLowerCase();
        const statusMatches = !state.filters.status || app.status === state.filters.status;
        const productMatches = !state.filters.product || String(idOf(app.product)) === state.filters.product;
        const searchMatches = !query || number.includes(query);
        return statusMatches && productMatches && searchMatches;
    });
    rows.sort((a, b) => {
        const delta = new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        return state.filters.sort === 'oldest' ? delta : -delta;
    });
    const pages = Math.max(1, Math.ceil(rows.length / CUSTOMER_APPLICATION_PAGE_SIZE));
    state.page = Math.min(state.page, pages);
    const visible = rows.slice((state.page - 1) * CUSTOMER_APPLICATION_PAGE_SIZE, state.page * CUSTOMER_APPLICATION_PAGE_SIZE);
    root.innerHTML = `<p class="mut small application-result-count">${rows.length} ${rows.length === 1 ? 'application' : 'applications'}</p>${visible.length ? '<div class="application-list" id="applicationCards"></div>' : '<section class="card empty-state"><h2>No matching applications</h2><p>Try changing your search or filters, or start a new application.</p></section>'}<div class="application-pagination">${rows.length ? `<button type="button" class="ghost" id="applicationPrev" ${state.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${state.page} of ${pages}</span><button type="button" class="ghost" id="applicationNext" ${state.page >= pages ? 'disabled' : ''}>Next</button>` : ''}</div>`;
    $('#applicationPrev')?.addEventListener('click', () => { state.page--; renderCustomerApplicationResults(); });
    $('#applicationNext')?.addEventListener('click', () => { state.page++; renderCustomerApplicationResults(); });
    if (!visible.length) return;
    $('#applicationCards').innerHTML = visible.map(app => applicationCard(app, state.details.get(String(app._id)))).join('');
    const missingDetails = visible.filter(app => !state.details.has(String(app._id)));
    await Promise.all(missingDetails.map(async app => {
        try { state.details.set(String(app._id), await api(`/applications/${app._id}`)); }
        catch (error) { state.details.set(String(app._id), { __error: error.message }); }
    }));
    if (thisRender !== state.renderId) return;
    $('#applicationCards').innerHTML = visible.map(app => applicationCard(app, state.details.get(String(app._id)))).join('');
    bindCustomerApplicationActions(root);
}
function documentDisplayStatuses(documents, type) {
    const matches = documents.filter(doc => doc.type === type);
    if (!matches.length) return ['Missing'];
    if (matches.some(doc => doc.status === 'verified')) return ['Uploaded', 'Verified'];
    if (matches.some(doc => doc.status === 'rejected')) return ['Uploaded', 'Rejected'];
    if (matches.some(doc => doc.status === 'pending')) return ['Uploaded', 'Pending Verification'];
    return ['Uploaded'];
}
function applicationTimelineEvents(app, documents = []) {
    const statusEvents = (app.statusHistory || []).map(item => ({
        kind: 'status', status: item.status, title: nice(item.status), note: item.note || '', at: item.at ? new Date(item.at) : null,
    }));
    const documentEvents = documents.flatMap(doc => {
        const events = [];
        if (doc.createdAt) events.push({ kind: 'document', title: `Document uploaded · ${nice(doc.type)}`, note: doc.originalName || '', at: new Date(doc.createdAt) });
        if (doc.verifiedAt && ['verified', 'rejected'].includes(doc.status)) {
            events.push({ kind: 'document', title: `Document ${doc.status} · ${nice(doc.type)}`, note: doc.remarks || '', at: new Date(doc.verifiedAt) });
        }
        return events;
    });
    const events = [...statusEvents, ...documentEvents].sort((a, b) => (a.at?.getTime() || 0) - (b.at?.getTime() || 0));
    const currentStatusEvent = [...events].reverse().find(event => event.kind === 'status' && event.status === app.status);
    return events.map(event => ({ ...event, isCurrent: event === currentStatusEvent }));
}
function applicationTimelineMarkup(app, documents = []) {
    const events = applicationTimelineEvents(app, documents);
    if (!events.length) return '<p class="mut small">No status history has been recorded for this application yet.</p>';
    const timeline = events.map(event => `<li class="timeline-event ${event.isCurrent ? 'current' : 'complete'}"><span class="timeline-marker" aria-hidden="true"></span><div class="timeline-content"><div class="timeline-title-row"><strong>${esc(event.title)}</strong>${event.isCurrent ? '<span class="timeline-current-label">Current</span>' : ''}</div>${event.note ? `<p>${esc(event.note)}</p>` : ''}<small class="mut">${event.at && !Number.isNaN(event.at.getTime()) ? esc(event.at.toLocaleString()) : 'Date not recorded'}</small></div></li>`).join('');
    const upcoming = CUSTOMER_APPLICATION_TRANSITIONS[app.status] || [];
    const nextSteps = upcoming.length ? `<div class="timeline-next"><strong>Possible next steps</strong><div>${upcoming.map(status => statusTag(status)).join(' ')}</div><small class="mut">These are allowed next statuses. No date is recorded until the backend records a change.</small></div>` : '';
    return `<ol class="application-timeline">${timeline}</ol>${nextSteps}`;
}
function applicationInfoCard(title, fields) {
    return `<section class="card application-info-card"><h2>${esc(title)}</h2><div class="application-info-grid">${fields.map(([label, value]) => `<div><small>${esc(label)}</small><strong>${esc(value === undefined || value === null || value === '' ? 'Not provided' : value)}</strong></div>`).join('')}</div></section>`;
}
function applicationCard(app, details) {
    const id = esc(app._id);
    const productName = app.product?.name || 'Loan product';
    const detailDocs = details && !details.__error ? details.documents || [] : [];
    const required = details && !details.__error ? details.product?.requiredDocuments || [] : [];
    const docsMarkup = !details
        ? `<p class="mut small">Loading document status...</p>`
        : details.__error
            ? `<p class="mut small">Document status is unavailable. Open details to retry.</p>`
            : required.length
                ? `<div class="application-documents"><strong>Required documents</strong><div class="application-doc-list">${required.map(type => {
                const matches = detailDocs.filter(doc => doc.type === type);
                const states = documentDisplayStatuses(matches, type);
                return `<span class="application-doc-item"><span>${esc(DOC_LABELS[type] || nice(type))}</span><span class="document-status-tags">${states.map(statusTag).join('')}</span></span>`;
                }).join('')}</div>${required.some(type => !detailDocs.some(doc => doc.type === type)) && ['DRAFT', 'ADDITIONAL_DOCUMENTS_REQUIRED'].includes(app.status) ? `<p class="application-doc-warning">Missing required documents: ${required.filter(type => !detailDocs.some(doc => doc.type === type)).map(type => esc(DOC_LABELS[type] || nice(type))).join(', ')}</p>` : ''}</div>`
                : `<p class="mut small">No required documents specified for this product.</p>`;
    const baseActions = `<button type="button" class="ghost" data-app-action="details" data-id="${id}">View details</button>`;
    let actions = baseActions;
    if (app.status === 'DRAFT') actions += `<button type="button" data-app-action="continue" data-id="${id}">Continue application</button><button type="button" class="ghost" data-app-action="upload" data-id="${id}">Upload documents &amp; submit</button><button type="button" class="ghost" data-app-action="edit" data-id="${id}">Edit draft</button><button type="button" class="danger-action-button" data-app-action="delete" data-id="${id}">Delete</button>`;
    else if (app.status === 'ADDITIONAL_DOCUMENTS_REQUIRED') actions += `<button type="button" data-app-action="upload" data-id="${id}">Upload additional documents</button><button type="button" class="ghost" data-app-action="resubmit" data-id="${id}">Resubmit documents</button>`;
    else if (['SUBMITTED', 'UNDER_REVIEW', 'PENDING_APPROVAL', 'RETURNED_TO_OFFICER'].includes(app.status)) actions += `<button type="button" class="ghost" data-app-action="track" data-id="${id}">Track application status</button>`;
    const loan = stateLoanForApplication(app._id);
    if (['APPROVED', 'ACTIVE', 'COMPLETED'].includes(app.status) && loan) actions += `<button type="button" class="ghost" data-app-action="loan" data-id="${esc(loan._id)}">View loan information</button>`;
    if (app.status === 'REJECTED' && details?.decision?.rejectionReason) actions += `<button type="button" class="ghost" data-app-action="reason" data-id="${id}">View rejection reason</button>`;
    return `<article class="card app-card"><div class="section-heading"><div><p class="eyebrow">${app.applicationNumber ? 'APPLICATION' : 'DRAFT'}</p><h3>${esc(app.applicationNumber || 'Draft application')}</h3><p class="mut">${esc(productName)}</p></div>${statusTag(app.status)}</div><div class="application-card-meta"><div><small>Requested amount</small><strong>${money(app.requestedAmount)}</strong></div><div><small>Loan term</small><strong>${esc(app.termMonths)} months</strong></div><div><small>Created</small><strong>${formatApplicationDate(app.createdAt)}</strong></div><div><small>Last updated</small><strong>${formatApplicationDate(app.updatedAt)}</strong></div></div>${docsMarkup}${app.status === 'REJECTED' && details?.decision?.rejectionReason ? `<p class="application-rejection"><strong>Rejection reason:</strong> ${esc(details.decision.rejectionReason)}</p>` : ''}<div class="actions application-card-actions">${actions}</div></article>`;
}
function formatApplicationDate(value) { return value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'; }
function stateLoanForApplication(applicationId) { return CUSTOMER_APPLICATIONS.loans.find(loan => String(idOf(loan.application)) === String(applicationId)); }
function bindCustomerApplicationActions(root) {
    root.querySelectorAll('[data-app-action]').forEach(button => button.onclick = async () => {
        const { appAction, id } = button.dataset;
        if (appAction === 'details' || appAction === 'reason') return applicationDetail(id);
        if (appAction === 'track') return applicationDetail(id, false, true);
        if (appAction === 'continue') return applicationDetail(id, true);
        if (appAction === 'edit') return editApplicationForm(id);
        if (appAction === 'upload') return applicationDetail(id, true);
        if (appAction === 'loan') return loanDetail(id);
        if (appAction === 'delete') {
            if (!confirm('Delete this draft application and its uploaded documents? This cannot be undone.')) return;
            button.disabled = true;
            try {
                await api(`/applications/${id}`, { method: 'DELETE' });
                toast('Draft application deleted.');
                CUSTOMER_APPLICATIONS.loaded = false;
                CUSTOMER_APPLICATIONS.details.clear();
                await customerApplicationsPage($('#page'));
            } catch (error) { toast(error.message); button.disabled = false; }
        }
        if (appAction === 'resubmit') {
            if (!confirm('Resubmit this application with the additional documents you uploaded?')) return;
            button.disabled = true;
            try {
                await api(`/applications/${id}/resubmit-documents`, { method: 'POST', body: {} });
                toast('Additional documents resubmitted.');
                CUSTOMER_APPLICATIONS.loaded = false;
                await customerApplicationsPage($('#page'));
            } catch (error) { toast(error.message); button.disabled = false; }
        }
    });
}
async function customerPage(page) {
    const root = $('#page');
    if (page === 'dashboard') {
        const [summary, apps, loans, products] = await Promise.all([api('/applications/summary'), api('/applications?limit=5'), api('/loans?limit=5'), api('/products')]);
        const appRows = Array.isArray(apps) ? apps : (apps.items || apps.applications || []);
        const by = summary.byStatus || {};
        const loanRows = Array.isArray(loans) ? loans : (loans.items || []);
        const outstanding = loanRows.reduce((total, loan) => total + Number(loan.outstandingBalance || 0), 0);
        const nextInstallment = loanRows.flatMap(loan => (loan.repayments || []).map(r => ({ ...r, loanNumber: loan.loanNumber }))).filter(r => !['PAID', 'COMPLETED'].includes(r.status)).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0];
        root.innerHTML = pageHead('Customer dashboard', 'Overview of your loan applications and active loans') +
            `<div class="metric-grid">${metric('Total applications', summary.total || 0, 'Across all application stages')}${metric('In review', (by.UNDER_REVIEW || 0) + (by.PENDING_APPROVAL || 0), 'Being assessed by our team')}${metric('Active loans', loanRows.filter(l => l.status === 'ACTIVE').length, 'Currently in repayment')}${metric('Outstanding balance', money(outstanding), 'Across your loan accounts')}</div>
   ${nextInstallment ? `<section class="next-payment"><span class="next-payment-icon">R</span><div><small>NEXT REPAYMENT · ${esc(nextInstallment.loanNumber || 'Loan')}</small><strong>${money(nextInstallment.amountDue)}</strong><span class="mut">Due ${new Date(nextInstallment.dueDate).toLocaleDateString()}</span></div></section>` : ''}
   <div class="application-progress"><span class="eyebrow">APPLICATION OVERVIEW</span><div class="progress-steps">${[['Submitted', (by.SUBMITTED || 0) + (by.UNDER_REVIEW || 0) + (by.PENDING_APPROVAL || 0)], ['In assessment', (by.UNDER_REVIEW || 0) + (by.PENDING_APPROVAL || 0)], ['Approved', by.APPROVED || 0]].map(([label, count], i) => `<div class="progress-step ${count ? 'complete' : ''}"><span>${count || i + 1}</span><div><strong>${label}</strong><small>${count} ${count === 1 ? 'application' : 'applications'}</small></div></div>`).join('')}</div></div>
   <section class="card data-section"><div class="section-heading"><h2>Recent applications</h2><a href="#applications">View all</a></div>${table(appRows, [['Application no.', 'applicationNumber'], ['Product', 'product'], ['Requested amount', 'requestedAmount'], ['Status', 'status'], ['Submitted', 'submittedAt']])}</section>
   <section class="card data-section"><div class="section-heading"><h2>Available loan products</h2><a href="#products">Explore products</a></div>${productCards((Array.isArray(products) ? products : products.items || []).slice(0, 3))}</section>`;
    } else if (page === 'products') {
        const data = await api('/products'); const rows = Array.isArray(data) ? data : (data.items || data.products || []);
        root.innerHTML = pageHead('Loan products', 'Choose a product to start a loan application') + productCards(rows);
        root.querySelectorAll('[data-apply]').forEach(b => b.onclick = () => applicationForm(b.dataset.apply));
    } else if (page === 'applications') {
        await customerApplicationsPage(root);
    } else if (page === 'loans') {
        const data = await api('/loans'); const rows = Array.isArray(data) ? data : (data.items || []);
        root.innerHTML = pageHead('My loans', 'View agreements, balances and repayment progress') + (rows.length ? `<div class="application-list">${rows.map(l => `<article class="card app-card"><div class="section-heading"><h3>${esc(l.loanNumber)}</h3>${statusTag(l.status)}</div><div class="detail-grid"><div><small>Principal</small><strong>${money(l.principal)}</strong></div><div><small>Outstanding</small><strong>${money(l.outstandingBalance)}</strong></div><div><small>Monthly installment</small><strong>${money(l.monthlyInstallment)}</strong></div></div>${l.progress ? `<p class="mut">${l.progress.paidInstallments || 0} of ${l.progress.totalInstallments || 0} installments paid</p>` : ''}<button class="ghost" data-loan="${esc(l._id)}">View loan details</button></article>`).join('')}</div>` : '<div class="card empty-state"><h2>No active loans yet</h2><p>Approved applications will appear here as loan agreements.</p></div>');
        root.querySelectorAll('[data-loan]').forEach(b => b.onclick = () => loanDetail(b.dataset.loan));
    } else if (page === 'notifications') {
        const data = await api('/notifications'); const rows = Array.isArray(data) ? data : (data.items || []);
        root.innerHTML = pageHead('Notifications', 'Updates about your applications and repayments') + (rows.length ? rows.map(n => `<article class="card notification"><strong>${esc(n.title)}</strong><p>${esc(n.message)}</p><small class="mut">${n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}</small></article>`).join('') : '<div class="card empty-state">You have no notifications.</div>');
    }
}
function adminMetric(label, value, note, iconName, tone = 'blue') {
    return `<article class="card admin-metric ${tone}"><div class="admin-metric-top"><span>${esc(label)}</span><span class="admin-metric-icon">${uiIcon(iconName)}</span></div><strong>${esc(value)}</strong><small>${esc(note)}</small></article>`;
}
function applicationStatusChart(byStatus = {}) {
    const entries = Object.entries(byStatus).filter(([, count]) => Number(count) > 0).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, count]) => sum + Number(count), 0);
    if (!total) return `<section class="card status-chart"><div class="section-heading"><div><p class="eyebrow">PIPELINE</p><h2>Application status</h2></div><span class="mut small">${total} applications</span></div><p class="mut small">No submitted applications yet.</p></section>`;
    return `<section class="card status-chart"><div class="section-heading"><div><p class="eyebrow">PIPELINE</p><h2>Application status</h2></div><span class="mut small">${total} applications</span></div><div class="status-bars">${entries.map(([status, count]) => `<div class="status-bar-row"><div><span>${esc(nice(status))}</span><strong>${Number(count)}</strong></div><div class="status-bar-track"><span class="${esc(status.toLowerCase())}" style="width:${Math.max(3, Number(count) / total * 100)}%"></span></div></div>`).join('')}</div></section>`;
}
function productCards(rows) { if (!rows.length) return '<div class="card empty-state">No active loan products are available right now.</div>'; return `<div class="product-grid">${rows.map(p => `<article class="card product-card"><span class="tag">${esc(nice(p.type))}</span><h2>${esc(p.name)}</h2><p class="mut">${esc(p.description || 'Flexible financing to support your plans.')}</p><div class="detail-grid"><div><small>Loan range</small><strong>${money(p.minAmount)} – ${money(p.maxAmount)}</strong></div><div><small>Interest rate</small><strong>${esc(p.interestRate)}% / year</strong></div><div><small>Term</small><strong>${esc(p.minTermMonths)}–${esc(p.maxTermMonths)} months</strong></div></div><button data-apply="${esc(p._id)}" class="full">Apply for this loan</button></article>`).join('')}</div>`; }
async function applicationForm(productId) {
    try {
        const p = await api('/products/' + productId); const root = $('#page'); root.innerHTML = pageHead('Apply for ' + p.name, 'Complete the information below. Your application is saved as a draft first.') +
            `<form id="loanForm" class="card form-card"><input type="hidden" name="productId" value="${esc(p._id)}"><h2>Loan details</h2><div class="form-grid"><label>Requested amount (${esc('USD')})<input name="requestedAmount" type="number" min="${p.minAmount}" max="${p.maxAmount}" step="0.01" required></label><label>Loan term (months)<input name="termMonths" type="number" min="${p.minTermMonths}" max="${p.maxTermMonths}" required></label><label class="wide">Purpose<textarea name="purpose" maxlength="500" required placeholder="Explain how you plan to use the loan"></textarea></label></div><h2>Personal information</h2><div class="form-grid"><label>Full name<input name="fullName" required value="${esc(S.user.name || '')}"></label><label>Date of birth<input name="dateOfBirth" type="date" required></label><label>Gender<select name="gender"><option value="">Select</option><option>male</option><option>female</option><option>other</option></select></label><label>Marital status<select name="maritalStatus"><option value="">Select</option><option>single</option><option>married</option><option>divorced</option><option>widowed</option></select></label><label>National ID<input name="nationalId" required></label><label>Phone<input name="phone" value="${esc(S.user.phone || '')}"></label><label>Street<input name="street"></label><label>City<input name="city" required></label><label>Province<input name="province"></label><label>Country<input name="country" value="Cambodia"></label></div><h2>Employment and income</h2><div class="form-grid"><label>Employment status<select name="employmentStatus" required><option value="">Select</option><option value="employed">Employed</option><option value="self_employed">Self-employed</option><option value="business_owner">Business owner</option><option value="unemployed">Unemployed</option><option value="retired">Retired</option></select></label><label>Employer<input name="employer"></label><label>Position<input name="position"></label><label>Years employed<input name="yearsEmployed" type="number" min="0" step="0.1" value="0"></label><label>Monthly income<input name="monthlyIncome" type="number" min="0" step="0.01" required></label><label>Monthly expenses<input name="monthlyExpenses" type="number" min="0" step="0.01" value="0"></label><label>Existing debts<input name="existingDebts" type="number" min="0" step="0.01" value="0"></label></div><p class="mut small">Required documents for this product: ${(p.requiredDocuments || []).map(x => esc(DOC_LABELS[x] || x)).join(', ') || 'None specified'}.</p><div class="actions"><button type="submit">Create application draft</button><button type="button" class="ghost" id="cancelLoan">Cancel</button></div></form>`;
        $('#cancelLoan').onclick = () => location.hash = '#products';
        $('#loanForm').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const body = { productId: p._id, requestedAmount: Number(f.requestedAmount), termMonths: Number(f.termMonths), purpose: f.purpose, personalInfo: { fullName: f.fullName, dateOfBirth: f.dateOfBirth, gender: f.gender || undefined, maritalStatus: f.maritalStatus || undefined, nationalId: f.nationalId, phone: f.phone, address: { street: f.street, city: f.city, province: f.province, country: f.country } }, employmentInfo: { status: f.employmentStatus, employer: f.employer, position: f.position, yearsEmployed: Number(f.yearsEmployed || 0), monthlyIncome: Number(f.monthlyIncome), monthlyExpenses: Number(f.monthlyExpenses || 0), existingDebts: Number(f.existingDebts || 0) } }; try { const a = await api('/applications', { method: 'POST', body }); toast('Draft application created. Upload the required documents to submit it.'); await applicationDetail(a._id, true); } catch (err) { toast(err.message); } };
    } catch (e) { toast(e.message); }
}
async function editApplicationForm(id) {
    try {
        const app = await api(`/applications/${id}`);
        if (app.status !== 'DRAFT') { toast('Only draft applications can be edited.'); return applicationDetail(id); }
        const p = app.personalInfo || {};
        const address = p.address || {};
        const employment = app.employmentInfo || {};
        const dateOfBirth = p.dateOfBirth ? new Date(p.dateOfBirth).toISOString().slice(0, 10) : '';
        const option = (value, selected, label = value) => `<option value="${esc(value)}" ${selected === value ? 'selected' : ''}>${esc(label)}</option>`;
        const root = $('#page');
        root.innerHTML = pageHead('Edit draft application', `Update saved information for ${esc(app.product?.name || 'this loan product')}`) +
            `<form id="editApplicationForm" class="card form-card"><h2>Loan details</h2><div class="form-grid"><label>Requested amount<input name="requestedAmount" type="number" min="1" step="0.01" required value="${esc(app.requestedAmount)}"></label><label>Loan term (months)<input name="termMonths" type="number" min="1" step="1" required value="${esc(app.termMonths)}"></label><label class="wide">Purpose<textarea name="purpose" maxlength="500">${esc(app.purpose || '')}</textarea></label></div><h2>Personal information</h2><div class="form-grid"><label>Full name<input name="fullName" required value="${esc(p.fullName || '')}"></label><label>Date of birth<input name="dateOfBirth" type="date" value="${esc(dateOfBirth)}"></label><label>Gender<select name="gender">${option('', p.gender || '', 'Select')}${option('male', p.gender)}${option('female', p.gender)}${option('other', p.gender)}</select></label><label>Marital status<select name="maritalStatus">${option('', p.maritalStatus || '', 'Select')}${option('single', p.maritalStatus)}${option('married', p.maritalStatus)}${option('divorced', p.maritalStatus)}${option('widowed', p.maritalStatus)}</select></label><label>National ID<input name="nationalId" value="${esc(p.nationalId || '')}"></label><label>Phone<input name="phone" value="${esc(p.phone || '')}"></label><label>Street<input name="street" value="${esc(address.street || '')}"></label><label>City<input name="city" value="${esc(address.city || '')}"></label><label>Province<input name="province" value="${esc(address.province || '')}"></label><label>Country<input name="country" value="${esc(address.country || '')}"></label></div><h2>Employment and income</h2><div class="form-grid"><label>Employment status<select name="employmentStatus">${option('', employment.status || '', 'Select')}${option('employed', employment.status, 'Employed')}${option('self_employed', employment.status, 'Self-employed')}${option('business_owner', employment.status, 'Business owner')}${option('unemployed', employment.status, 'Unemployed')}${option('retired', employment.status, 'Retired')}</select></label><label>Employer<input name="employer" value="${esc(employment.employer || '')}"></label><label>Position<input name="position" value="${esc(employment.position || '')}"></label><label>Years employed<input name="yearsEmployed" type="number" min="0" step="0.1" value="${esc(employment.yearsEmployed ?? '')}"></label><label>Monthly income<input name="monthlyIncome" type="number" min="0" step="0.01" value="${esc(employment.monthlyIncome ?? '')}"></label><label>Monthly expenses<input name="monthlyExpenses" type="number" min="0" step="0.01" value="${esc(employment.monthlyExpenses ?? '')}"></label><label>Existing debts<input name="existingDebts" type="number" min="0" step="0.01" value="${esc(employment.existingDebts ?? '')}"></label></div><div class="actions"><button type="submit">Save draft</button><button type="button" class="ghost" id="cancelEditApplication">Cancel</button></div></form>`;
        $('#cancelEditApplication').onclick = () => applicationDetail(id);
        $('#editApplicationForm').onsubmit = async event => {
            event.preventDefault();
            const submit = event.submitter;
            submit.disabled = true;
            const form = Object.fromEntries(new FormData(event.currentTarget));
            const body = {
                requestedAmount: Number(form.requestedAmount), termMonths: Number(form.termMonths), purpose: form.purpose,
                personalInfo: { fullName: form.fullName, dateOfBirth: form.dateOfBirth || undefined, gender: form.gender || undefined, maritalStatus: form.maritalStatus || undefined, nationalId: form.nationalId, phone: form.phone, address: { street: form.street, city: form.city, province: form.province, country: form.country } },
                employmentInfo: { status: form.employmentStatus || undefined, employer: form.employer, position: form.position, yearsEmployed: form.yearsEmployed === '' ? undefined : Number(form.yearsEmployed), monthlyIncome: form.monthlyIncome === '' ? undefined : Number(form.monthlyIncome), monthlyExpenses: form.monthlyExpenses === '' ? undefined : Number(form.monthlyExpenses), existingDebts: form.existingDebts === '' ? undefined : Number(form.existingDebts) },
            };
            try {
                await api(`/applications/${id}`, { method: 'PUT', body });
                toast('Draft application saved.');
                CUSTOMER_APPLICATIONS.loaded = false;
                CUSTOMER_APPLICATIONS.details.delete(String(id));
                await applicationDetail(id);
            } catch (error) { toast(error.message); submit.disabled = false; }
        };
    } catch (error) { toast(error.message); }
}
async function applicationDetail(id, focusUpload = false, focusHistory = false) {
    try {
        const [a, docs] = await Promise.all([api('/applications/' + id), api('/applications/' + id + '/documents')]); const p = a.product || {}; const root = $('#page');
        let relatedLoan = stateLoanForApplication(id);
        if (!relatedLoan && ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(a.status)) {
            try {
                const loanData = await api('/loans?limit=100');
                CUSTOMER_APPLICATIONS.loans = loanData.items || [];
                relatedLoan = stateLoanForApplication(id);
            } catch { /* Loan details are optional until an agreement is available. */ }
        }
        root.innerHTML = pageHead(a.applicationNumber || 'Draft application', 'Complete required documents and submit when ready') + `<section class="card"><div class="section-heading"><h2>Application details</h2>${statusTag(a.status)}</div><div class="detail-grid"><div><small>Product</small><strong>${esc(p.name || '—')}</strong></div><div><small>Requested amount</small><strong>${money(a.requestedAmount)}</strong></div><div><small>Term</small><strong>${esc(a.termMonths)} months</strong></div><div><small>Purpose</small><strong>${esc(a.purpose || '—')}</strong></div></div></section><section class="card data-section"><h2>Documents</h2>${docs.length ? table(docs, [['Document type', 'type'], ['File name', 'originalName'], ['Status', 'status'], ['Uploaded', 'createdAt']]) : '<p class="mut">No documents uploaded yet.</p>'}${a.status === 'DRAFT' || a.status === 'ADDITIONAL_DOCUMENTS_REQUIRED' ? `<form id="uploadForm" class="upload-form"><label>Document type<select name="type" required>${DOC_TYPES.map(t => `<option value="${t}">${esc(DOC_LABELS[t])}</option>`).join('')}</select></label><label>Choose PDF, JPG or PNG<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required></label><button>Upload document</button></form>` : ''}</section><div class="actions">${a.status === 'DRAFT' ? `<button id="submitApplication">Submit application</button>` : ''}${a.status === 'ADDITIONAL_DOCUMENTS_REQUIRED' ? `<button id="resubmitDocuments">Resubmit documents</button>` : ''}<button class="ghost" id="backApplications">Back to applications</button></div>`;
        const customerInfo = a.personalInfo || {};
        const customerAddress = customerInfo.address || {};
        const employmentInfo = a.employmentInfo || {};
        const addressText = [customerAddress.street, customerAddress.city, customerAddress.province, customerAddress.country].filter(Boolean).join(', ');
        const detailSections = document.createElement('div');
        detailSections.className = 'application-detail-sections';
        detailSections.innerHTML = [
            applicationInfoCard('Customer information', [
                ['Full name', customerInfo.fullName], ['Date of birth', formatApplicationDate(customerInfo.dateOfBirth)],
                ['Gender', customerInfo.gender ? nice(customerInfo.gender) : ''], ['Marital status', customerInfo.maritalStatus ? nice(customerInfo.maritalStatus) : ''],
                ['National ID', customerInfo.nationalId], ['Phone', customerInfo.phone], ['Address', addressText],
            ]),
            applicationInfoCard('Employment information', [
                ['Employment status', employmentInfo.status ? nice(employmentInfo.status) : ''], ['Employer', employmentInfo.employer],
                ['Position', employmentInfo.position], ['Years employed', employmentInfo.yearsEmployed],
            ]),
            applicationInfoCard('Financial information', [
                ['Monthly income', employmentInfo.monthlyIncome == null ? '' : money(employmentInfo.monthlyIncome)],
                ['Monthly expenses', employmentInfo.monthlyExpenses == null ? '' : money(employmentInfo.monthlyExpenses)],
                ['Existing debts', employmentInfo.existingDebts == null ? '' : money(employmentInfo.existingDebts)],
            ]),
            applicationInfoCard('Loan information', [
                ['Product', p.name], ['Product type', p.type ? nice(p.type) : ''], ['Description', p.description],
                ['Requested amount', money(a.requestedAmount)], ['Requested term', `${a.termMonths} months`], ['Purpose', a.purpose],
                ['Approved amount', a.decision?.approvedAmount == null ? '' : money(a.decision.approvedAmount)],
                ['Approved interest rate', a.decision?.approvedInterestRate == null ? (p.interestRate == null ? '' : `${p.interestRate}%`) : `${a.decision.approvedInterestRate}%`],
                ['Approved term', a.decision?.approvedTermMonths == null ? '' : `${a.decision.approvedTermMonths} months`],
                ['Agreement number', relatedLoan?.loanNumber], ['Agreement status', relatedLoan?.status ? nice(relatedLoan.status) : ''],
                ['Outstanding balance', relatedLoan?.outstandingBalance == null ? '' : money(relatedLoan.outstandingBalance)],
                ['Monthly installment', relatedLoan?.monthlyInstallment == null ? '' : money(relatedLoan.monthlyInstallment)],
            ]),
        ].join('');
        root.querySelector('.data-section')?.before(detailSections);
        if (a.status === 'DRAFT') {
            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.className = 'ghost';
            editButton.textContent = 'Edit draft';
            editButton.onclick = () => editApplicationForm(id);
            root.querySelector('.actions')?.prepend(editButton);
        }
        if (a.status === 'REJECTED' && a.decision?.rejectionReason) {
            const rejection = document.createElement('section');
            rejection.className = 'card application-rejection';
            rejection.innerHTML = `<h2>Rejection reason</h2><p>${esc(a.decision.rejectionReason)}</p>`;
            root.querySelector('.actions')?.before(rejection);
        }
        const history = document.createElement('section');
        history.id = 'applicationTimeline';
        history.className = 'card application-history';
        history.innerHTML = `<div class="section-heading"><div><p class="eyebrow">RECORDED ACTIVITY</p><h2>Application status history</h2></div>${statusTag(a.status)}</div><p class="mut small">Timeline entries are based on status changes and document events recorded by the system.</p>${applicationTimelineMarkup(a, docs)}`;
        const detailsSection = root.querySelector('.data-section');
        detailsSection?.before(history);
        const requiredDocTypes = Array.isArray(p.requiredDocuments) ? p.requiredDocuments : [];
        const uploadedDocTypes = new Set(docs.map(doc => doc.type));
        const missingRequiredDocTypes = requiredDocTypes.filter(type => !uploadedDocTypes.has(type));
        const documentSection = root.querySelector('.data-section');
        if (requiredDocTypes.length && documentSection) {
            const checklist = document.createElement('p');
            checklist.className = 'mut small';
            checklist.innerHTML = `Required for this product: ${requiredDocTypes.map(type => `${uploadedDocTypes.has(type) ? '✓' : '○'} ${esc(DOC_LABELS[type] || nice(type))}`).join(' · ')}`;
            documentSection.querySelector('h2')?.after(checklist);
        }
        documentSection?.classList.add('application-document-section');
        documentSection?.querySelector('h2')?.classList.add('application-document-title');
        const emptyDocuments = documentSection?.querySelector(':scope > p.mut');
        if (emptyDocuments) emptyDocuments.classList.add('document-empty-state');
        const oldChecklist = documentSection?.querySelector(':scope > p.mut.small');
        if (oldChecklist) oldChecklist.hidden = true;
        if (requiredDocTypes.length && documentSection) {
            const checklist = document.createElement('div');
            checklist.className = 'application-required-checklist';
            checklist.innerHTML = `<strong>Required documents</strong><div class="required-document-chips">${requiredDocTypes.map(type => {
                const states = documentDisplayStatuses(docs, type);
                return `<span class="required-document-chip"><span>${esc(DOC_LABELS[type] || nice(type))}</span><span class="document-status-tags">${states.map(statusTag).join('')}</span></span>`;
            }).join('')}</div>${missingRequiredDocTypes.length && ['DRAFT', 'ADDITIONAL_DOCUMENTS_REQUIRED'].includes(a.status) ? `<p class="application-doc-warning">Still needed: ${missingRequiredDocTypes.map(type => esc(DOC_LABELS[type] || nice(type))).join(', ')}</p>` : ''}`;
            documentSection.querySelector('h2')?.after(checklist);
        }
        const documentTypeSelect = root.querySelector('#uploadForm select[name="type"]');
        if (documentTypeSelect && requiredDocTypes.length) {
            const orderedTypes = [
                ...missingRequiredDocTypes,
                ...requiredDocTypes.filter(type => uploadedDocTypes.has(type)),
                ...DOC_TYPES.filter(type => !requiredDocTypes.includes(type)),
            ];
            documentTypeSelect.innerHTML = orderedTypes.map(type => {
                const required = requiredDocTypes.includes(type);
                return `<option value="${esc(type)}">${esc(DOC_LABELS[type] || nice(type))}${required ? ' (required)' : ''}</option>`;
            }).join('');
            if (missingRequiredDocTypes.length) documentTypeSelect.value = missingRequiredDocTypes[0];
        }
        if (['DRAFT', 'ADDITIONAL_DOCUMENTS_REQUIRED'].includes(a.status) && docs.length) {
            const documentTable = root.querySelector('.data-section table');
            documentTable?.querySelector('thead tr')?.insertAdjacentHTML('beforeend', '<th>Actions</th>');
            documentTable?.querySelectorAll('tbody tr').forEach((row, index) => {
                const doc = docs[index];
                const cell = row.insertCell();
                if (doc.status === 'verified') {
                    cell.innerHTML = '<span class="mut">Verified</span>';
                    return;
                }
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'danger-action-button';
                button.textContent = 'Delete';
                button.setAttribute('aria-label', `Delete ${doc.originalName || 'uploaded document'}`);
                button.dataset.deleteDocument = doc._id;
                button.onclick = async () => {
                    if (!confirm('Delete this uploaded document? This cannot be undone.')) return;
                    button.disabled = true;
                    try {
                        await api(`/documents/${doc._id}`, { method: 'DELETE' });
                        toast('Document deleted.');
                        await applicationDetail(id);
                    } catch (err) {
                        toast(err.message);
                        button.disabled = false;
                    }
                };
                cell.append(button);
            });
        }
        $('#backApplications').onclick = () => location.hash = '#applications';
        const uf = $('#uploadForm'); if (uf) uf.onsubmit = async e => { e.preventDefault(); const fd = new FormData(e.target); try { await api(`/applications/${id}/documents`, { method: 'POST', body: fd }); toast('Document uploaded successfully.'); await applicationDetail(id); } catch (err) { toast(err.message); } };
        const sb = $('#submitApplication'); if (sb) sb.onclick = async () => { if (!confirm('Submit this loan application now? Make sure all required documents are uploaded.')) return; sb.disabled = true; try { await api(`/applications/${id}/submit`, { method: 'POST', body: {} }); toast('Application submitted successfully.'); location.hash = '#applications'; } catch (err) { toast(err.message); sb.disabled = false; } };
        const rb = $('#resubmitDocuments'); if (rb) rb.onclick = async () => { try { await api(`/applications/${id}/resubmit-documents`, { method: 'POST', body: {} }); toast('Documents resubmitted successfully.'); location.hash = '#applications'; } catch (err) { toast(err.message); } };
        if (focusUpload) $('#uploadForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (focusHistory) $('#applicationTimeline')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) { toast(e.message); }
}
async function loanDetail(id) {
    try {
        const l = await api('/loans/' + id); const root = $('#page'); root.innerHTML = pageHead(l.loanNumber || 'Loan details', 'Agreement and repayment schedule') + `<section class="card"><div class="section-heading"><h2>${esc(l.loanNumber)}</h2>${statusTag(l.status)}</div><div class="detail-grid"><div><small>Principal</small><strong>${money(l.principal)}</strong></div><div><small>Outstanding</small><strong>${money(l.outstandingBalance)}</strong></div><div><small>Monthly installment</small><strong>${money(l.monthlyInstallment)}</strong></div></div>${l.status === 'PENDING_ACCEPTANCE' ? '<div class="actions"><button id="acceptAgreement">Accept agreement</button><button id="declineAgreement" class="bad">Decline</button></div>' : ''}</section><section class="card"><h2>Repayment schedule</h2>${table(l.repayments || [], [['Installment', 'installmentNumber'], ['Due date', 'dueDate'], ['Amount due', 'amountDue'], ['Amount paid', 'amountPaid'], ['Status', 'status']])}</section>`;
        $('#acceptAgreement')?.addEventListener('click', async () => { try { await api(`/loans/${id}/accept`, { method: 'POST', body: {} }); toast('Agreement accepted.'); await loanDetail(id); } catch (e) { toast(e.message); } });
        $('#declineAgreement')?.addEventListener('click', async () => { const reason = prompt('Reason for declining this agreement?'); if (reason === null) return; try { await api(`/loans/${id}/decline`, { method: 'POST', body: { reason } }); toast('Agreement declined.'); await loanDetail(id); } catch (e) { toast(e.message); } });
    } catch (e) { toast(e.message); }
}
function adminListToolbar(page, meta, state) {
    const filterOptions = {
        applications: ['SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_DOCUMENTS_REQUIRED', 'PENDING_APPROVAL', 'RETURNED_TO_OFFICER', 'APPROVED', 'REJECTED', 'ACTIVE', 'COMPLETED'],
        agreements: ['PENDING_ACCEPTANCE', 'ACCEPTED', 'ACTIVE', 'COMPLETED', 'DECLINED'],
        repayments: ['PENDING', 'PARTIAL', 'PAID', 'OVERDUE', 'FAILED']
    };
    let filter = '';
    if (filterOptions[page]) filter = `<select data-admin-filter aria-label="Filter by status"><option value="">All statuses</option>${filterOptions[page].map(v => `<option value="${v}" ${state.filter === v ? 'selected' : ''}>${esc(nice(v))}</option>`).join('')}</select>`;
    else if (page === 'users') filter = `<select data-admin-filter aria-label="Filter by user role"><option value="">All roles</option>${[['customer', 'Customer'], ['loan_officer', 'Loan officer'], ['admin', 'Admin']].map(([v, label]) => `<option value="${v}" ${state.filter === v ? 'selected' : ''}>${label}</option>`).join('')}</select>`;
    else if (page === 'products') filter = `<select data-admin-filter aria-label="Filter by product status"><option value="">All products</option><option value="true" ${state.filter === 'true' ? 'selected' : ''}>Active</option><option value="false" ${state.filter === 'false' ? 'selected' : ''}>Inactive</option></select>`;
    const canSearch = page !== 'reports';
    const searchControl = canSearch ? `<label class="table-search"><span>Search</span><input type="search" data-admin-search value="${esc(state.search || '')}" placeholder="Search ${esc(nice(page).toLowerCase())}"></label>` : '';
    return `<div class="admin-list-toolbar">${searchControl}${filter}</div>`;
}
function adminListToolbarFooter(meta) {
    return `<div class="admin-list-footer"><span>Showing ${meta.total ? ((meta.page - 1) * meta.limit + 1) : 0}–${Math.min(meta.page * meta.limit, meta.total)} of ${meta.total || 0}</span><div><button type="button" class="ghost" data-admin-prev ${meta.page <= 1 ? 'disabled' : ''}>Previous</button><span>Page ${meta.page || 1} of ${meta.pages || 1}</span><button type="button" class="ghost" data-admin-next ${meta.page >= meta.pages ? 'disabled' : ''}>Next</button></div></div>`;
}
function adminDialog(title, content) {
    document.querySelector('#adminDialog')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<dialog id="adminDialog" class="admin-dialog"><div class="admin-dialog-head"><h2>${esc(title)}</h2><button type="button" class="ghost" data-dialog-close aria-label="Close dialog">×</button></div><div class="admin-dialog-body">${content}</div></dialog>`);
    const dialog = $('#adminDialog');
    dialog.querySelector('[data-dialog-close]').onclick = () => dialog.close();
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.showModal();
    return dialog;
}
async function assignApplication(id) {
    try {
        const officers = await api('/admin/officers');
        if (!officers.length) { toast('There are no active loan officers to assign.'); return; }
        const d = adminDialog('Assign loan officer', `<form id="assignOfficerForm" class="admin-dialog-form"><p class="mut small">Choose an active officer. Current workload is shown for each person.</p><label>Loan officer<select name="officerId" required>${officers.map(o => `<option value="${esc(o._id)}">${esc(o.name)} · ${esc(o.openApplications)} / ${esc(o.capacity)} open</option>`).join('')}</select></label><div class="actions"><button type="submit">Assign application</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
        d.querySelector('[data-dialog-close]').onclick = () => d.close();
        d.querySelector('form').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await api(`/admin/applications/${id}/assign`, { method: 'POST', body: { officerId: new FormData(e.target).get('officerId') } }); d.close(); toast('Application assigned.'); await loadPage('applications'); } catch (err) { toast(err.message); b.disabled = false; } };
    } catch (e) { toast(e.message); }
}
async function decideApplication(id, decision) {
    const fields = decision === 'approve'
        ? `<label>Approved amount<input name="approvedAmount" type="number" min="1" step=".01" required></label><label>Interest rate (% per year)<input name="approvedInterestRate" type="number" min="0" step=".01" required></label><label>Term (months)<input name="approvedTermMonths" type="number" min="1" required></label><label>Notes<textarea name="notes"></textarea></label>`
        : decision === 'reject' ? `<label>Reason for rejection<textarea name="rejectionReason" required></textarea></label><label>Notes<textarea name="notes"></textarea></label>`
            : `<label>Information requested<textarea name="message" required></textarea></label>`;
    try {
        if (decision === 'approve') {
            const a = await api(`/admin/applications/${id}`);
            const product = a.product || {};
            const d = adminDialog('Approve application', `<form id="decisionForm" class="admin-dialog-form">${fields}<div class="actions"><button type="submit">Approve and create agreement</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
            d.querySelector('[name="approvedAmount"]').value = a.requestedAmount;
            d.querySelector('[name="approvedInterestRate"]').value = product.interestRate ?? '';
            d.querySelector('[name="approvedTermMonths"]').value = a.termMonths;
            bindDecisionForm(d, id, decision);
            return;
        }
        const d = adminDialog(decision === 'reject' ? 'Reject application' : 'Request more information', `<form id="decisionForm" class="admin-dialog-form">${fields}<div class="actions"><button type="submit" class="${decision === 'reject' ? 'bad' : ''}">${decision === 'reject' ? 'Reject application' : 'Send request'}</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
        bindDecisionForm(d, id, decision);
    } catch (e) { toast(e.message); }
}
function bindDecisionForm(dialog, id, decision) {
    dialog.querySelector('[data-dialog-close]').onclick = () => dialog.close();
    dialog.querySelector('form').onsubmit = async e => {
        e.preventDefault(); const button = e.submitter; button.disabled = true;
        try { const body = Object.fromEntries(new FormData(e.target)); body.decision = decision; await api(`/admin/applications/${id}/decision`, { method: 'POST', body }); dialog.close(); toast('Application decision saved.'); await loadPage('applications'); }
        catch (err) { toast(err.message); button.disabled = false; }
    };
}
async function adminApplicationDetail(id) {
    try {
        const a = await api(`/admin/applications/${id}`);
        const canAssign = ['SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_DOCUMENTS_REQUIRED', 'RETURNED_TO_OFFICER'].includes(a.status);
        const canDecide = a.status === 'PENDING_APPROVAL';
        const docs = (a.documents || []).map(doc => `<div class="admin-detail-row"><span>${esc(nice(doc.type))}</span><strong>${esc(doc.originalName || 'Uploaded document')}</strong>${statusTag(doc.status)}</div>`).join('') || '<p class="mut small">No documents attached.</p>';
        const assessments = (a.assessments || []).map(x => `<div class="admin-detail-row"><span>Assessment v${esc(x.version)}</span><strong>${esc(x.recommendation || 'In progress')}</strong><small>${esc(x.notes || '')}</small></div>`).join('') || '<p class="mut small">No assessments submitted.</p>';
        const d = adminDialog(a.applicationNumber || 'Application details', `<div class="admin-detail-grid"><div><small>Customer</small><strong>${esc(a.personalInfo?.fullName || a.customer?.name || '—')}</strong></div><div><small>Product</small><strong>${esc(a.product?.name || '—')}</strong></div><div><small>Requested amount</small><strong>${money(a.requestedAmount)}</strong></div><div><small>Term</small><strong>${esc(a.termMonths)} months</strong></div><div><small>Status</small>${statusTag(a.status)}</div><div><small>Assigned officer</small><strong>${esc(a.assignedOfficer?.name || 'Unassigned')}</strong></div></div><h3>Documents</h3>${docs}<h3>Assessment</h3>${assessments}<div class="actions">${canAssign ? '<button type="button" data-assign>Assign officer</button>' : ''}${canDecide ? '<button type="button" data-decision="approve">Approve</button><button type="button" class="bad" data-decision="reject">Reject</button><button type="button" class="ghost" data-decision="more_info">Request information</button>' : ''}</div>`);
        d.querySelector('[data-assign]')?.addEventListener('click', () => { d.close(); assignApplication(id); });
        d.querySelectorAll('[data-decision]').forEach(b => b.addEventListener('click', () => { d.close(); decideApplication(id, b.dataset.decision); }));
    } catch (e) { toast(e.message); }
}
async function disburseAgreement(id) {
    const due = new Date(); due.setMonth(due.getMonth() + 1);
    const firstDue = new Date(due.getTime() - due.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const d = adminDialog('Disburse loan', `<form id="disburseForm" class="admin-dialog-form"><p class="mut small">Disbursement creates the repayment schedule and activates this loan.</p><label>Method<select name="method" required><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="cheque">Cheque</option></select></label><label>Transaction reference<input name="reference" maxlength="100"></label><label>First payment due date<input name="firstPaymentDate" type="date" value="${firstDue}" required></label><div class="actions"><button type="submit">Confirm disbursement</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
    d.querySelector('[data-dialog-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await api(`/admin/agreements/${id}/disburse`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); d.close(); toast('Loan disbursed and repayment schedule created.'); await loadPage('agreements'); } catch (err) { toast(err.message); b.disabled = false; } };
}
async function recordAdminPayment(id) {
    const d = adminDialog('Record repayment', `<form id="paymentForm" class="admin-dialog-form"><label>Payment method<select name="method" required><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="card">Card</option><option value="mobile_wallet">Mobile wallet</option></select></label><label>Transaction reference<input name="transactionRef" maxlength="100"></label><div class="actions"><button type="submit">Record payment</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
    d.querySelector('[data-dialog-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await api(`/admin/repayments/${id}/pay`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); d.close(); toast('Payment recorded.'); await loadPage('repayments'); } catch (err) { toast(err.message); b.disabled = false; } };
}
async function adminAgreementDetail(id) {
    try {
        const loan = await api(`/admin/agreements/${id}`);
        const d = adminDialog(loan.loanNumber || 'Loan agreement', `<div class="admin-detail-grid"><div><small>Customer</small><strong>${esc(loan.customer?.name || '—')}</strong></div><div><small>Product</small><strong>${esc(loan.product?.name || '—')}</strong></div><div><small>Principal</small><strong>${money(loan.principal)}</strong></div><div><small>Outstanding</small><strong>${money(loan.outstandingBalance)}</strong></div><div><small>Installment</small><strong>${money(loan.monthlyInstallment)}</strong></div><div><small>Loan status</small>${statusTag(loan.status)}</div></div><h3>Repayment schedule</h3>${table(loan.repayments || [], [['Installment', 'installmentNumber'], ['Due date', 'dueDate'], ['Amount due', 'amountDue'], ['Amount paid', 'amountPaid'], ['Status', 'status']])}${loan.status === 'ACCEPTED' ? `<div class="actions"><button type="button" data-disburse>Disburse loan</button></div>` : ''}`);
        d.querySelector('[data-disburse]')?.addEventListener('click', () => { d.close(); disburseAgreement(id); });
    } catch (e) { toast(e.message); }
}
async function adminUserForm(id = '') {
    let user = null; let profile = null;
    if (id) { try { const data = await api(`/admin/users/${id}`); user = data.user; profile = data.profile; } catch (e) { toast(e.message); return; } }
    const officer = user?.role === 'loan_officer';
    const d = adminDialog(id ? 'Edit account' : 'Create account', `<form id="adminUserForm" class="admin-dialog-form"><div class="form-grid"><label>Full name<input name="name" required maxlength="100" value="${esc(user?.name || '')}"></label><label>Email<input name="email" type="email" required value="${esc(user?.email || '')}"></label><label>Phone<input name="phone" type="tel" value="${esc(user?.phone || '')}"></label>${id ? '' : `<label>Role<select name="role" required><option value="customer">Customer</option><option value="loan_officer">Loan officer</option><option value="admin">Admin</option></select></label><label>Password<input name="password" type="password" minlength="8" required autocomplete="new-password"></label>`}${officer || !id ? `<label>Department<input name="department" value="${esc(profile?.department || '')}"></label><label>Branch<input name="branch" value="${esc(profile?.branch || '')}"></label>${officer ? `<label>Max active applications<input name="maxActiveApplications" type="number" min="1" value="${esc(profile?.maxActiveApplications || 30)}"></label>` : ''}` : ''}</div><div class="actions"><button type="submit">${id ? 'Save changes' : 'Create account'}</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
    d.querySelector('[data-dialog-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => {
        e.preventDefault(); const b = e.submitter; b.disabled = true;
        try {
            const body = Object.fromEntries(new FormData(e.target));
            if (id) { delete body.password; delete body.role; if (body.maxActiveApplications) body.maxActiveApplications = Number(body.maxActiveApplications); await api(`/admin/users/${id}`, { method: 'PUT', body }); }
            else await api('/admin/users', { method: 'POST', body });
            d.close(); toast(id ? 'Account updated.' : 'Account created.'); await loadPage('users');
        } catch (err) { toast(err.message); b.disabled = false; }
    };
}
async function downloadAdminReport(type, state) {
    const query = new URLSearchParams({ type }); if (state.from) query.set('from', state.from); if (state.to) query.set('to', state.to);
    try {
        const response = await fetch(`${API}/admin/reports/export?${query}`, { headers: { Authorization: `Bearer ${S.token}` } });
        if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.message || `Export failed (${response.status})`); }
        const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a');
        link.href = url; link.download = `${type}-report-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url); toast('Report downloaded.');
    } catch (e) { toast(e.message); }
}
function broadcastNotification() {
    const d = adminDialog('Send announcement', `<form id="broadcastForm" class="admin-dialog-form"><label>Audience<select name="audience" required><option value="all">All active users</option><option value="customer">Customers</option><option value="loan_officer">Loan officers</option><option value="admin">Administrators</option><option value="user">One user</option></select></label><label id="broadcastUserWrap" hidden>User ID<input name="userId" placeholder="Paste the user ID"></label><label>Title<input name="title" maxlength="120" required></label><label>Message<textarea name="message" maxlength="2000" required></textarea></label><label>Type<select name="type"><option value="info">Information</option><option value="success">Success</option><option value="warning">Warning</option><option value="error">Important</option></select></label><div class="actions"><button type="submit">Send announcement</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
    d.querySelector('[data-dialog-close]').onclick = () => d.close();
    const audience = d.querySelector('[name="audience"]'); const userWrap = d.querySelector('#broadcastUserWrap');
    audience.onchange = () => { userWrap.hidden = audience.value !== 'user'; userWrap.querySelector('input').required = audience.value === 'user'; };
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; const body = Object.fromEntries(new FormData(e.target)); try { const result = await api('/admin/notifications', { method: 'POST', body }); d.close(); toast(`Announcement sent to ${result.recipients} users.`); await loadPage('notifications'); } catch (err) { toast(err.message); b.disabled = false; } };
}
async function runOverdueMaintenance() {
    if (!confirm('Recalculate overdue repayment statuses using the current date?')) return;
    try { const result = await api('/admin/maintenance/mark-overdue', { method: 'POST', body: {} }); toast(`${Number(result.modified || 0)} installments marked overdue.`); await loadPage('repayments'); }
    catch (e) { toast(e.message); }
}
function bindAdminRowActions(page) {
    $('#page').querySelectorAll('[data-admin-action]').forEach(button => button.addEventListener('click', async () => {
        const { adminAction, id } = button.dataset;
        if (adminAction === 'application') return adminApplicationDetail(id);
        if (adminAction === 'assign') return assignApplication(id);
        if (adminAction === 'agreement') return adminAgreementDetail(id);
        if (adminAction === 'disburse') return disburseAgreement(id);
        if (adminAction === 'payment') return recordAdminPayment(id);
        if (adminAction === 'edit-product') return adminProductForm(id);
        if (adminAction === 'toggle-product') {
            const active = button.dataset.active !== 'true'; if (!confirm(`${active ? 'Activate' : 'Deactivate'} this loan product?`)) return;
            try { await api(`/admin/products/${id}`, { method: 'PUT', body: { isActive: active } }); toast('Product status updated.'); await loadPage('products'); } catch (e) { toast(e.message); }
        }
        if (adminAction === 'delete-product') {
            if (!confirm('Delete this loan product? Products used by applications must be deactivated instead.')) return;
            try { await api(`/admin/products/${id}`, { method: 'DELETE' }); toast('Product deleted.'); await loadPage('products'); } catch (e) { toast(e.message); }
        }
        if (adminAction === 'edit-user') return adminUserForm(id);
        if (adminAction === 'toggle-user') return toggleAdminUser(id, button.dataset.active !== 'true');
        if (adminAction === 'reset-user') return resetAdminUserPassword(id);
        if (adminAction === 'delete-user') {
            if (!confirm('Delete this user account? Accounts with loan records must be deactivated instead.')) return;
            try { await api(`/admin/users/${id}`, { method: 'DELETE' }); toast('User deleted.'); await loadPage('users'); } catch (e) { toast(e.message); }
        }
        if (adminAction === 'delete-notification') {
            if (!confirm('Delete this notification?')) return;
            try { await api(`/admin/notifications/${id}`, { method: 'DELETE' }); toast('Notification deleted.'); await loadPage('notifications'); } catch (e) { toast(e.message); }
        }
    }));
}
async function toggleAdminUser(id, active) {
    if (!confirm(`${active ? 'Activate' : 'Deactivate'} this user account?`)) return;
    try { const result = await api(`/admin/users/${id}/status`, { method: 'PATCH', body: { isActive: active } }); toast(result.warning || `Account ${active ? 'activated' : 'deactivated'}.`); await loadPage('users'); }
    catch (e) { toast(e.message); }
}
function resetAdminUserPassword(id) {
    const d = adminDialog('Reset account password', `<form id="resetPasswordForm" class="admin-dialog-form"><p class="mut small">Set a temporary password of at least 8 characters.</p><label>New password<input name="newPassword" type="password" minlength="8" autocomplete="new-password" required></label><div class="actions"><button type="submit">Reset password</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
    d.querySelector('[data-dialog-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await api(`/admin/users/${id}/reset-password`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); d.close(); toast('Password reset and user notified.'); } catch (err) { toast(err.message); b.disabled = false; } };
}
function adminActionMarkup(row, page) {
    const id = esc(row._id);
    if (page === 'applications') return `<div class="row-actions"><button class="ghost" data-admin-action="application" data-id="${id}">View</button>${['SUBMITTED', 'UNDER_REVIEW', 'ADDITIONAL_DOCUMENTS_REQUIRED', 'RETURNED_TO_OFFICER'].includes(row.status) ? `<button class="ghost" data-admin-action="assign" data-id="${id}">Assign</button>` : ''}${row.status === 'PENDING_APPROVAL' ? `<button data-admin-action="application" data-id="${id}">Review</button>` : ''}</div>`;
    if (page === 'agreements') return `<div class="row-actions"><button class="ghost" data-admin-action="agreement" data-id="${id}">Details</button>${row.status === 'ACCEPTED' ? `<button data-admin-action="disburse" data-id="${id}">Disburse</button>` : ''}</div>`;
    if (page === 'repayments') return ['PENDING', 'PARTIAL', 'OVERDUE'].includes(row.status) ? `<button data-admin-action="payment" data-id="${id}">Record payment</button>` : '—';
    if (page === 'products') return `<div class="row-actions"><button class="ghost" data-admin-action="edit-product" data-id="${id}">Edit</button><button class="ghost" data-admin-action="toggle-product" data-id="${id}" data-active="${row.isActive ? 'true' : 'false'}">${row.isActive ? 'Deactivate' : 'Activate'}</button><button class="danger-action-button" data-admin-action="delete-product" data-id="${id}">Delete</button></div>`;
    if (page === 'users') return `<div class="row-actions"><button class="ghost" data-admin-action="edit-user" data-id="${id}">Edit</button><button class="ghost" data-admin-action="toggle-user" data-id="${id}" data-active="${row.isActive ? 'true' : 'false'}">${row.isActive ? 'Deactivate' : 'Activate'}</button><button class="ghost" data-admin-action="reset-user" data-id="${id}">Reset password</button><button class="ghost" data-admin-action="delete-user" data-id="${id}">Delete</button></div>`;
    if (page === 'notifications') return `<button class="ghost" data-admin-action="delete-notification" data-id="${id}">Delete</button>`;
    return '';
}
function bindAdminListControls(page, state) {
    const search = $('[data-admin-search]');
    const filter = $('[data-admin-filter]');
    const reload = () => loadPage(page);
    const doSearch = () => { state.search = search.value.trim(); state.page = 1; reload(); };
    search?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
    search?.addEventListener('change', doSearch);
    filter?.addEventListener('change', () => { state.filter = filter.value; state.page = 1; reload(); });
    $('[data-admin-prev]')?.addEventListener('click', () => { state.page = Math.max(1, state.page - 1); reload(); });
    $('[data-admin-next]')?.addEventListener('click', () => { state.page += 1; reload(); });
}
async function staffPage(page, role) {
    const root = $('#page');
    const endpoints = role === 'officer' ? { dashboard: '/officer/dashboard', applications: '/officer/applications', loans: '/officer/loans' } : { dashboard: '/admin/reports/dashboard', applications: '/admin/applications', agreements: '/admin/agreements', repayments: '/admin/repayments', products: '/admin/products', users: '/admin/users', reports: '/admin/reports/summary', notifications: '/admin/notifications', settings: '/admin/settings', 'audit-logs': '/admin/audit-logs' };
    const listKey = `${role}:${page}`;
    const state = LIST_STATE[listKey] || (LIST_STATE[listKey] = { page: 1, search: '', filter: '' });
    let requestPath = endpoints[page];
    if (page === 'reports') {
        const query = new URLSearchParams();
        if (state.from) query.set('from', state.from);
        if (state.to) query.set('to', state.to);
        if (query.size) requestPath += `?${query}`;
    } else if (page !== 'dashboard' && page !== 'settings') {
        const query = new URLSearchParams({ page: String(state.page), limit: '10' });
        if (state.search) query.set(page === 'audit-logs' ? 'action' : 'search', state.search);
        if (state.filter) {
            if (['applications', 'agreements', 'repayments'].includes(page)) query.set('status', state.filter);
            if (page === 'users') query.set('role', state.filter);
            if (page === 'products') query.set('active', state.filter);
        }
        requestPath += `?${query}`;
    }
    const data = await api(requestPath);
    if (page === 'dashboard') {
        if (role === 'admin') {
            const users = Number(data.users?.customer || 0);
            const recent = data.recentApplications || [];
            root.innerHTML = pageHead('Admin overview', 'Monitor lending activity and manage your portfolio', `<div class="dashboard-actions"><button id="refreshDashboard" class="ghost refresh-button" type="button">Refresh</button><a class="button-link" href="#applications">Review applications</a></div>`) +
                `<div class="admin-kpi-grid">${adminMetric('Customers', users.toLocaleString(), 'Registered customer accounts', 'customers', 'blue')}${adminMetric('Applications', Number(data.totalApplications || 0).toLocaleString(), 'Submitted applications', 'applications', 'violet')}${adminMetric('Awaiting approval', Number(data.pendingApproval || 0).toLocaleString(), `${Number(data.unassignedApplications || 0)} unassigned`, 'alert', 'amber')}${adminMetric('Active loans', Number(data.activeLoans || 0).toLocaleString(), 'Accounts in repayment', 'loan', 'green')}</div>
                <section class="portfolio-strip"><div><span class="portfolio-label">TOTAL DISBURSED</span><strong>${money(data.totalDisbursed)}</strong><small>Across disbursed loans</small></div><div><span class="portfolio-label">OUTSTANDING BALANCE</span><strong>${money(data.outstandingBalance)}</strong><small>Active loan portfolio</small></div><div><span class="portfolio-label">REPAYMENTS COLLECTED</span><strong>${money(data.totalCollected)}</strong><small>Payments received</small></div><div class="portfolio-alert"><span class="portfolio-label">OVERDUE</span><strong>${Number(data.overdue?.installments || 0).toLocaleString()} <small>installments</small></strong><small>${money(data.overdue?.amount || 0)} outstanding</small></div></section>
                <div class="admin-analytics-grid">${trendChart(data.applicationsTrend, 'Applications submitted')}${trendChart(data.disbursementsTrend, 'Loan disbursements')}${applicationStatusChart(data.applicationsByStatus || {})}</div>
                <section class="card data-section admin-recent"><div class="section-heading"><div><p class="eyebrow">LATEST ACTIVITY</p><h2>Recent applications</h2></div><a href="#applications">View all applications</a></div>${table(recent, [['Application no.', 'applicationNumber'], ['Customer', 'personalInfo.fullName'], ['Product', 'product'], ['Requested amount', 'requestedAmount'], ['Status', 'status'], ['Submitted', 'submittedAt']])}</section>`;
            $('#refreshDashboard').onclick = async e => { const button = e.currentTarget; button.disabled = true; button.textContent = 'Refreshing…'; await loadPage('dashboard'); };
            return;
        }
        let cards = [];
        if (role === 'officer') { cards = [['Needs review', data.needsReview], ['Waiting for customer', data.waitingCustomer], ['Waiting for admin', data.waitingAdmin], ['Active loans', data.activeLoans], ['Overdue installments', data.overdueInstallments]]; }
        else { cards = [['Customers', data.users?.customer ?? '—'], ['Total applications', data.totalApplications], ['Pending approval', data.pendingApproval], ['Active loans', data.activeLoans], ['Total disbursed', money(data.totalDisbursed)], ['Outstanding balance', money(data.outstandingBalance)], ['Total collected', money(data.totalCollected)], ['Overdue installments', data.overdue?.installments ?? '—']]; }
        const recent = data.recent || data.recentApplications || [];
        root.innerHTML = pageHead(role === 'officer' ? 'Loan officer dashboard' : 'Admin dashboard', 'Live figures from your existing backend') + `<div class="metric-grid">${cards.map(c => metric(c[0], c[1] ?? 0)).join('')}</div>${role === 'admin' ? `<div class="chart-grid">${trendChart(data.applicationsTrend, 'Applications submitted')}${trendChart(data.disbursementsTrend, 'Loan disbursements')}</div>` : ''}<section class="card data-section"><div class="section-heading"><div><p class="eyebrow">WORK QUEUE</p><h2>Recent applications</h2></div><a href="#applications">View applications</a></div>${table(recent, [['Application no.', 'applicationNumber'], ['Customer', 'personalInfo.fullName'], ['Requested amount', 'requestedAmount'], ['Status', 'status'], ['Updated', 'updatedAt']])}</section>`;
        return;
    }
    if (page === 'settings' && role === 'admin') {
        const settings = Array.isArray(data) ? data : (data.items || []);
        root.innerHTML = pageHead('System settings', 'Loan limits and policy values currently used by the backend') + `<div class="settings-grid">${settings.map(setting => `<form class="card setting-card" data-setting="${esc(setting.key)}"><div><h2>${esc(nice(setting.key))}</h2><p class="mut small">${esc(setting.description || '')}</p></div><label>Value <span>(${esc(setting.min)} to ${esc(setting.max)})</span><input type="number" name="value" min="${esc(setting.min)}" max="${esc(setting.max)}" step="any" value="${esc(setting.value)}" required></label><button type="submit">Save setting</button></form>`).join('') || '<div class="card empty-state">No settings are configured.</div>'}</div>`;
        root.querySelectorAll('[data-setting]').forEach(form => form.onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; try { await api(`/admin/settings/${encodeURIComponent(form.dataset.setting)}`, { method: 'PUT', body: { value: Number(new FormData(form).get('value')) } }); toast('Setting updated.'); await loadPage('settings'); } catch (err) { toast(err.message); b.disabled = false; } });
        return;
    }
    if (page === 'reports' && role === 'admin') {
        const statuses = Object.entries(data.applicationsByStatus || {}).map(([status, count]) => `<div class="report-status-row">${statusTag(status)}<strong>${Number(count).toLocaleString()}</strong></div>`).join('') || '<p class="mut small">No applications in this period.</p>';
        const products = data.applicationsByProduct || [];
        root.innerHTML = pageHead('Reports', 'Review portfolio performance and export operational data') + `<form id="reportRangeForm" class="card report-filter"><label>From<input type="date" name="from" value="${esc(state.from || '')}"></label><label>To<input type="date" name="to" value="${esc(state.to || '')}"></label><button type="submit">Apply dates</button><button type="button" class="ghost" id="clearReportDates">Clear</button></form><div class="report-kpis">${metric('Approval rate', data.approvalRatePercent == null ? '—' : `${data.approvalRatePercent}%`)}${metric('Loans disbursed', money(data.disbursed?.amount))}${metric('Repayments collected', money(data.collected?.amount))}${metric('Overdue installments', Number(data.overdue?.installments || 0))}</div><div class="report-content-grid"><section class="card"><div class="section-heading"><h2>Applications by status</h2></div>${statuses}</section><section class="card"><div class="section-heading"><h2>Applications by product</h2></div>${products.length ? `<div class="table-wrap"><table><thead><tr><th>Product</th><th>Applications</th><th>Requested</th></tr></thead><tbody>${products.map(p => `<tr><td>${esc(p.name || 'Unknown product')}</td><td>${Number(p.count || 0)}</td><td>${money(p.requested)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut small">No product data for this period.</p>'}</section></div><section class="card report-export"><div><h2>Export reports</h2><p class="mut small">Download current operational records as CSV.</p></div><div class="actions">${[['applications', 'Applications'], ['loans', 'Loan agreements'], ['repayments', 'Repayments']].map(([type, label]) => `<button type="button" class="ghost" data-export-report="${type}">${label} CSV</button>`).join('')}</div></section>`;
        $('#reportRangeForm').onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); state.from = f.get('from'); state.to = f.get('to'); loadPage('reports'); };
        $('#clearReportDates').onclick = () => { state.from = ''; state.to = ''; loadPage('reports'); };
        root.querySelectorAll('[data-export-report]').forEach(b => b.onclick = () => downloadAdminReport(b.dataset.exportReport, state));
        return;
    }
    let rows = Array.isArray(data) ? data : (data.items || data.applications || data.agreements || data.repayments || data.users || data.products || data.logs || []);
    const meta = data.meta || { page: 1, limit: rows.length || 10, total: rows.length, pages: 1 };
    const fieldsByPage = {
        applications: [['Application no.', 'applicationNumber'], ['Customer', 'customer.name'], ['Product', 'product.name'], ['Amount', 'requestedAmount'], ['Status', 'status'], ['Submitted', 'submittedAt']],
        loans: [['Loan no.', 'loanNumber'], ['Customer', 'customer.name'], ['Principal', 'principal'], ['Outstanding', 'outstandingBalance'], ['Status', 'status']],
        agreements: [['Loan no.', 'loanNumber'], ['Customer', 'customer.name'], ['Principal', 'principal'], ['Outstanding', 'outstandingBalance'], ['Status', 'status']],
        repayments: [['Loan', 'agreement.loanNumber'], ['Customer', 'customer.name'], ['Installment', 'installmentNumber'], ['Due date', 'dueDate'], ['Amount due', 'amountDue'], ['Status', 'status']],
        products: [['Name', 'name'], ['Code', 'code'], ['Type', 'type'], ['Min amount', 'minAmount'], ['Max amount', 'maxAmount'], ['Rate %', 'interestRate'], ['Active', 'isActive']],
        users: [['Name', 'name'], ['Email', 'email'], ['Phone', 'phone'], ['Role', 'role'], ['Active', 'isActive']],
        reports: [['Status', 'applicationsByStatus'], ['Approval rate', 'approvalRatePercent']],
        notifications: [['Recipient', 'user.name'], ['Title', 'title'], ['Message', 'message'], ['Type', 'type'], ['Read', 'isRead'], ['Created', 'createdAt']],
        'audit-logs': [['Action', 'action'], ['Entity', 'entity'], ['User', 'actor.name'], ['Role', 'actorRole'], ['Created', 'createdAt']]
    };
    if (page === 'notifications' && role === 'admin') {
        const originalHead = pageHead('Notifications', pageDescriptions.notifications, '<button id="broadcastNotification" type="button">New announcement</button>');
        root.innerHTML = originalHead + adminListToolbar(page, meta, state) + `<section class="card data-section">${table(rows, [['Recipient', 'user.name'], ['Title', 'title'], ['Message', 'message'], ['Type', 'type'], ['Read', 'isRead'], ['Created', 'createdAt'], ['Actions', '_adminAction']], page)}</section>${adminListToolbarFooter(meta)}`;
        bindAdminListControls(page, state); $('#broadcastNotification').onclick = broadcastNotification; bindAdminRowActions(page); return;
    }
    const listPage = !['dashboard', 'reports', 'settings'].includes(page);
    const actions = role === 'admin' && page === 'products' ? '<button id="addProduct" type="button">Add loan product</button>' : role === 'admin' && page === 'users' ? '<button id="addUser" type="button">Add user</button>' : role === 'admin' && page === 'repayments' ? '<button id="runOverdue" type="button" class="ghost">Update overdue status</button>' : '';
    const controls = listPage ? adminListToolbar(page, meta, state) : '';
    const hasActions = role === 'admin' && ['applications', 'agreements', 'repayments', 'products', 'users'].includes(page);
    const fields = fieldsByPage[page] || [['ID', '_id'], ['Status', 'status']];
    if (hasActions) fields.push(['Actions', '_adminAction']);
    root.innerHTML = pageHead(nice(page), pageDescriptions[page] || 'Manage records and review live data from the backend', actions) + controls + `<section class="card data-section">${table(rows, fields, role === 'admin' ? page : '')}</section>${listPage ? adminListToolbarFooter(meta) : ''}`;
    if (listPage) bindAdminListControls(page, state);
    if (page === 'products' && role === 'admin') $('#addProduct').onclick = () => adminProductForm();
    if (page === 'users' && role === 'admin') $('#addUser').onclick = () => adminUserForm();
    if (page === 'repayments' && role === 'admin') $('#runOverdue').onclick = runOverdueMaintenance;
    if (hasActions) bindAdminRowActions(page);
}
async function adminProductForm(id = '') {
    let product = null;
    if (id) { try { product = await api(`/admin/products/${id}`); } catch (e) { toast(e.message); return; } }
    const docs = ['national_id', 'proof_of_income', 'bank_statement', 'proof_of_address', 'employment_letter', 'collateral', 'other'];
    const d = adminDialog(id ? 'Edit loan product' : 'Add loan product', `<form id="productForm" class="admin-dialog-form"><div class="form-grid"><label>Product name<input name="name" required value="${esc(product?.name || '')}"></label><label>Product code<input name="code" required value="${esc(product?.code || '')}"></label><label>Type<select name="type" required>${['personal', 'home', 'auto', 'business', 'education', 'agriculture'].map(x => `<option value="${x}" ${product?.type === x ? 'selected' : ''}>${esc(nice(x))}</option>`).join('')}</select></label><label>Interest rate (% per year)<input name="interestRate" type="number" min="0" max="100" step=".01" required value="${esc(product?.interestRate ?? '')}"></label><label>Minimum amount<input name="minAmount" type="number" min="1" required value="${esc(product?.minAmount ?? '')}"></label><label>Maximum amount<input name="maxAmount" type="number" min="1" required value="${esc(product?.maxAmount ?? '')}"></label><label>Minimum term (months)<input name="minTermMonths" type="number" min="1" required value="${esc(product?.minTermMonths ?? '')}"></label><label>Maximum term (months)<input name="maxTermMonths" type="number" min="1" required value="${esc(product?.maxTermMonths ?? '')}"></label><label>Processing fee (%)<input name="processingFeePercent" type="number" min="0" max="20" step=".01" value="${esc(product?.processingFeePercent ?? 0)}"></label><label>Minimum monthly income<input name="minMonthlyIncome" type="number" min="0" value="${esc(product?.minMonthlyIncome ?? 0)}"></label><label>Minimum age<input name="minAge" type="number" min="18" value="${esc(product?.minAge ?? 18)}"></label><label>Active<select name="isActive"><option value="true" ${product?.isActive !== false ? 'selected' : ''}>Active</option><option value="false" ${product?.isActive === false ? 'selected' : ''}>Inactive</option></select></label><label class="wide">Description<textarea name="description">${esc(product?.description || '')}</textarea></label><label class="wide">Required documents<select name="requiredDocuments" multiple size="4">${docs.map(x => `<option value="${x}" ${(product?.requiredDocuments || []).includes(x) ? 'selected' : ''}>${esc(DOC_LABELS[x])}</option>`).join('')}</select><small class="mut">Hold Ctrl (Windows) or Command (Mac) to select multiple.</small></label></div><div class="actions"><button type="submit">${id ? 'Save product' : 'Create product'}</button><button type="button" class="ghost" data-dialog-close>Cancel</button></div></form>`);
    d.querySelector('[data-dialog-close]').onclick = () => d.close();
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const b = e.submitter; b.disabled = true; const fd = new FormData(e.target); const body = Object.fromEntries(fd); body.requiredDocuments = fd.getAll('requiredDocuments'); for (const key of ['interestRate', 'minAmount', 'maxAmount', 'minTermMonths', 'maxTermMonths', 'processingFeePercent', 'minMonthlyIncome', 'minAge']) body[key] = Number(body[key]); body.isActive = body.isActive === 'true'; try { await api(id ? `/admin/products/${id}` : '/admin/products', { method: id ? 'PUT' : 'POST', body }); d.close(); toast(id ? 'Product updated.' : 'Product created.'); await loadPage('products'); } catch (err) { toast(err.message); b.disabled = false; } };
}
if (S.token && S.user) render(); else authView();
