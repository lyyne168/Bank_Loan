
window.addEventListener('error', function (event) {
    document.body.innerHTML = `
        <div style="padding:30px;color:#c9363e;font-family:Arial">
            <h2>JavaScript Error</h2>
            <pre style="white-space:pre-wrap">${String(event.message)}
File: ${String(event.filename)}
Line: ${event.lineno}</pre>
        </div>
    `;
});

window.addEventListener('unhandledrejection', function (event) {
    document.body.innerHTML = `
        <div style="padding:30px;color:#c9363e;font-family:Arial">
            <h2>Promise Error</h2>
            <pre style="white-space:pre-wrap">${String(event.reason?.stack || event.reason)}</pre>
        </div>
    `;
});

const $ = (selector) => document.querySelector(selector);
const API = '/api';

let S = {
    token: localStorage.getItem('token') || '',
    user: JSON.parse(localStorage.getItem('user') || 'null')
};

const MENU = {
    customer: [
        { label: 'Dashboard', path: 'dashboard' },
        { label: 'Loan Products', path: 'products' },
        { label: 'My Applications', path: 'applications' },
        { label: 'My Loans', path: 'loans' },
        { label: 'Notifications', path: 'notifications' }
    ],
    loan_officer: [
        { label: 'Dashboard', path: 'dashboard' },
        { label: 'Applications', path: 'applications' },
        { label: 'Loans', path: 'loans' }
    ],
    admin: [
        { label: 'Dashboard', path: 'dashboard' },
        { label: 'Applications', path: 'applications' },
        { label: 'Agreements', path: 'agreements' },
        { label: 'Repayments', path: 'repayments' },
        { label: 'Products', path: 'products' },
        { label: 'Users', path: 'users' },
        { label: 'Reports', path: 'reports' },
        { label: 'Audit Logs', path: 'audit-logs' }
    ]
};

function esc(value = '') {
    return String(value).replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[c]);
}

function toast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(window.toastTimer);
    window.toastTimer = setTimeout(() => {
        el.style.display = 'none';
    }, 3500);
}

async function api(path, opt = {}) {
    const response = await fetch(API + path, {
        method: opt.method || 'GET',
        headers: {
            'Content-Type': 'application/json',
            ...(S.token ? { Authorization: `Bearer ${S.token}` } : {})
        },
        body: opt.body ? JSON.stringify(opt.body) : undefined
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 401 && S.token) {
        logout();
        throw new Error('Session expired. Please sign in again.');
    }

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message ||
            result.errors?.[0]?.msg ||
            `Request failed (${response.status})`
        );
    }

    return result.data;
}

function saveSession(data) {
    S = {
        token: data.token,
        user: data.user
    };

    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
}

function logout() {
    S = { token: '', user: null };
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    location.hash = '';
    authView(false);
}

function authView(reg = false) {
    document.body.className = '';

    $('#app').innerHTML = `
      <div class="split">
        <aside class="brandp">
          <div class="brand"><span class="logo"></span>Loan Desk</div>
          <h2>From application to final repayment, in one place.</h2>
          <p>A single workspace for customers, loan officers and administrators.</p>
          <ul>
            <li>Customers apply and track every step</li>
            <li>Officers verify documents and assess risk</li>
            <li>Admins approve, disburse and monitor</li>
          </ul>
        </aside>

        <div class="formp">
          <div class="auth">
            <h1>${reg ? 'Create account' : 'Sign in'}</h1>
            <div class="card">
              <form id="authForm">
                ${reg ? `
                  <label>Full name</label>
                  <input name="name" required maxlength="100">
                  <label>Phone</label>
                  <input name="phone" type="tel">
                ` : ''}
                <label>Email</label>
                <input name="email" type="email" required>
                <label>Password</label>
                <input name="password" type="password"
                  minlength="${reg ? 8 : 1}" required>
                <p>
                  <button id="submitBtn" type="submit" style="width:100%">
                    ${reg ? 'Register' : 'Sign in'}
                  </button>
                </p>
              </form>
              <button class="ghost" id="switchAuth" style="width:100%">
                ${reg ? 'I already have an account' : 'Register as a customer'}
              </button>
            </div>
            <p class="mut">API: <code>${API}</code></p>
          </div>
        </div>
      </div>
    `;

    $('#switchAuth').onclick = () => authView(!reg);

    $('#authForm').onsubmit = async e => {
        e.preventDefault();
        const button = $('#submitBtn');
        button.disabled = true;

        try {
            const form = Object.fromEntries(new FormData(e.target));

            if (reg) {
                await api('/auth/register', {
                    method: 'POST',
                    body: {
                        name: form.name,
                        email: form.email,
                        password: form.password,
                        phone: form.phone
                    }
                });

                toast('Registration successful. Please sign in.');
                authView(false);
                return;
            }

            const data = await api('/auth/login', {
                method: 'POST',
                body: {
                    email: form.email,
                    password: form.password
                }
            });

            if (!data?.token || !data?.user) {
                throw new Error('Invalid login response');
            }

            if (!MENU[data.user.role]) {
                throw new Error('Unknown user role');
            }

            saveSession(data);
            location.hash = '#dashboard';
            render();

        } catch (error) {
            toast(error.message);
            button.disabled = false;
        }
    };
}

async function render() {
    if (!S.token || !S.user || !MENU[S.user.role]) {
        authView(false);
        return;
    }

    document.body.className = S.user.role;

    const current = location.hash.replace('#', '') || 'dashboard';
    const menu = MENU[S.user.role];

    if (!menu.some(item => item.path === current)) {
        location.hash = '#dashboard';
        return;
    }

    $('#app').innerHTML = `
      <div class="shell">
        <nav>
          <div class="brand"><span class="logo"></span>Loan Desk</div>
          ${menu.map(item => `
            <a href="#${item.path}"
               class="${current === item.path ? 'on' : ''}">
              ${esc(item.label)}
            </a>
          `).join('')}
          <a href="#" class="out" id="logoutBtn">Sign out</a>
        </nav>
        <div class="col">
          <div class="top">
            <span>${esc(S.user.name || '')}</span>
            <span class="chip">${esc(S.user.role)}</span>
            <span class="av">${esc((S.user.name || 'U').charAt(0).toUpperCase())}</span>
          </div>
          <main id="page"><h1>Loading...</h1></main>
        </div>
      </div>
    `;

    $('#logoutBtn').onclick = e => {
        e.preventDefault();
        logout();
    };

    await loadPage(current);
}

async function loadPage(page) {
    const container = $('#page');

    const routes = {
        customer: {
            dashboard: '/applications/summary',
            products: '/products',
            applications: '/applications',
            loans: '/loans',
            notifications: '/notifications'
        },
        loan_officer: {
            dashboard: '/officer/dashboard',
            applications: '/officer/applications',
            loans: '/officer/loans'
        },
        admin: {
            dashboard: '/admin/reports/dashboard',
            applications: '/admin/applications',
            agreements: '/admin/agreements',
            repayments: '/admin/repayments',
            products: '/admin/products',
            users: '/admin/users',
            reports: '/admin/reports/summary',
            'audit-logs': '/admin/audit-logs'
        }
    };

    const endpoint = routes[S.user.role]?.[page];

    if (!endpoint) {
        container.innerHTML = '<h1>Page not found</h1>';
        return;
    }

    try {
        const data = await api(endpoint);
        showData(page, data);
    } catch (error) {
        container.innerHTML = `
          <div class="card">
            <h2>Unable to load this page</h2>
            <p>${esc(error.message)}</p>
            <button onclick="render()">Retry</button>
          </div>
        `;
    }
}

function showData(page, data) {
    const container = $('#page');

    const titles = {
        dashboard: 'Dashboard',
        products: 'Loan Products',
        applications: 'Applications',
        loans: 'Loans',
        notifications: 'Notifications',
        agreements: 'Loan Agreements',
        repayments: 'Repayments',
        users: 'Users',
        reports: 'Reports',
        'audit-logs': 'Audit Logs'
    };

    const title = titles[page] || 'Dashboard';

    function getMetrics(value, prefix = '', depth = 0) {
        const result = [];

        if (!value || typeof value !== 'object' || depth > 2) {
            return result;
        }

        for (const [key, item] of Object.entries(value)) {
            const label = (prefix + key)
                .replace(/([a-z])([A-Z])/g, '$1 $2')
                .replace(/[_-]/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase());

            if (typeof item === 'number' &&
                !/(^id$|_id$|password|token|secret)/i.test(key)) {
                result.push({ label, value: item });
            } else if (item && typeof item === 'object' && !Array.isArray(item)) {
                result.push(...getMetrics(item, label + ' ', depth + 1));
            }
        }

        return result;
    }

    const isAdminDashboard =
        page === 'dashboard' && S.user?.role === 'admin';

    if (isAdminDashboard) {
        const metrics = getMetrics(data).slice(0, 12);

        container.innerHTML = `
            <div>
                <h1>Admin Dashboard</h1>
                <p class="mut">Overview of your loan management system</p>
            </div>
            ${
                metrics.length
                    ? `<div class="grid">
                        ${metrics.map(item => `
                            <div class="card stat">
                                <p class="mut">${esc(item.label)}</p>
                                <h2>${esc(Number(item.value).toLocaleString())}</h2>
                            </div>
                        `).join('')}
                    </div>`
                    : `<div class="card">
                        <h2>Dashboard data</h2>
                        <p class="mut">No numeric summary values returned.</p>
                    </div>`
            }
            <div class="card" style="margin-top:20px">
                <h2>System Overview</h2>
                <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify(data, null, 2))}</pre>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <h1>${esc(title)}</h1>
        <div class="card">
            <p class="mut">Connected to the backend successfully.</p>
            <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify(data, null, 2))}</pre>
        </div>
    `;
}

window.addEventListener('hashchange', render);

if (S.token && S.user) {
    render();
} else {
    authView(false);
}
