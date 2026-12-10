// CARTEL Mult Engineering Ltd — Attendance Tracker
// Data stored in localStorage

const STORAGE_KEY = 'cartel_attendance_v1';
const PERIOD_START = '2026-11-01';
const PERIOD_END = '2027-04-04';

let state = {
  employees: [],
  records: {} // key: YYYY-MM-DD → { empId: { status, timeIn, timeOut, notes } }
};

// ---------- Persistence ----------
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state = JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Could not load saved data', e);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateDashboard();
}

// ---------- Helpers ----------
function todayISO() {
  const d = new Date();
  // Keep within period if outside
  const iso = d.toISOString().slice(0, 10);
  if (iso < PERIOD_START) return PERIOD_START;
  if (iso > PERIOD_END) return PERIOD_END;
  return iso;
}

function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function uid() {
  return 'emp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---------- Employees ----------
function addEmployee(name, role = '') {
  name = name.trim();
  if (!name) return alert('Please enter a name');
  state.employees.push({
    id: uid(),
    name,
    role: role.trim(),
    created: new Date().toISOString()
  });
  saveState();
  renderEmployees();
  document.getElementById('empName').value = '';
  document.getElementById('empRole').value = '';
}

function removeEmployee(id) {
  if (!confirm('Remove this employee and all their attendance records?')) return;
  state.employees = state.employees.filter(e => e.id !== id);
  // Clean records
  Object.keys(state.records).forEach(date => {
    delete state.records[date][id];
    if (Object.keys(state.records[date]).length === 0) {
      delete state.records[date];
    }
  });
  saveState();
  renderEmployees();
}

function renderEmployees() {
  const list = document.getElementById('empList');
  if (state.employees.length === 0) {
    list.innerHTML = '<p style="color:var(--muted)">No employees yet. Add your two workers above.</p>';
    return;
  }
  let html = `<table>
    <thead><tr><th>Name</th><th>Role</th><th>Added</th><th></th></tr></thead>
    <tbody>`;
  state.employees.forEach(e => {
    html += `<tr>
      <td><strong>${escapeHtml(e.name)}</strong></td>
      <td>${escapeHtml(e.role || '—')}</td>
      <td>${formatDate(e.created.slice(0,10))}</td>
      <td><button class="btn danger" onclick="removeEmployee('${e.id}')">Remove</button></td>
    </tr>`;
  });
  html += '</tbody></table>';
  list.innerHTML = html;
}

// ---------- Mark Attendance ----------
function loadDay() {
  const date = document.getElementById('attDate').value;
  if (!date) return;
  const form = document.getElementById('markForm');
  const dayData = state.records[date] || {};

  if (state.employees.length === 0) {
    form.innerHTML = '<p style="color:var(--muted)">Add employees first in the Employees tab.</p>';
    document.getElementById('saveAttBtn').style.display = 'none';
    return;
  }

  let html = '';
  state.employees.forEach(emp => {
    const rec = dayData[emp.id] || { status: 'present', timeIn: '08:00', timeOut: '17:00', notes: '' };
    html += `
      <div class="emp-row" data-id="${emp.id}">
        <span class="name">${escapeHtml(emp.name)}</span>
        <select class="status">
          <option value="present" ${rec.status === 'present' ? 'selected' : ''}>Present</option>
          <option value="absent" ${rec.status === 'absent' ? 'selected' : ''}>Absent</option>
          <option value="half" ${rec.status === 'half' ? 'selected' : ''}>Half Day</option>
          <option value="leave" ${rec.status === 'leave' ? 'selected' : ''}>On Leave</option>
        </select>
        <label>In <input type="time" class="time-in" value="${rec.timeIn || '08:00'}"></label>
        <label>Out <input type="time" class="time-out" value="${rec.timeOut || '17:00'}"></label>
        <input type="text" class="notes" placeholder="Notes (optional)" value="${escapeHtml(rec.notes || '')}" style="flex:1; min-width:140px;">
      </div>`;
  });
  form.innerHTML = html;
  document.getElementById('saveAttBtn').style.display = 'inline-block';
}

function saveAttendance() {
  const date = document.getElementById('attDate').value;
  if (!date) return alert('Select a date');

  const rows = document.querySelectorAll('#markForm .emp-row');
  if (!state.records[date]) state.records[date] = {};

  rows.forEach(row => {
    const id = row.dataset.id;
    state.records[date][id] = {
      status: row.querySelector('.status').value,
      timeIn: row.querySelector('.time-in').value,
      timeOut: row.querySelector('.time-out').value,
      notes: row.querySelector('.notes').value.trim()
    };
  });

  saveState();
  alert('Attendance saved for ' + formatDate(date));
  updateDashboard();
}

// ---------- Dashboard ----------
function updateDashboard() {
  document.getElementById('totalEmployees').textContent = state.employees.length;

  const today = todayISO();
  const todayRec = state.records[today] || {};
  let present = 0, absent = 0;
  state.employees.forEach(e => {
    const s = todayRec[e.id]?.status;
    if (s === 'present' || s === 'half') present++;
    else if (s === 'absent' || s === 'leave') absent++;
  });
  document.getElementById('todayPresent').textContent = present;
  document.getElementById('todayAbsent').textContent = absent;

  // Count total day-records
  let total = 0;
  Object.values(state.records).forEach(day => {
    total += Object.keys(day).length;
  });
  document.getElementById('totalRecords').textContent = total;

  // Recent overview (last 7 days that have data or recent dates)
  renderRecentOverview();
}

function renderRecentOverview() {
  const container = document.getElementById('recentOverview');
  const dates = Object.keys(state.records).sort().reverse().slice(0, 7);

  if (dates.length === 0) {
    container.innerHTML = '<p style="color:var(--muted)">No attendance records yet. Go to “Mark Attendance” to start.</p>';
    return;
  }

  let html = `<table>
    <thead><tr><th>Date</th>`;
  state.employees.forEach(e => {
    html += `<th>${escapeHtml(e.name)}</th>`;
  });
  html += '</tr></thead><tbody>';

  dates.forEach(date => {
    html += `<tr><td>${formatDate(date)}</td>`;
    state.employees.forEach(e => {
      const rec = state.records[date][e.id];
      if (!rec) {
        html += '<td style="color:var(--muted)">—</td>';
      } else {
        const cls = rec.status === 'present' ? 'status-present' :
                    rec.status === 'absent' || rec.status === 'leave' ? 'status-absent' : 'status-half';
        const label = rec.status.charAt(0).toUpperCase() + rec.status.slice(1);
        html += `<td class="${cls}">${label}</td>`;
      }
    });
    html += '</tr>';
  });
  html += '</tbody></table>';
  container.innerHTML = html;
}

// ---------- Reports ----------
function generateReport() {
  const from = document.getElementById('fromDate').value;
  const to = document.getElementById('toDate').value;
  const container = document.getElementById('reportTable');

  if (!from || !to) return;

  // Collect all dates in range that have data
  const dates = Object.keys(state.records)
    .filter(d => d >= from && d <= to)
    .sort();

  if (dates.length === 0) {
    container.innerHTML = '<p style="color:var(--muted)">No records found in this date range.</p>';
    return;
  }

  // Summary per employee
  const summary = {};
  state.employees.forEach(e => {
    summary[e.id] = { present: 0, absent: 0, half: 0, leave: 0, days: 0 };
  });

  dates.forEach(date => {
    state.employees.forEach(e => {
      const rec = state.records[date][e.id];
      if (rec) {
        summary[e.id].days++;
        if (rec.status === 'present') summary[e.id].present++;
        else if (rec.status === 'absent') summary[e.id].absent++;
        else if (rec.status === 'half') summary[e.id].half++;
        else if (rec.status === 'leave') summary[e.id].leave++;
      }
    });
  });

  let html = `<h3 style="margin-bottom:12px;color:var(--silver)">Summary (${formatDate(from)} → ${formatDate(to)})</h3>
  <table>
    <thead>
      <tr>
        <th>Employee</th>
        <th>Days Recorded</th>
        <th>Present</th>
        <th>Half Day</th>
        <th>Absent</th>
        <th>Leave</th>
        <th>Attendance %</th>
      </tr>
    </thead>
    <tbody>`;

  state.employees.forEach(e => {
    const s = summary[e.id];
    const totalWork = s.present + s.half + s.absent; // leave optional
    const pct = totalWork > 0 ? Math.round(((s.present + s.half * 0.5) / totalWork) * 100) : 0;
    html += `<tr>
      <td><strong>${escapeHtml(e.name)}</strong></td>
      <td>${s.days}</td>
      <td class="status-present">${s.present}</td>
      <td class="status-half">${s.half}</td>
      <td class="status-absent">${s.absent}</td>
      <td>${s.leave}</td>
      <td><strong>${pct}%</strong></td>
    </tr>`;
  });
  html += '</tbody></table>';

  // Detailed daily table
  html += `<h3 style="margin:28px 0 12px;color:var(--silver)">Daily Detail</h3>
  <table>
    <thead><tr><th>Date</th>`;
  state.employees.forEach(e => html += `<th>${escapeHtml(e.name)}</th>`);
  html += '</tr></thead><tbody>';

  dates.forEach(date => {
    html += `<tr><td>${formatDate(date)}</td>`;
    state.employees.forEach(e => {
      const rec = state.records[date][e.id];
      if (!rec) {
        html += '<td style="color:var(--muted)">—</td>';
      } else {
        const cls = rec.status === 'present' ? 'status-present' :
                    rec.status === 'absent' || rec.status === 'leave' ? 'status-absent' : 'status-half';
        let text = rec.status.charAt(0).toUpperCase() + rec.status.slice(1);
        if (rec.timeIn && rec.status !== 'absent' && rec.status !== 'leave') {
          text += ` (${rec.timeIn}–${rec.timeOut || '?'})`;
        }
        html += `<td class="${cls}">${text}</td>`;
      }
    });
    html += '</tr>';
  });
  html += '</tbody></table>';

  container.innerHTML = html;
}

function exportCSV() {
  const from = document.getElementById('fromDate').value;
  const to = document.getElementById('toDate').value;
  const dates = Object.keys(state.records)
    .filter(d => d >= from && d <= to)
    .sort();

  if (dates.length === 0) {
    alert('No data to export in this range.');
    return;
  }

  // Header
  let csv = 'Date,Employee,Status,Time In,Time Out,Notes\n';

  dates.forEach(date => {
    state.employees.forEach(e => {
      const rec = state.records[date][e.id];
      if (rec) {
        csv += `"${date}","${e.name}","${rec.status}","${rec.timeIn || ''}","${rec.timeOut || ''}","${(rec.notes || '').replace(/"/g, '""')}"\n`;
      }
    });
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CARTEL_Attendance_${from}_to_${to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- Utils ----------
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
}

// ---------- Tabs ----------
function setupTabs() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });
}

// ---------- Init ----------
function init() {
  loadState();
  setupTabs();

  // Default date
  document.getElementById('attDate').value = todayISO();

  // Event listeners
  document.getElementById('addEmpBtn').addEventListener('click', () => {
    addEmployee(
      document.getElementById('empName').value,
      document.getElementById('empRole').value
    );
  });

  document.getElementById('loadDayBtn').addEventListener('click', loadDay);
  document.getElementById('saveAttBtn').addEventListener('click', saveAttendance);
  document.getElementById('genReportBtn').addEventListener('click', generateReport);
  document.getElementById('exportCsvBtn').addEventListener('click', exportCSV);

  // Pre-seed two placeholder employees if empty (user can edit/remove)
  if (state.employees.length === 0) {
    // Leave empty so user adds their own names
  }

  renderEmployees();
  updateDashboard();
}

document.addEventListener('DOMContentLoaded', init);

// Expose for inline onclick
window.removeEmployee = removeEmployee;
