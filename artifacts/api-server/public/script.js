// EventHub - API-backed client
// State
let events = [];
let registrations = [];
let currentFilter = 'all';
let deleteTargetId = null;
let currentUser = null;
let currentUserRole = null;
let currentStudentRoll = null;
let paymentQRCode = null;
let adminToken = null;

const API = '/api';

// ---------- API helpers ----------
async function apiFetch(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (adminToken) headers['Authorization'] = 'Bearer ' + adminToken;
  const res = await fetch(API + path, { ...opts, headers });
  if (!res.ok) {
    let msg = 'Request failed';
    try { 
      const err = await res.json(); 
      msg = err.error || msg;
      if (err.issues && Array.isArray(err.issues)) {
        const fieldErrors = err.issues.map(function(iss) { return iss.path.join('.') + ': ' + iss.message; }).join(', ');
        msg = fieldErrors ? msg + ': ' + fieldErrors : msg;
      }
    } catch {}
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function fetchEvents() {
  events = await apiFetch('/events');
}

async function fetchRegistrations() {
  if (currentUserRole === 'admin') {
    registrations = await apiFetch('/registrations');
  } else if (currentStudentRoll) {
    registrations = await apiFetch('/registrations/by-roll/' + encodeURIComponent(currentStudentRoll));
  } else {
    registrations = [];
  }
}

async function fetchQR() {
  try {
    const data = await apiFetch('/qr');
    paymentQRCode = data.qrCode;
    if (paymentQRCode) {
      const preview = document.getElementById('qr-preview');
      if (preview) {
        preview.innerHTML = `<img src="${paymentQRCode}" alt="QR Code" class="w-full h-full object-contain rounded-lg">`;
      }
    }
  } catch (e) {
    console.warn('QR fetch failed', e);
  }
}

// ---------- Helpers ----------
function fileToBase64(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

async function saveQRCode() {
  const fileInput = document.getElementById('qr-upload');
  const file = fileInput.files[0];
  if (!file) { showToast('Please select a QR code image'); return; }
  if (file.size > 5 * 1024 * 1024) { showToast('File size must be less than 5MB'); return; }
  const base64 = await fileToBase64(file);
  try {
    await apiFetch('/qr', { method: 'POST', body: JSON.stringify({ qrCode: base64 }) });
    paymentQRCode = base64;
    const preview = document.getElementById('qr-preview');
    preview.innerHTML = `<img src="${base64}" alt="QR Code" class="w-full h-full object-contain rounded-lg">`;
    showToast('QR code saved successfully!');
    lucide.createIcons();
  } catch (e) {
    showToast('Failed to save QR: ' + e.message);
  }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 3000);
}

function openModal(id) {
  const m = document.getElementById(id);
  m.style.display = 'flex';
  m.classList.remove('hidden');
}

function closeModal(id) {
  const m = document.getElementById(id);
  m.style.display = 'none';
  m.classList.add('hidden');
}

// ---------- Navigation ----------
function goToStudentLogin() {
  document.getElementById('role-selection').classList.add('hidden');
  document.getElementById('student-login-screen').classList.remove('hidden');
}

function goToAdminLogin() {
  document.getElementById('role-selection').classList.add('hidden');
  document.getElementById('admin-login-screen').classList.remove('hidden');
}

function backToRoleSelection() {
  document.getElementById('student-login-screen').classList.add('hidden');
  document.getElementById('admin-login-screen').classList.add('hidden');
  document.getElementById('role-selection').classList.remove('hidden');
  document.getElementById('student-login-form').reset();
  document.getElementById('admin-login-form').reset();
}

function logout() {
  currentUser = null;
  currentUserRole = null;
  currentStudentRoll = null;
  adminToken = null;
  try { localStorage.removeItem('eventhub_admin_token'); } catch {}
  document.getElementById('role-selection').classList.remove('hidden');
  document.getElementById('student-login-screen').classList.add('hidden');
  document.getElementById('admin-login-screen').classList.add('hidden');
  document.getElementById('main-nav').classList.add('hidden');
  document.getElementById('student-panel').classList.add('hidden');
  document.getElementById('admin-panel').classList.add('hidden');
  document.getElementById('nav-student-info').classList.add('hidden');
  document.getElementById('student-login-form').reset();
  document.getElementById('admin-login-form').reset();
  showToast('Logged out successfully');
}

function switchPanel(panel) {
  document.getElementById('student-panel').classList.toggle('hidden', panel !== 'student');
  document.getElementById('admin-panel').classList.toggle('hidden', panel !== 'admin');
  document.getElementById('btn-student').className = panel === 'student' ?
    'px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white shadow-sm' :
    'px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200';
  document.getElementById('btn-admin').className = panel === 'admin' ?
    'px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white shadow-sm' :
    'px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200';
}

function switchAdminTab(tab) {
  ['events', 'registrations', 'analytics'].forEach(t => {
    document.getElementById('admin-' + t).classList.toggle('hidden', t !== tab);
    document.getElementById('tab-' + t).className = t === tab ?
      'admin-tab px-4 py-2 rounded-lg text-sm font-medium bg-white shadow-sm' :
      'admin-tab px-4 py-2 rounded-lg text-sm font-medium text-surface-600';
  });
  if (tab === 'analytics') renderAnalytics();
  if (tab === 'registrations') renderRegistrationsTable();
}

function filterEvents(cat) {
  currentFilter = cat;
  document.querySelectorAll('.filter-btn').forEach(b => {
    b.className = b.dataset.cat === cat ?
      'filter-btn px-3 py-1.5 rounded-full text-sm font-medium bg-brand-600 text-white' :
      'filter-btn px-3 py-1.5 rounded-full text-sm font-medium bg-surface-100 text-surface-700';
  });
  renderStudentEvents();
}

// ---------- Rendering ----------
function renderStudentEvents() {
  const filtered = currentFilter === 'all' ? events : events.filter(e => e.category === currentFilter);
  const grid = document.getElementById('events-grid');

  if (filtered.length === 0) {
    grid.innerHTML = '<div class="text-center py-12 text-surface-400 col-span-full"><p>No events available in this category.</p></div>';
    return;
  }

  grid.innerHTML = filtered.map(event => {
    const seatsLeft = (event.maxSeats || 0) - (event.registeredCount || 0);
    const catColors = {
      'Placement Drive': 'bg-blue-100 text-blue-700',
      'Hackathon': 'bg-purple-100 text-purple-700',
      'Internship': 'bg-green-100 text-green-700',
      'Cultural': 'bg-pink-100 text-pink-700',
      'Sports': 'bg-orange-100 text-orange-700'
    };
    const catClass = catColors[event.category] || 'bg-surface-100 text-surface-700';
    return `<div class="bg-white rounded-xl border border-surface-200 p-5 hover:shadow-md transition-shadow">
      <div class="flex items-center justify-between mb-3">
        <span class="text-xs px-2 py-1 rounded-full font-medium ${catClass}">${event.category}</span>
        <span class="text-xs text-surface-400">${event.date || ''}</span>
      </div>
      <h4 class="font-bold text-lg mb-1">${escapeHtml(event.name)}</h4>
      <p class="text-sm text-surface-500 mb-3 line-clamp-2">${escapeHtml(event.description || '')}</p>
      <div class="flex items-center gap-3 text-xs text-surface-500 mb-3">
        <span class="flex items-center gap-1"><i data-lucide="map-pin" class="w-3 h-3"></i>${escapeHtml(event.venue)}</span>
        <span class="flex items-center gap-1"><i data-lucide="users" class="w-3 h-3"></i>${seatsLeft} seats left</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="font-bold ${event.fee > 0 ? 'text-brand-600' : 'text-green-600'}">${event.fee > 0 ? '₹' + event.fee : 'FREE'}</span>
        <button onclick="openRegistration('${event.id}')" class="px-4 py-1.5 bg-brand-600 text-white text-sm rounded-lg hover:bg-brand-700 transition-colors ${seatsLeft <= 0 ? 'opacity-50 pointer-events-none' : ''}">${seatsLeft <= 0 ? 'Full' : 'Register'}</button>
      </div>
    </div>`;
  }).join('');
  lucide.createIcons();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderMyRegistrations() {
  const container = document.getElementById('my-registrations');
  if (!registrations || registrations.length === 0) {
    container.innerHTML = '<p class="text-surface-400 text-sm">Register for an event to see your tickets here.</p>';
    return;
  }
  container.innerHTML = registrations.map(reg => {
    const eventName = reg.event ? reg.event.name : 'Unknown Event';
    return `<div class="bg-white rounded-xl border border-surface-200 p-4 flex items-center justify-between cursor-pointer hover:shadow-sm transition-shadow" onclick="showTicket('${reg.id}')">
      <div>
        <p class="font-medium">${escapeHtml(eventName)}</p>
        <p class="text-xs text-surface-500">${escapeHtml(reg.studentName)} • ${escapeHtml(reg.studentRoll)}</p>
      </div>
      <div class="text-right">
        <p class="mono text-sm font-bold text-brand-600">${reg.ticketId}</p>
        <span class="text-xs ${reg.paymentStatus === 'Paid' ? 'text-green-600' : reg.paymentStatus === 'Free' ? 'text-blue-600' : 'text-amber-600'}">${reg.paymentStatus}</span>
      </div>
    </div>`;
  }).join('');
}

function renderAdminEvents() {
  const container = document.getElementById('admin-events-list');
  if (events.length === 0) {
    container.innerHTML = '<p class="text-surface-400 text-sm">No events created yet.</p>';
    return;
  }
  container.innerHTML = events.map(event => {
    return `<div class="border border-surface-200 rounded-lg p-4 flex items-center justify-between">
      <div>
        <p class="font-bold">${escapeHtml(event.name)}</p>
        <p class="text-xs text-surface-500">${event.category} • ${event.date} • ${escapeHtml(event.venue)} • ${event.registeredCount || 0}/${event.maxSeats} registered</p>
      </div>
      <div class="flex items-center gap-2">
<button onclick="editEvent('${event.id}')" class="px-3 py-2 bg-brand-600 hover:bg-brand-700 text-white text-sm rounded-lg flex items-center gap-1"><i data-lucide="edit" class="w-4 h-4"></i> Update</button>
        <button onclick="confirmDeleteEvent('${event.id}')" class="px-3 py-2 bg-red-500 hover:bg-red-600 text-white text-sm rounded-lg flex items-center gap-1"><i data-lucide="trash-2" class="w-4 h-4"></i> Delete</button>
      </div>
    </div>`;
  }).join('');
  lucide.createIcons();
}

function renderRegistrationsTable() {
  const search = (document.getElementById('search-reg')?.value || '').toLowerCase();
  const filtered = (registrations || []).filter(r => {
    if (!search) return true;
    return (r.studentName || '').toLowerCase().includes(search) ||
           (r.studentRoll || '').toLowerCase().includes(search) ||
           (r.ticketId || '').toLowerCase().includes(search);
  });
  const container = document.getElementById('registrations-table');
  if (filtered.length === 0) {
    container.innerHTML = '<p class="text-surface-400 text-sm">No registrations found.</p>';
    return;
  }
  container.innerHTML = `<table class="w-full text-sm">
    <thead><tr class="text-left text-surface-500 border-b">
      <th class="pb-2 pr-3">Ticket ID</th><th class="pb-2 pr-3">Student</th><th class="pb-2 pr-3">Event</th><th class="pb-2 pr-3">Dept</th><th class="pb-2 pr-3">Payment</th><th class="pb-2">Action</th>
    </tr></thead>
    <tbody>${filtered.map(r => {
      const eventName = r.event ? r.event.name : '-';
      return `<tr class="border-b border-surface-100">
        <td class="py-2 pr-3 mono font-bold text-brand-600">${r.ticketId}</td>
        <td class="py-2 pr-3"><p class="font-medium">${escapeHtml(r.studentName)}</p><p class="text-xs text-surface-400">${escapeHtml(r.studentEmail)}</p></td>
        <td class="py-2 pr-3">${escapeHtml(eventName)}</td>
        <td class="py-2 pr-3">${escapeHtml(r.studentDept)}</td>
        <td class="py-2 pr-3"><span class="text-xs px-2 py-0.5 rounded-full ${
          r.paymentStatus === 'Paid' ? 'bg-green-100 text-green-700' :
          r.paymentStatus === 'Free' ? 'bg-blue-100 text-blue-700' :
          'bg-amber-100 text-amber-700'
        }">${r.paymentStatus}</span></td>
        <td class="py-2">${r.paymentStatus === 'Pending' ?
          `<button onclick="confirmPayment('${r.id}')" class="text-xs px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700">Confirm</button>` :
          '-'}</td>
      </tr>`;
    }).join('')}</tbody></table>`;
}

function renderAnalytics() {
  document.getElementById('stat-events').textContent = events.length;
  document.getElementById('stat-regs').textContent = (registrations || []).length;
  const revenue = (registrations || []).filter(r => r.paymentStatus === 'Paid').reduce((sum, r) => {
    const ev = events.find(e => e.id === r.eventId);
    return sum + (ev ? ev.fee || 0 : 0);
  }, 0);
  document.getElementById('stat-revenue').textContent = '₹' + revenue.toLocaleString('en-IN');
  document.getElementById('stat-pending').textContent = (registrations || []).filter(r => r.paymentStatus === 'Pending').length;

  const breakdown = document.getElementById('analytics-breakdown');
  if (events.length === 0) {
    breakdown.innerHTML = '<p class="text-surface-400 text-sm">No data yet.</p>';
    return;
  }
  breakdown.innerHTML = events.map(ev => {
    const evRegs = (registrations || []).filter(r => r.eventId === ev.id);
    const pct = ev.maxSeats > 0 ? Math.round((evRegs.length / ev.maxSeats) * 100) : 0;
    return `<div class="flex items-center gap-4">
      <div class="flex-1"><p class="font-medium text-sm">${escapeHtml(ev.name)}</p><p class="text-xs text-surface-400">${evRegs.length}/${ev.maxSeats} registered</p></div>
      <div class="w-32 bg-surface-100 rounded-full h-2"><div class="bg-brand-600 h-2 rounded-full" style="width:${pct}%"></div></div>
      <span class="text-sm font-medium w-10 text-right">${pct}%</span>
    </div>`;
  }).join('');
}

// ---------- Modal actions ----------
function openRegistration(eventId) {
  const event = events.find(e => e.id === eventId);
  if (!event) return;
  document.getElementById('rf-event-id').value = eventId;
  document.getElementById('reg-event-name').textContent = event.name;
  const paySection = document.getElementById('payment-section');
  if (event.fee > 0) {
    paySection.classList.remove('hidden');
    document.getElementById('reg-fee').textContent = '₹' + event.fee;
  } else {
    paySection.classList.add('hidden');
  }
  openModal('reg-modal');
  lucide.createIcons();
}

function showPaymentQR(fee) {
  if (!paymentQRCode) {
    showToast('Admin has not uploaded a payment QR code yet. Please contact the organizer.');
    return;
  }
  document.getElementById('qr-event-fee').textContent = '₹' + fee;
  const qrDisplay = document.getElementById('qr-display');
  qrDisplay.innerHTML = `<img src="${paymentQRCode}" alt="Payment QR" class="w-48 h-48 mx-auto rounded-lg">`;
  openModal('payment-qr-modal');
  lucide.createIcons();
}

function showTicket(regId) {
  const reg = registrations.find(r => r.id === regId);
  if (!reg) return;
  const event = reg.event || events.find(e => e.id === reg.eventId);
  document.getElementById('tc-event').textContent = event ? event.name : 'Unknown';
  document.getElementById('tc-category').textContent = event ? event.category : '';
  document.getElementById('tc-name').textContent = reg.studentName;
  document.getElementById('tc-roll').textContent = reg.studentRoll;
  document.getElementById('tc-dept').textContent = reg.studentDept;
  document.getElementById('tc-date').textContent = event ? event.date : '';
  document.getElementById('tc-venue').textContent = event ? event.venue : '';
  document.getElementById('tc-ticket').textContent = reg.ticketId;
  const badge = document.getElementById('tc-payment-badge');
  if (reg.paymentStatus === 'Free') {
    badge.textContent = 'FREE';
    badge.className = 'text-xs px-2 py-1 rounded-full bg-blue-500/30 text-blue-200';
  } else if (reg.paymentStatus === 'Paid') {
    badge.textContent = 'PAID';
    badge.className = 'text-xs px-2 py-1 rounded-full bg-green-500/30 text-green-200';
  } else {
    badge.textContent = 'PENDING';
    badge.className = 'text-xs px-2 py-1 rounded-full bg-amber-500/30 text-amber-200';
  }
  openModal('ticket-modal');
  lucide.createIcons();
}

function editEvent(id) {
  const event = events.find(e => e.id === id);
  if (!event) return;
  document.getElementById('eef-id').value = id;
  document.getElementById('eef-name').value = event.name;
  document.getElementById('eef-category').value = event.category;
  document.getElementById('eef-date').value = event.date;
  document.getElementById('eef-venue').value = event.venue;
  document.getElementById('eef-fee').value = event.fee;
  document.getElementById('eef-seats').value = event.maxSeats;
  document.getElementById('eef-desc').value = event.description || '';
  openModal('edit-modal');
  lucide.createIcons();
}

function confirmDeleteEvent(id) {
  deleteTargetId = id;
  openModal('delete-confirm');
  lucide.createIcons();
}

async function confirmPayment(id) {
  try {
    await apiFetch(`/registrations/${id}/payment`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus: 'Paid' }),
    });
    showToast('Payment confirmed!');
    await fetchRegistrations();
    renderRegistrationsTable();
    renderAnalytics();
  } catch (e) {
    showToast('Error confirming payment: ' + e.message);
  }
}

// ---------- Init / form handlers ----------
async function refreshAll() {
  await fetchEvents();
  if (currentUserRole) await fetchRegistrations();
  renderStudentEvents();
  renderMyRegistrations();
  renderAdminEvents();
  renderRegistrationsTable();
  renderAnalytics();
}

document.addEventListener('DOMContentLoaded', async function() {
  // Restore admin token if present
  try {
    const saved = localStorage.getItem('eventhub_admin_token');
    if (saved) adminToken = saved;
  } catch {}

  // Initial public data load
  try {
    await fetchEvents();
    await fetchQR();
    renderStudentEvents();
  } catch (e) {
    console.error('Initial load failed', e);
  }

  // Student login
  document.getElementById('student-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const studentRoll = document.getElementById('student-roll').value.trim();
    const studentEmail = document.getElementById('student-email').value.trim();
    if (!studentRoll || !studentEmail) {
      showToast('Please enter roll number and email');
      return;
    }
    currentUser = studentRoll;
    currentUserRole = 'student';
    currentStudentRoll = studentRoll;
    document.getElementById('student-login-screen').classList.add('hidden');
    document.getElementById('main-nav').classList.remove('hidden');
    document.getElementById('student-panel').classList.remove('hidden');
    document.getElementById('admin-panel').classList.add('hidden');
    document.getElementById('nav-student-info').classList.remove('hidden');
    document.getElementById('nav-student-name').textContent = studentRoll;
    document.getElementById('btn-student').className = 'px-4 py-2 rounded-lg text-sm font-medium bg-brand-600 text-white';
    document.getElementById('btn-admin').className = 'px-4 py-2 rounded-lg text-sm font-medium bg-surface-100 text-surface-700 hover:bg-surface-200';
    await refreshAll();
    showToast(`Welcome, ${studentRoll}!`);
  });

  // Admin login
  document.getElementById('admin-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const adminId = document.getElementById('admin-id').value.trim();
    const adminPassword = document.getElementById('admin-password').value.trim();
    try {
      const result = await apiFetch('/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: adminId, password: adminPassword }),
      });
      adminToken = result.token;
      try { localStorage.setItem('eventhub_admin_token', adminToken); } catch {}
      currentUser = adminId;
      currentUserRole = 'admin';
      document.getElementById('admin-login-screen').classList.add('hidden');
      document.getElementById('main-nav').classList.remove('hidden');
      document.getElementById('student-panel').classList.add('hidden');
      document.getElementById('admin-panel').classList.remove('hidden');
      document.getElementById('nav-student-info').classList.add('hidden');
      document.getElementById('btn-student').className = 'px-4 py-2 rounded-lg text-sm font-medium bg-surface-100 text-surface-700 hover:bg-surface-200';
      document.getElementById('btn-admin').className = 'px-4 py-2 rounded-lg text-sm font-medium bg-brand-600 text-white';
      await refreshAll();
      showToast('Welcome back, Admin!');
    } catch (err) {
      showToast(err.message || 'Login failed. Try: admin@college.edu / password123');
    }
  });

  // Create event
  document.getElementById('event-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-create-event');
    btn.disabled = true;
    btn.innerHTML = 'Creating...';
    try {
      await apiFetch('/events', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('ef-name').value,
          category: document.getElementById('ef-category').value,
          date: document.getElementById('ef-date').value,
          venue: document.getElementById('ef-venue').value,
          fee: Number(document.getElementById('ef-fee').value) || 0,
          maxSeats: Number(document.getElementById('ef-seats').value) || 100,
          description: document.getElementById('ef-desc').value,
        }),
      });
      showToast('Event created successfully!');
      e.target.reset();
      await refreshAll();
    } catch (err) {
      showToast('Failed to create event: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="plus" class="w-4 h-4"></i> Create Event';
      lucide.createIcons();
    }
  });

  // Registration form
  document.getElementById('reg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-register');
    btn.disabled = true;
    btn.textContent = 'Registering...';
    try {
      const eventId = document.getElementById('rf-event-id').value;
      const created = await apiFetch('/registrations', {
        method: 'POST',
        body: JSON.stringify({
          eventId,
          studentName: document.getElementById('rf-name').value,
          studentEmail: document.getElementById('rf-email').value,
          studentRoll: document.getElementById('rf-roll').value,
          studentDept: document.getElementById('rf-dept').value,
          studentPhone: document.getElementById('rf-phone').value,
        }),
      });
      // If a student is logged in, sync their roll for filter
      if (!currentStudentRoll) currentStudentRoll = created.studentRoll;
      showToast('Registration successful! Ticket: ' + created.ticketId);
      closeModal('reg-modal');
      e.target.reset();
      await refreshAll();
    } catch (err) {
      showToast('Registration failed: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Register Now';
    }
  });

  // Edit event
  document.getElementById('edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('eef-id').value;
    const btn = document.getElementById('btn-update-event');
    btn.disabled = true;
    btn.textContent = 'Updating...';
    try {
      await apiFetch('/events/' + id, {
        method: 'PUT',
        body: JSON.stringify({
          name: document.getElementById('eef-name').value,
          category: document.getElementById('eef-category').value,
          date: document.getElementById('eef-date').value,
          venue: document.getElementById('eef-venue').value,
          fee: Number(document.getElementById('eef-fee').value) || 0,
          maxSeats: Number(document.getElementById('eef-seats').value) || 100,
          description: document.getElementById('eef-desc').value,
        }),
      });
      showToast('Event updated!');
      closeModal('edit-modal');
      await refreshAll();
    } catch (err) {
      showToast('Update failed: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Update Event';
    }
  });

  // Delete event
  document.getElementById('btn-confirm-delete').addEventListener('click', async () => {
    if (!deleteTargetId) return;
    try {
      await apiFetch('/events/' + deleteTargetId, { method: 'DELETE' });
      showToast('Event deleted.');
      closeModal('delete-confirm');
      deleteTargetId = null;
      await refreshAll();
    } catch (err) {
      showToast('Delete failed: ' + err.message);
    }
  });

  // Search registrations
  const searchReg = document.getElementById('search-reg');
  if (searchReg) searchReg.addEventListener('input', renderRegistrationsTable);

  // Branding
  document.getElementById('nav-title').textContent = 'EventHub';
  document.getElementById('nav-institution').textContent = 'AUDISANKARA INSTITUTE OF TECHNOLOGY';
  document.body.style.fontFamily = `'DM Sans', sans-serif`;
  document.body.style.fontSize = '16px';

  lucide.createIcons();
});
