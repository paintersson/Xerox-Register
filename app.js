let state = {
  printer: 'OLD',
  activeView: 'LOG',
  priceMaps: { OLD: {}, NEW: {} },
  masterItems: [],
  payableJobs: [],
  duesStatusFilter: 'PENDING',
  categoryFilter: 'ALL',
  isNewCustomTask: false,
  wasteTotals: { OLD: 0, NEW: 0 }
};

function getInitials(name) {
  const clean = String(name || '').replace(/\(.*?\)/g, '').trim();
  const parts = clean.split(/\s+/);
  if (!parts.length || !parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function initAcademicYears() {
  const sel = document.getElementById('academicYear');
  const duesSel = document.getElementById('duesYearFilter');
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

    const dOpt = document.createElement('option');
    dOpt.value = label;
    dOpt.textContent = label;
    duesSel.appendChild(dOpt);
  }

  const savedOp = localStorage.getItem('xerox_last_operator');
  if (savedOp) document.getElementById('doneBy').value = savedOp;
}

function saveOperatorPref() {
  const val = document.getElementById('doneBy').value.trim();
  if (val) localStorage.setItem('xerox_last_operator', val);
}

function switchView(viewName) {
  state.activeView = viewName;
  document.getElementById('viewLog').style.display = viewName === 'LOG' ? 'block' : 'none';
  document.getElementById('viewDues').style.display = viewName === 'DUES' ? 'block' : 'none';
  document.getElementById('navLogBtn').classList.toggle('active', viewName === 'LOG');
  document.getElementById('navDuesBtn').classList.toggle('active', viewName === 'DUES');

  if (viewName === 'DUES') renderDuesDashboard();
}

document.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === '1') { e.preventDefault(); selectPrinter('OLD'); }
  if (e.altKey && e.key === '2') { e.preventDefault(); selectPrinter('NEW'); }
});

function selectPrinter(machine) {
  state.printer = machine;
  document.body.className = machine === 'NEW' ? 'theme-new' : '';
  document.getElementById('btnOld').className = 'printer-card' + (machine === 'OLD' ? ' active-old' : '');
  document.getElementById('btnNew').className = 'printer-card' + (machine === 'NEW' ? ' active-new' : '');

  document.getElementById('submitBtnText').textContent =
    `Save to ${APP_CONFIG.PRINTERS[machine].fullName}`;

  const isSmallPrinter = machine === 'NEW'; // Xerox B1025: A4/A5 Monochrome only

  // 1. Restrict unsupported paper sizes (A3 and 12*18) on B1025
  const btnA3 = document.querySelector('#sizeGroup > button[data-val="A3"]');
  const btn1218 = document.querySelector('#sizeGroup > button[data-val="12*18"]');
  const btnA4 = document.querySelector('#sizeGroup > button[data-val="A4"]');

  if (btnA3) btnA3.disabled = isSmallPrinter;
  if (btn1218) btn1218.disabled = isSmallPrinter;

  // If A3 or 12*18 was active when switching to B1025, fall back to A4
  const currentSize = getSegVal('sizeGroup');
  if (isSmallPrinter && (currentSize === 'A3' || currentSize === '12*18') && btnA4) {
    setSeg('sizeGroup', btnA4);
  }

  // 2. Restrict Color mode on B1025 (Monochrome printer only)
  const btnColor = document.querySelector('#colorGroup > button[data-val="COLOR"]');
  const btnBW = document.querySelector('#colorGroup > button[data-val="B/W"]');

  if (btnColor) btnColor.disabled = isSmallPrinter;
  if (isSmallPrinter && getSegVal('colorGroup') === 'COLOR' && btnBW) {
    setSeg('colorGroup', btnBW);
  }

  // 3. Hide A4 Sticker Paper toggle on B1025
  const stickerBar = document.getElementById('stickerBar');
  const stickerCheck = document.getElementById('stickerCheck');
  if (stickerBar && stickerCheck) {
    if (isSmallPrinter) {
      stickerBar.style.display = 'none';
      stickerCheck.checked = false;
      syncStickerUI();
    } else if (getSegVal('sizeGroup') === 'A4') {
      stickerBar.style.display = 'flex';
    }
  }

  recalcCost();
}

function togglePayable() {
  const cb = document.getElementById('payableCheck');
  cb.checked = !cb.checked;
  syncPayableUI();
}

function syncPayableUI() {
  const isPayable = document.getElementById('payableCheck').checked;
  const box = document.getElementById('payableToggleBox');
  const title = document.getElementById('payableText');
  const sub = document.getElementById('payableSub');
  const statusLbl = document.getElementById('billableStatusLabel');

  if (isPayable) {
    box.classList.add('is-payable');
    title.textContent = 'Payable (YES)';
    sub.textContent = 'Added to dues';
    statusLbl.textContent = 'BILLABLE AMOUNT';
    statusLbl.style.color = '#b45309';
  } else {
    box.classList.remove('is-payable');
    title.textContent = 'Free / Office';
    sub.textContent = 'Not billed';
    statusLbl.textContent = 'OFFICE / FREE';
    statusLbl.style.color = '';
  }
  recalcCost();
}

// Contextual A4 Sticker Paper Toggle
function toggleSticker() {
  const cb = document.getElementById('stickerCheck');
  if (!cb) return;
  cb.checked = !cb.checked;
  syncStickerUI();
}

function syncStickerUI() {
  const cb = document.getElementById('stickerCheck');
  const bar = document.getElementById('stickerBar');
  const sub = document.getElementById('stickerSub');
  const singleBtn = document.querySelector('#sideGroup > button[data-val="SINGLE"]');
  const doubleBtn = document.querySelector('#sideGroup > button[data-val="DOUBLE"]');
  if (!cb || !bar || !sub) return;

  if (cb.checked) {
    bar.classList.add('is-sticker');
    sub.textContent = 'Using A4 Sticker rate (Single-sided only)';

    // Force Single side and disable Double side
    if (singleBtn && doubleBtn) {
      singleBtn.classList.add('selected');
      doubleBtn.classList.remove('selected');
      doubleBtn.disabled = true;
    }
  } else {
    bar.classList.remove('is-sticker');
    sub.textContent = 'Standard plain A4 paper';

    // Re-enable Double side
    if (doubleBtn) {
      doubleBtn.disabled = false;
    }
  }
  recalcCost();
}

function getEffectivePaperSize() {
  const baseSize = getSegVal('sizeGroup');
  const cb = document.getElementById('stickerCheck');
  const isSticker = cb ? cb.checked : false;
  return (baseSize === 'A4' && isSticker) ? 'A4 STICKER' : baseSize;
}

function setSeg(groupId, btn) {
  document.querySelectorAll(`#${groupId} > button`).forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');

  if (groupId === 'sizeGroup') {
    const isA4 = btn.dataset.val === 'A4';
    const allowSticker = isA4 && state.printer === 'OLD';
    const stickerBar = document.getElementById('stickerBar');
    const stickerCheck = document.getElementById('stickerCheck');

    if (stickerBar && stickerCheck) {
      if (allowSticker) {
        stickerBar.style.display = 'flex';
      } else {
        stickerBar.style.display = 'none';
        stickerCheck.checked = false;
        syncStickerUI();
      }
    }
  }

  recalcCost();
}

function getSegVal(groupId) {
  return document.querySelector(`#${groupId} > button.selected`).dataset.val;
}

function stepQty(id, delta, minVal) {
  const el = document.getElementById(id);
  el.value = Math.max(minVal, (Number(el.value) || 0) + delta);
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
  const size = getEffectivePaperSize();
  const side = getSegVal('sideGroup');
  const color = getSegVal('colorGroup');
  const comboKey = `${size} ${color} ${side}`.replace(/\s+/g, ' ').trim().toUpperCase();

  const papers = Number(document.getElementById('noOfPapers').value) || 0;
  const wasted = Number(document.getElementById('wastedPapers').value) || 0;
  const activeMap = state.priceMaps[state.printer] || {};
  const rate = activeMap[comboKey] || 0;
  const isPayable = document.getElementById('payableCheck').checked;
  const total = isPayable ? (rate * papers) : 0;

  const oldWaste = (state.wasteTotals.OLD || 0) + (state.printer === 'OLD' ? wasted : 0);
  const newWaste = (state.wasteTotals.NEW || 0) + (state.printer === 'NEW' ? wasted : 0);
  const activeWaste = state.printer === 'OLD' ? oldWaste : newWaste;

  document.getElementById('comboKeyPreview').textContent = comboKey;
  document.getElementById('ratePreview').textContent = `₹${rate.toFixed(2)} × ${papers} pgs`;
  document.getElementById('totalCostPreview').textContent = `₹${total.toFixed(2)}`;
  document.getElementById('wastePreview').textContent =
    `Machine waste total: ${activeWaste} sheets (${wasted} this job)`;

  document.getElementById('wasteOldMini').textContent = `Waste logged: ${oldWaste} sheets`;
  document.getElementById('wasteNewMini').textContent = `Waste logged: ${newWaste} sheets`;
}

function setCategoryFilter(cat, chipBtn) {
  state.categoryFilter = cat;
  document.querySelectorAll('#categoryFilters .filter-chip').forEach(c => c.classList.remove('active'));
  chipBtn.classList.add('active');
  activeComboIndex = 0;
  renderDropdown();
  jobInput.focus();
}

const jobInput = document.getElementById('jobInput');
const comboList = document.getElementById('comboList');
const selectedAvatar = document.getElementById('selectedAvatar');
let activeComboIndex = -1;

function updateInputAvatar(text) {
  const val = text.trim();
  if (!val) {
    selectedAvatar.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;
  } else {
    selectedAvatar.textContent = getInitials(val);
  }
}

jobInput.addEventListener('input', () => {
  activeComboIndex = 0;
  updateInputAvatar(jobInput.value);
  renderDropdown();
});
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
    div.innerHTML = `
      <div class="combo-left">
        <span class="mini-avatar ${tagClass}">${getInitials(item.name)}</span>
        <span>${item.name}</span>
      </div>
      <span class="tag ${tagClass}">${item.type}</span>`;
    div.onclick = () => {
      jobInput.value = item.name;
      updateInputAvatar(item.name);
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
    addDiv.innerHTML = `
      <div class="combo-left">
        <span class="mini-avatar tag-new">+</span>
        <span>Add "<strong>${jobInput.value.trim()}</strong>"</span>
      </div>
      <span class="tag tag-new">New Task</span>`;
    addDiv.onclick = () => {
      jobInput.value = jobInput.value.trim();
      updateInputAvatar(jobInput.value);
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

// =========================================================================
// OFFLINE DETECTION & CONNECTION RECOVERY
// =========================================================================
function setOfflineState(isOffline) {
  const banner = document.getElementById('offlineBanner');
  const dot = document.getElementById('statusDot');
  const badge = document.getElementById('statusBadge');

  if (banner) banner.style.display = isOffline ? 'block' : 'none';

  if (isOffline) {
    dot.className = 'status-dot error';
    badge.style.color = '#dc2626';
    badge.textContent = 'Offline • Waiting for internet';
  }
}

function retryConnection() {
  if (!navigator.onLine) {
    showToast('Still offline — check Wi-Fi or mobile data');
    return;
  }
  setOfflineState(false);
  loadData();
}

window.addEventListener('offline', () => setOfflineState(true));
window.addEventListener('online', () => {
  setOfflineState(false);
  showToast('Back online! Syncing with Google Sheet...');
  loadData();
});

function loadData() {
  const dot = document.getElementById('statusDot');
  const badge = document.getElementById('statusBadge');

  if (!isApiConfigured()) {
    dot.className = 'status-dot error';
    badge.style.color = '#dc2626';
    badge.textContent = 'Set API_URL in config.js first';
    return;
  }

  if (!navigator.onLine) {
    setOfflineState(true);
    return;
  }

  badge.style.color = '';
  badge.textContent = 'Syncing...';

  fetch(APP_CONFIG.API_URL)
    .then(res => res.json())
    .then(res => {
      if (res.status !== 'ok') throw new Error(res.message || 'Failed to load data');
      const data = res.data;

      setOfflineState(false);

      // Normalize Price_Master keys and support both dual priceMaps and legacy single priceMap
      const rawMaps = data.priceMaps || { OLD: data.priceMap || {}, NEW: data.priceMap || {} };
      state.priceMaps = { OLD: {}, NEW: {} };
      ['OLD', 'NEW'].forEach(machineKey => {
        Object.entries(rawMaps[machineKey] || {}).forEach(([k, v]) => {
          const cleanKey = k.replace(/\s+/g, ' ').trim().toUpperCase();
          state.priceMaps[machineKey][cleanKey] = Number(v) || 0;
        });
      });

      state.wasteTotals = data.wasteTotals || { OLD: 0, NEW: 0 };
      state.payableJobs = data.payableJobs || [];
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
        feed.innerHTML = data.recentLogs.map(log => {
          const isPay = String(log.payable).toUpperCase() === 'YES';
          return `
            <div class="log-row">
              <div class="log-left">
                <span class="mini-avatar ${isPay ? 'tag-task' : 'tag-student'}">${getInitials(log.job)}</span>
                <div>
                  <strong>${log.job}</strong> <span class="tag ${isPay ? 'tag-task' : 'tag-student'}">${isPay ? 'Payable' : 'Free'}</span>
                  <div class="log-sub">${log.printer} (#${log.slNo}) • ${log.specs} • ${log.papers} pgs${log.wasted ? ` (+${log.wasted} waste)` : ''}</div>
                </div>
              </div>
              <strong>${isPay ? '₹' + log.cost : '—'}</strong>
            </div>
          `;
        }).join('');
      }

      dot.className = 'status-dot online';
      badge.textContent = `Synced • ${state.masterItems.length} records`;
      recalcCost();
      updateUnpaidBadge();
      renderDuesDashboard();
    })
    .catch(err => {
      if (!navigator.onLine || (err && err.message && err.message.includes('Failed to fetch'))) {
        setOfflineState(true);
      } else {
        dot.className = 'status-dot error';
        badge.style.color = '#dc2626';
        badge.textContent = 'Error: ' + err.message;
      }
    });
}

function handleSubmit(e) {
  e.preventDefault();
  if (!isApiConfigured()) {
    alert('Please paste your Google Apps Script Web App URL inside config.js first.');
    return;
  }

  if (!navigator.onLine) {
    setOfflineState(true);
    showToast('Offline — entry kept on screen until reconnected');
    return;
  }

  const btn = document.getElementById('submitBtn');
  const btnText = document.getElementById('submitBtnText');
  btn.disabled = true;
  btnText.textContent = 'Saving Entry...';

  saveOperatorPref();

  const payload = {
    action: 'NEW_JOB',
    printer: state.printer,
    academicYear: document.getElementById('academicYear').value,
    jobDescription: jobInput.value.trim(),
    isNewCustomTask: state.isNewCustomTask,
    payable: document.getElementById('payableCheck').checked ? 'YES' : 'NO',
    paperSize: getEffectivePaperSize(),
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
      setOfflineState(false);
      showToast(`Saved #${res.data.slNo} to ${res.data.printerLabel}`);
      jobInput.value = '';
      updateInputAvatar('');
      document.getElementById('noOfPapers').value = 1;
      document.getElementById('wastedPapers').value = 0;
      document.getElementById('payableCheck').checked = false;
      syncPayableUI();

      const stickerCheck = document.getElementById('stickerCheck');
      if (stickerCheck) {
        stickerCheck.checked = false;
        syncStickerUI();
      }

      state.isNewCustomTask = false;
      selectPrinter(state.printer);
      btn.disabled = false;
      jobInput.focus();
      loadData();
    })
    .catch(err => {
      if (!navigator.onLine || (err && err.message && err.message.includes('Failed to fetch'))) {
        setOfflineState(true);
        showToast('Connection dropped — entry preserved on screen');
      } else {
        alert('Error saving entry: ' + err.message);
      }
      selectPrinter(state.printer);
      btn.disabled = false;
    });
}

// =========================================================================
// COLLECTIONS & DUES DASHBOARD LOGIC
// =========================================================================
function updateUnpaidBadge() {
  const pendingCount = state.payableJobs.filter(j => j.status !== 'PAID').length;
  document.getElementById('unpaidCountBadge').textContent = pendingCount;
}

function setDuesStatusFilter(status, btn) {
  state.duesStatusFilter = status;
  document.querySelectorAll('#duesStatusFilter .seg-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  renderDuesDashboard();
}

function renderDuesDashboard() {
  const searchQ = (document.getElementById('duesSearchInput').value || '').trim().toLowerCase();
  const yearFilter = document.getElementById('duesYearFilter').value;

  const scopedJobs = state.payableJobs.filter(job => {
    const yearOk = yearFilter === 'ALL' || job.academicYear === yearFilter;
    const searchOk = !searchQ || job.job.toLowerCase().includes(searchQ);
    return yearOk && searchOk;
  });

  let totalPayable = 0, totalCollected = 0, totalDue = 0;
  scopedJobs.forEach(j => {
    totalPayable += j.totalCost;
    totalCollected += j.paidAmount;
    totalDue += j.dueAmount;
  });

  const recoveredPct = totalPayable > 0 ? Math.round((totalCollected / totalPayable) * 100) : 0;
  document.getElementById('kpiTotal').textContent = `₹${totalPayable.toFixed(2)}`;
  document.getElementById('kpiCollected').textContent = `₹${totalCollected.toFixed(2)}`;
  document.getElementById('kpiDue').textContent = `₹${totalDue.toFixed(2)}`;
  document.getElementById('kpiCollectedPct').textContent = `${recoveredPct}%`;

  const ring = document.getElementById('recoveryRing');
  if (ring) {
    ring.style.strokeDashoffset = 251.2 - (251.2 * recoveredPct) / 100;
  }

  const visibleJobs = scopedJobs.filter(job => {
    if (state.duesStatusFilter === 'PENDING') return job.status !== 'PAID';
    if (state.duesStatusFilter === 'PAID') return job.status === 'PAID';
    return true;
  });

  const container = document.getElementById('duesContainer');
  if (!visibleJobs.length) {
    container.innerHTML = `
      <div class="activity-card" style="text-align:center;color:var(--muted);padding:28px;">
        No ${state.duesStatusFilter.toLowerCase()} payable records found.
      </div>`;
    return;
  }

  const groups = {};
  visibleJobs.forEach(job => {
    const key = job.job;
    if (!groups[key]) {
      groups[key] = { name: key, items: [], totalCost: 0, paidAmount: 0, dueAmount: 0 };
    }
    groups[key].items.push(job);
    groups[key].totalCost += job.totalCost;
    groups[key].paidAmount += job.paidAmount;
    groups[key].dueAmount += job.dueAmount;
  });

  container.innerHTML = Object.values(groups).map(group => {
    const isAllPaid = group.dueAmount <= 0;
    const unpaidItems = group.items.filter(i => i.status !== 'PAID');
    const paidRatio = group.totalCost > 0 ? Math.round((group.paidAmount / group.totalCost) * 100) : 100;

    return `
      <div class="person-card ${isAllPaid ? 'settled' : ''}">
        <div class="person-header">
          <div class="person-title-group" style="flex:1; min-width:200px;">
            <div class="person-avatar">${getInitials(group.name)}</div>
            <div style="flex:1;">
              <h3 class="person-title">${group.name}</h3>
              <div class="person-meta">
                ${group.items.length} printout(s) • Paid ₹${group.paidAmount.toFixed(2)} of ₹${group.totalCost.toFixed(2)}
              </div>
              <div class="progress-bar-bg">
                <div class="progress-bar-fill" style="width:${paidRatio}%"></div>
              </div>
            </div>
          </div>

          <div class="person-actions">
            <span class="person-due-badge ${isAllPaid ? 'paid-all' : ''}">
              ${isAllPaid ? 'Settled ✓' : `Due: ₹${group.dueAmount.toFixed(2)}`}
            </span>
            ${!isAllPaid && unpaidItems.length > 1 ? `
              <button type="button" class="btn-settle-all" onclick="settlePersonAll('${group.name.replace(/'/g, "\\'")}')">
                Settle All
              </button>
            ` : ''}
          </div>
        </div>

        <div>
          ${group.items.map(item => {
            const checked = item.status === 'PAID' ? 'checked' : '';
            const uid = `${item.printerKey}_${item.rowNum}`;
            return `
              <div class="due-item-row">
                <div class="due-item-left">
                  <input type="checkbox" class="pay-checkbox" ${checked}
                    onchange="toggleJobFullPaid('${item.printerKey}', ${item.rowNum}, this.checked)" />
                  <div>
                    <div class="due-item-specs">
                      ${item.specs} • ${item.papers} pgs — <strong>₹${item.totalCost.toFixed(2)}</strong>
                    </div>
                    <div class="due-item-date">
                      ${item.printerLabel} (#${item.slNo}) • ${item.timestamp} • Due: <strong>₹${item.dueAmount.toFixed(2)}</strong>
                    </div>
                  </div>
                </div>

                <div class="due-item-right">
                  <span class="status-pill status-${item.status}">${item.status}</span>
                  ${item.status !== 'PAID' ? `
                    <div class="partial-box">
                      <span>₹</span>
                      <input type="number" class="partial-input" id="part_${uid}"
                        min="1" max="${item.dueAmount}" step="any" placeholder="${item.dueAmount}" />
                      <button type="button" class="btn-part-pay"
                        onclick="applyPartialPayment('${item.printerKey}', ${item.rowNum})">
                        + Pay
                      </button>
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function toggleJobFullPaid(printerKey, rowNum, isChecked) {
  if (!navigator.onLine) {
    setOfflineState(true);
    showToast('Offline — reconnect before recording payments');
    renderDuesDashboard();
    return;
  }

  const job = state.payableJobs.find(j => j.printerKey === printerKey && j.rowNum === rowNum);
  if (!job) return;

  const newPaid = isChecked ? job.totalCost : 0;
  job.paidAmount = newPaid;
  job.dueAmount = Number((job.totalCost - newPaid).toFixed(2));
  job.status = isChecked ? 'PAID' : 'UNPAID';

  updateUnpaidBadge();
  renderDuesDashboard();
  showToast(isChecked ? `Marked ₹${job.totalCost.toFixed(2)} Paid` : 'Reverted to Unpaid');

  fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'RECORD_PAYMENT',
      printerKey: printerKey,
      rowNum: rowNum,
      newPaidAmount: newPaid
    })
  }).catch(() => {
    if (!navigator.onLine) setOfflineState(true);
    loadData();
  });
}

function applyPartialPayment(printerKey, rowNum) {
  if (!navigator.onLine) {
    setOfflineState(true);
    showToast('Offline — reconnect before recording payments');
    return;
  }

  const job = state.payableJobs.find(j => j.printerKey === printerKey && j.rowNum === rowNum);
  if (!job) return;

  const inputEl = document.getElementById(`part_${printerKey}_${rowNum}`);
  const addAmount = parseFloat(inputEl.value);
  if (isNaN(addAmount) || addAmount <= 0) {
    alert('Enter a valid amount received.');
    inputEl.focus();
    return;
  }

  const newPaid = Math.min(job.totalCost, Number((job.paidAmount + addAmount).toFixed(2)));
  job.paidAmount = newPaid;
  job.dueAmount = Number((job.totalCost - newPaid).toFixed(2));
  job.status = job.dueAmount === 0 ? 'PAID' : 'PARTIAL';

  updateUnpaidBadge();
  renderDuesDashboard();
  showToast(`Recorded ₹${addAmount.toFixed(2)} (Remaining due: ₹${job.dueAmount.toFixed(2)})`);

  fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'RECORD_PAYMENT',
      printerKey: printerKey,
      rowNum: rowNum,
      newPaidAmount: newPaid
    })
  }).catch(() => {
    if (!navigator.onLine) setOfflineState(true);
    loadData();
  });
}

function settlePersonAll(personName) {
  if (!navigator.onLine) {
    setOfflineState(true);
    showToast('Offline — reconnect before settling dues');
    return;
  }

  const itemsToSettle = state.payableJobs.filter(j => j.job === personName && j.status !== 'PAID');
  if (!itemsToSettle.length) return;

  itemsToSettle.forEach(j => {
    j.paidAmount = j.totalCost;
    j.dueAmount = 0;
    j.status = 'PAID';
  });

  updateUnpaidBadge();
  renderDuesDashboard();
  showToast(`Settled all dues for ${personName}`);

  fetch(APP_CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'SETTLE_BULK',
      items: itemsToSettle.map(i => ({ printerKey: i.printerKey, rowNum: i.rowNum }))
    })
  }).catch(() => {
    if (!navigator.onLine) setOfflineState(true);
    loadData();
  });
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.display = 'block';
  setTimeout(() => { t.style.display = 'none'; }, 3200);
}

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

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

initAcademicYears();
generateAppleTouchPng();
if (!navigator.onLine) setOfflineState(true);
loadData();
