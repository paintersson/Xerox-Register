let state = {
  printer: 'OLD',
  priceMap: {},
  masterItems: [],
  categoryFilter: 'ALL',
  isNewCustomTask: false,
  wasteTotals: { OLD: 0, NEW: 0 }
};

function initAcademicYears() {
  const sel = document.getElementById('academicYear');
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const activeStartYear = currentMonth >= 3 ? currentYear : currentYear - 1;

  for (let y = 2025; y <= 2032; y++) {
    const label = `${y}-${String(y + 1).slice(-2)}`;
    const opt = document.createElement('option');
    opt.value = label;
    opt.textContent = label;
    if (y === activeStartYear) opt.selected = true;
    sel.appendChild(opt);
  }

  const savedOp = localStorage.getItem('xerox_last_operator');
  if (savedOp) document.getElementById('doneBy').value = savedOp;
}

function saveOperatorPref() {
  const val = document.getElementById('doneBy').value.trim();
  if (val) localStorage.setItem('xerox_last_operator', val);
}

// Keyboard shortcuts: Alt+1 for Old Machine, Alt+2 for New Machine
document.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === '1') { e.preventDefault(); selectPrinter('OLD'); }
  if (e.altKey && e.key === '2') { e.preventDefault(); selectPrinter('NEW'); }
});

function selectPrinter(machine) {
  state.printer = machine;
  document.body.className = machine === 'NEW' ? 'theme-new' : '';
  document.getElementById('btnOld').className = 'printer-card' + (machine === 'OLD' ? ' active-old' : '');
  document.getElementById('btnNew').className = 'printer-card' + (machine === 'NEW' ? ' active-new' : '');

  const btn = document.getElementById('submitBtn');
  btn.textContent = `Save Entry to ${APP_CONFIG.PRINTERS[machine].fullName}`;
  recalcCost();
}

// Payable Toggle
function togglePayable() {
  const cb = document.getElementById('payableCheck');
  cb.checked = !cb.checked;
  syncPayableUI();
}

function syncPayableUI() {
  const isPayable = document.getElementById('payableCheck').checked;
  const box = document.getElementById('payableToggleBox');
  const label = document.getElementById('payableText');
  if (isPayable) {
    box.classList.add('is-payable');
    label.textContent = 'Payable (Yes)';
  } else {
    box.classList.remove('is-payable');
    label.textContent = 'Free / Office';
  }
}

// Segmented Controls
function setSeg(groupId, btn) {
  document.querySelectorAll(`#${groupId} .seg-btn`).forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  recalcCost();
}

function getSegVal(groupId) {
  return document.querySelector(`#${groupId} .seg-btn.selected`).dataset.val;
}

// Quantity Steppers & Quick Chips
function stepQty(id, delta, minVal) {
  const el = document.getElementById(id);
  const next = Math.max(minVal, (Number(el.value) || 0) + delta);
  el.value = next;
  recalcCost();
}

function addQty(id, amount) {
  const el = document.getElementById(id);
  el.value = (Number(el.value) || 0) + amount;
  recalcCost();
}

function setQty(id, val) {
  document.getElementById(id).value = val;
  recalcCost();
}

function recalcCost() {
  const size = getSegVal('sizeGroup');
  const side = getSegVal('sideGroup');
  const color = getSegVal('colorGroup');
  const comboKey = `${size} ${color} ${side}`.toUpperCase();

  const papers = Number(document.getElementById('noOfPapers').value) || 0;
  const wasted = Number(document.getElementById('wastedPapers').value) || 0;
  const rate = state.priceMap[comboKey] || 0;
  const total = rate * papers;

  const baseMachineWaste = state.wasteTotals[state.printer] || 0;
  const projectedWaste = baseMachineWaste + wasted;
  const machineLabel = APP_CONFIG.PRINTERS[state.printer].label;

  document.getElementById('comboKeyPreview').textContent = comboKey;
  document.getElementById('ratePreview').textContent = `₹${rate.toFixed(2)}`;
  document.getElementById('qtyPreview').textContent = papers;
  document.getElementById('totalCostPreview').textContent = `₹${total.toFixed(2)}`;

  document.getElementById('wastePreview').textContent =
    `Wasted: ${wasted} (excluded from total • ${machineLabel} total waste: ${projectedWaste})`;
  document.getElementById('accumulatedWasteBadge').textContent =
    `Waste (${machineLabel}): ${projectedWaste} sheets`;
}

// Category Filter Chips
function setCategoryFilter(cat, chipBtn) {
  state.categoryFilter = cat;
  document.querySelectorAll('#categoryFilters .filter-chip').forEach(c => c.classList.remove('active'));
  chipBtn.classList.add('active');
  activeComboIndex = 0;
  renderDropdown();
  jobInput.focus();
}

// Keyboard-Navigable Combobox
const jobInput = document.getElementById('jobInput');
const comboList = document.getElementById('comboList');
let activeComboIndex = -1;

jobInput.addEventListener('input', () => { activeComboIndex = 0; renderDropdown(); });
jobInput.addEventListener('focus', () => { activeComboIndex = 0; renderDropdown(); });

jobInput.addEventListener('keydown', (e) => {
  const items = comboList.querySelectorAll('.combo-item');
  if (comboList.style.display === 'none' || !items.length) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeComboIndex = (activeComboIndex + 1) % items.length;
    updateComboHighlight(items);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeComboIndex = (activeComboIndex - 1 + items.length) % items.length;
    updateComboHighlight(items);
  } else if (e.key === 'Enter') {
    if (activeComboIndex >= 0 && items[activeComboIndex]) {
      e.preventDefault();
      items[activeComboIndex].click();
    }
  } else if (e.key === 'Escape') {
    comboList.style.display = 'none';
    activeComboIndex = -1;
  }
});

function updateComboHighlight(items) {
  items.forEach((el, idx) => {
    if (idx === activeComboIndex) {
      el.classList.add('active');
      el.scrollIntoView({ block: 'nearest' });
    } else {
      el.classList.remove('active');
    }
  });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.field-combo') && !e.target.closest('#categoryFilters')) {
    comboList.style.display = 'none';
    activeComboIndex = -1;
  }
});

function renderDropdown() {
  const q = jobInput.value.trim().toLowerCase();
  comboList.innerHTML = '';

  const matches = state.masterItems
    .filter(item => {
      const catOk = state.categoryFilter === 'ALL' || item.type === state.categoryFilter;
      return catOk && item.name.toLowerCase().includes(q);
    })
    .slice(0, 30);

  matches.forEach(item => {
    const div = document.createElement('div');
    div.className = 'combo-item';
    const tagClass = item.type === 'Student' ? 'tag-student' : (item.type === 'Staff' ? 'tag-staff' : 'tag-task');
    div.innerHTML = `<span>${item.name}</span><span class="tag ${tagClass}">${item.type}</span>`;
    div.onclick = () => {
      jobInput.value = item.name;
      state.isNewCustomTask = false;
      comboList.style.display = 'none';
      activeComboIndex = -1;
    };
    comboList.appendChild(div);
  });

  const exactExists = state.masterItems.some(i => i.name.toLowerCase() === q);
  if (q.length > 1 && !exactExists) {
    const addDiv = document.createElement('div');
    addDiv.className = 'combo-item';
    addDiv.innerHTML = `<span>+ Add "<strong>${jobInput.value.trim()}</strong>" as Custom Task</span><span class="tag tag-new">New Task</span>`;
    addDiv.onclick = () => {
      jobInput.value = jobInput.value.trim();
      state.isNewCustomTask = true;
      comboList.style.display = 'none';
      activeComboIndex = -1;
    };
    comboList.appendChild(addDiv);
  }

  const renderedItems = comboList.querySelectorAll('.combo-item');
  if (renderedItems.length) {
    comboList.style.display = 'block';
    if (activeComboIndex >= renderedItems.length) activeComboIndex = 0;
    updateComboHighlight(renderedItems);
  } else {
    comboList.style.display = 'none';
  }
}

function isApiConfigured() {
  return APP_CONFIG.API_URL && !APP_CONFIG.API_URL.includes('YOUR_DEPLOYMENT_ID');
}

function loadData() {
  const dot = document.getElementById('statusDot');
  const badge = document.getElementById('statusBadge');

  if (!isApiConfigured()) {
    dot.className = 'status-dot error';
    badge.style.color = '#dc2626';
    badge.textContent = 'Set API_URL in config.js first';
    return;
  }

  badge.style.color = '';
  badge.textContent = 'Syncing with Sheet...';

  fetch(APP_CONFIG.API_URL)
    .then(res => res.json())
    .then(res => {
      if (res.status !== 'ok') throw new Error(res.message || 'Failed to load data');
      const data = res.data;

      state.priceMap = data.priceMap || {};
      state.wasteTotals = data.wasteTotals || { OLD: 0, NEW: 0 };
      state.masterItems = [
        ...data.customTasks.map(name => ({ name, type: 'Task' })),
        ...data.staff.map(name => ({ name, type: 'Staff' })),
        ...data.students.map(name => ({ name, type: 'Student' }))
      ];

      const dl = document.getElementById('operatorList');
      dl.innerHTML = '';
      data.doneByList.forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        dl.appendChild(opt);
      });

      const feed = document.getElementById('recentFeed');
      if (!data.recentLogs.length) {
        feed.innerHTML = '<span style="color:var(--muted);font-size:0.84rem;">No entries logged yet.</span>';
      } else {
        feed.innerHTML = data.recentLogs.map(log => `
          <div class="log-row">
            <div>
              <strong>${log.job}</strong> <span class="tag ${log.payable === 'Yes' ? 'tag-task' : 'tag-student'}">${log.payable === 'Yes' ? 'Payable' : 'Free'}</span>
              <div class="log-sub">${log.printer} (#${log.slNo}) • ${log.specs} • ${log.papers} pgs${log.wasted ? ` (+${log.wasted} waste)` : ''} • ${log.timestamp}</div>
            </div>
            <strong>₹${log.cost}</strong>
          </div>
        `).join('');
      }

      dot.className = 'status-dot online';
      badge.textContent = `Synced • ${state.masterItems.length} records`;
      recalcCost();
    })
    .catch(err => {
      dot.className = 'status-dot error';
      badge.style.color = '#dc2626';
      badge.textContent = 'Error: ' + err.message;
    });
}

function handleSubmit(e) {
  e.preventDefault();
  if (!isApiConfigured()) {
    alert('Please paste your Google Apps Script Web App URL inside config.js first.');
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = 'Saving Entry...';

  saveOperatorPref();

  const payload = {
    printer: state.printer,
    academicYear: document.getElementById('academicYear').value,
    jobDescription: jobInput.value.trim(),
    isNewCustomTask: state.isNewCustomTask,
    payable: document.getElementById('payableCheck').checked ? 'Yes' : 'No',
    paperSize: getSegVal('sizeGroup'),
    sides: getSegVal('sideGroup'),
    colorMode: getSegVal('colorGroup'),
    noOfPapers: document.getElementById('noOfPapers').value,
    wastedPapers: document.getElementById('wastedPapers').value,
    doneBy: document.getElementById('doneBy').value.trim()
  };

  fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  })
    .then(res => res.json())
    .then(res => {
      if (res.status !== 'ok') throw new Error(res.message || 'Save failed');
      showToast(`Saved #${res.data.slNo} to ${res.data.printerLabel}`);
      jobInput.value = '';
      document.getElementById('noOfPapers').value = 1;
      document.getElementById('wastedPapers').value = 0;
      document.getElementById('payableCheck').checked = false;
      syncPayableUI();
      state.isNewCustomTask = false;
      selectPrinter(state.printer);
      btn.disabled = false;
      jobInput.focus();
      loadData();
    })
    .catch(err => {
      alert('Error saving entry: ' + err.message);
      selectPrinter(state.printer);
      btn.disabled = false;
    });
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.display = 'block';
  setTimeout(() => { t.style.display = 'none'; }, 3200);
}

initAcademicYears();
loadData();

function generateAppleTouchPng() {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 512, 512);
    const touchLink = document.getElementById('appleTouchIcon');
    if (touchLink) touchLink.href = canvas.toDataURL('image/png');
  };
  img.src = 'icon.svg';
}

generateAppleTouchPng();
