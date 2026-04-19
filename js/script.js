/* ================================================
   FinTrack — Finance Dashboard
   Main Application Logic
   ================================================ */

(function () {
    'use strict';

    // ==============================
    // DATA & STATE
    // ==============================
    const STORAGE_KEYS = {
        salary: 'fintrack_salary',
        expenses: 'fintrack_expenses',
        categories: 'fintrack_categories',
        savingsTarget: 'fintrack_savings_target',
        settings: 'fintrack_settings',
    };

    const DEFAULT_CATEGORIES = [
        { id: 'cat_makan', name: 'bulanan', icon: 'fa-utensils', color: '#00e5ff', isDefault: true },
        { id: 'cat_transport', name: 'Transportasi', icon: 'fa-bus', color: '#7c4dff', isDefault: true },
        { id: 'cat_tagihan', name: 'Tagihan', icon: 'fa-bolt', color: '#ffab00', isDefault: true },
        { id: 'cat_cicilan', name: 'Cicilan / Hutang', icon: 'fa-credit-card', color: '#ff5252', isDefault: true },
        { id: 'cat_hiburan', name: 'Hiburan', icon: 'fa-gamepad', color: '#e040fb', isDefault: true },
        { id: 'cat_tabungan', name: 'Tabungan', icon: 'fa-piggy-bank', color: '#00e676', isDefault: true },
        { id: 'cat_lainnya', name: 'Lain-lain', icon: 'fa-ellipsis', color: '#78909c', isDefault: true },
    ];

    const DEFAULT_SETTINGS = {
        overspendAlert: true,
        spendingAlert: true,
    };

    let state = {
        salary: 0,
        expenses: [],
        categories: [],
        savingsTarget: 0,
        settings: { ...DEFAULT_SETTINGS },
    };

    let pieChart = null;
    let confirmCallback = null;
    let editingExpenseId = null;

    // ==============================
    // HELPERS
    // ==============================
    function generateId() {
        return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);
    }

    function formatRupiah(num) {
        if (num === undefined || num === null || isNaN(num)) return 'Rp 0';
        const abs = Math.abs(num);
        const formatted = abs.toLocaleString('id-ID');
        return (num < 0 ? '-Rp ' : 'Rp ') + formatted;
    }

    function parseRupiahInput(str) {
        if (!str) return 0;
        const cleaned = str.replace(/[^\d]/g, '');
        return parseInt(cleaned, 10) || 0;
    }

    function formatDateDisplay(dateStr) {
        if (!dateStr) return '-';
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function getTodayISO() {
        const d = new Date();
        return d.toISOString().split('T')[0];
    }

    function getCategoryById(id) {
        return state.categories.find(c => c.id === id);
    }

    // ==============================
    // LOCAL STORAGE
    // ==============================
    function saveData() {
        try {
            localStorage.setItem(STORAGE_KEYS.salary, JSON.stringify(state.salary));
            localStorage.setItem(STORAGE_KEYS.expenses, JSON.stringify(state.expenses));
            localStorage.setItem(STORAGE_KEYS.categories, JSON.stringify(state.categories));
            localStorage.setItem(STORAGE_KEYS.savingsTarget, JSON.stringify(state.savingsTarget));
            localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
        } catch (e) {
            console.error('Error saving data:', e);
        }
    }

    function loadData() {
        try {
            const salary = localStorage.getItem(STORAGE_KEYS.salary);
            const expenses = localStorage.getItem(STORAGE_KEYS.expenses);
            const categories = localStorage.getItem(STORAGE_KEYS.categories);
            const savingsTarget = localStorage.getItem(STORAGE_KEYS.savingsTarget);
            const settings = localStorage.getItem(STORAGE_KEYS.settings);

            state.salary = salary ? JSON.parse(salary) : 0;
            state.expenses = expenses ? JSON.parse(expenses) : [];
            state.categories = categories ? JSON.parse(categories) : [...DEFAULT_CATEGORIES];
            state.savingsTarget = savingsTarget ? JSON.parse(savingsTarget) : 0;
            state.settings = settings ? JSON.parse(settings) : { ...DEFAULT_SETTINGS };

            // Ensure categories is never empty
            if (state.categories.length === 0) {
                state.categories = [...DEFAULT_CATEGORIES];
            }
        } catch (e) {
            console.error('Error loading data:', e);
            state.categories = [...DEFAULT_CATEGORIES];
        }
    }

    // ==============================
    // TOAST NOTIFICATIONS
    // ==============================
    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const icons = {
            success: 'fa-circle-check',
            warning: 'fa-triangle-exclamation',
            error: 'fa-circle-xmark',
            info: 'fa-circle-info',
        };

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.innerHTML = `
            <i class="fas ${icons[type] || icons.info}"></i>
            <span class="toast-message">${message}</span>
            <button class="toast-close" aria-label="Tutup">&times;</button>
        `;

        container.appendChild(toast);

        const closeBtn = toast.querySelector('.toast-close');
        closeBtn.addEventListener('click', () => removeToast(toast));

        setTimeout(() => removeToast(toast), 4000);
    }

    function removeToast(toast) {
        if (!toast || !toast.parentNode) return;
        toast.classList.add('toast-out');
        setTimeout(() => {
            if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 300);
    }

    // ==============================
    // CONFIRM DIALOG
    // ==============================
    function showConfirm(title, message, callback) {
        const overlay = document.getElementById('modal-confirm');
        document.getElementById('confirm-title').textContent = title;
        document.getElementById('confirm-message').textContent = message;
        confirmCallback = callback;
        overlay.classList.remove('hidden');
    }

    function closeConfirm() {
        document.getElementById('modal-confirm').classList.add('hidden');
        confirmCallback = null;
    }

    // ==============================
    // NAVIGATION
    // ==============================
    const sectionTitles = {
        dashboard: { title: 'Dashboard', subtitle: 'Ringkasan keuangan Anda bulan ini' },
        expenses: { title: 'Pengeluaran', subtitle: 'Kelola dan catat pengeluaran harian' },
        categories: { title: 'Kategori', subtitle: 'Atur kategori pengeluaran Anda' },
        history: { title: 'Riwayat', subtitle: 'Lihat riwayat transaksi lengkap' },
        settings: { title: 'Pengaturan', subtitle: 'Konfigurasi aplikasi Anda' },
    };

    function navigateTo(section) {
        // Update nav items
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.section === section);
        });

        // Update sections
        document.querySelectorAll('.content-section').forEach(sec => {
            sec.classList.remove('active');
        });
        const target = document.getElementById(`section-${section}`);
        if (target) target.classList.add('active');

        // Update top bar
        const info = sectionTitles[section];
        if (info) {
            document.getElementById('page-title').textContent = info.title;
            document.getElementById('page-subtitle').textContent = info.subtitle;
        }

        // Close sidebar on mobile
        closeSidebar();

        // Re-render section-specific content
        if (section === 'dashboard') renderDashboard();
        if (section === 'expenses') { renderExpenseList(); populateCategorySelect(); }
        if (section === 'categories') renderCategoryList();
        if (section === 'history') { renderHistory(); populateFilterCategorySelect(); }
        if (section === 'settings') renderSettings();
    }

    // ==============================
    // SIDEBAR
    // ==============================
    function openSidebar() {
        document.getElementById('sidebar').classList.add('open');
        getOrCreateOverlay().classList.add('active');
    }

    function closeSidebar() {
        document.getElementById('sidebar').classList.remove('open');
        const overlay = document.querySelector('.sidebar-overlay');
        if (overlay) overlay.classList.remove('active');
    }

    function getOrCreateOverlay() {
        let overlay = document.querySelector('.sidebar-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'sidebar-overlay';
            document.body.appendChild(overlay);
            overlay.addEventListener('click', closeSidebar);
        }
        return overlay;
    }

    // ==============================
    // RUPIAH INPUT FORMATTING
    // ==============================
    function setupRupiahInput(input) {
        input.addEventListener('input', function () {
            const raw = this.value.replace(/[^\d]/g, '');
            if (raw === '') {
                this.value = '';
                return;
            }
            const num = parseInt(raw, 10);
            this.value = num.toLocaleString('id-ID');
        });
    }

    // ==============================
    // POPULATE CATEGORY SELECTS
    // ==============================
    function populateCategorySelect(selectId = 'expense-category') {
        const select = document.getElementById(selectId);
        if (!select) return;
        const currentVal = select.value;
        select.innerHTML = '<option value="">Pilih Kategori</option>';
        state.categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat.id;
            opt.textContent = cat.name;
            select.appendChild(opt);
        });
        if (currentVal) select.value = currentVal;
    }

    function populateFilterCategorySelect() {
        const select = document.getElementById('filter-category');
        if (!select) return;
        const currentVal = select.value;
        select.innerHTML = '<option value="">Semua Kategori</option>';
        state.categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat.id;
            opt.textContent = cat.name;
            select.appendChild(opt);
        });
        if (currentVal) select.value = currentVal;
    }

    // ==============================
    // DASHBOARD RENDERING
    // ==============================
    function renderDashboard() {
        const totalExpense = state.expenses.reduce((sum, e) => sum + e.amount, 0);
        const balance = state.salary - totalExpense;
        const savingsExpenses = state.expenses
            .filter(e => e.categoryId === 'cat_tabungan')
            .reduce((sum, e) => sum + e.amount, 0);

        // Summary cards
        document.getElementById('dashboard-income').textContent = formatRupiah(state.salary);
        document.getElementById('dashboard-expense').textContent = formatRupiah(totalExpense);
        document.getElementById('dashboard-balance').textContent = formatRupiah(balance);
        document.getElementById('dashboard-savings').textContent = formatRupiah(savingsExpenses);

        // Budget progress
        const pct = state.salary > 0 ? Math.min((totalExpense / state.salary) * 100, 100) : 0;
        const pctValue = state.salary > 0 ? (totalExpense / state.salary) * 100 : 0;
        document.getElementById('budget-percentage').textContent = pctValue.toFixed(1) + '%';
        const fill = document.getElementById('budget-progress-fill');
        fill.style.width = Math.min(pct, 100) + '%';
        fill.classList.remove('warning', 'danger');
        if (pctValue >= 100) fill.classList.add('danger');
        else if (pctValue >= 80) fill.classList.add('warning');

        document.getElementById('budget-used').textContent = formatRupiah(totalExpense);
        document.getElementById('budget-remaining').textContent = formatRupiah(Math.max(balance, 0));

        // Warning
        const warningBanner = document.getElementById('warning-banner');
        if (state.salary > 0 && totalExpense > state.salary && state.settings.overspendAlert) {
            warningBanner.classList.remove('hidden');
            document.getElementById('warning-message').textContent =
                `Pengeluaran Anda melebihi gaji sebesar ${formatRupiah(totalExpense - state.salary)}!`;
        } else {
            warningBanner.classList.add('hidden');
        }

        // Spending alert (>80%)
        if (state.salary > 0 && pctValue >= 80 && pctValue < 100 && state.settings.spendingAlert) {
            // Only show once per session via sessionStorage
            if (!sessionStorage.getItem('fintrack_80_alert_shown')) {
                showToast(`⚠️ Pengeluaran sudah mencapai ${pctValue.toFixed(0)}% dari gaji Anda!`, 'warning');
                sessionStorage.setItem('fintrack_80_alert_shown', '1');
            }
        }

        // Pie chart
        renderPieChart();

        // Category breakdown
        renderCategoryBreakdown(totalExpense);

        // Recent transactions
        renderRecentTransactions();

        // Savings widget (sidebar)
        updateSavingsWidget();
    }

    function renderPieChart() {
        const canvas = document.getElementById('pie-chart');
        const emptyMsg = document.getElementById('pie-chart-empty');

        // Group expenses by category
        const catTotals = {};
        state.expenses.forEach(e => {
            if (!catTotals[e.categoryId]) catTotals[e.categoryId] = 0;
            catTotals[e.categoryId] += e.amount;
        });

        const entries = Object.entries(catTotals).filter(([, v]) => v > 0);

        if (entries.length === 0) {
            canvas.classList.add('hidden');
            emptyMsg.classList.remove('hidden');
            if (pieChart) {
                pieChart.destroy();
                pieChart = null;
            }
            return;
        }

        canvas.classList.remove('hidden');
        emptyMsg.classList.add('hidden');

        const labels = entries.map(([catId]) => {
            const cat = getCategoryById(catId);
            return cat ? cat.name : 'Lainnya';
        });
        const data = entries.map(([, v]) => v);
        const colors = entries.map(([catId]) => {
            const cat = getCategoryById(catId);
            return cat ? cat.color : '#78909c';
        });

        if (pieChart) {
            pieChart.data.labels = labels;
            pieChart.data.datasets[0].data = data;
            pieChart.data.datasets[0].backgroundColor = colors;
            pieChart.update();
        } else {
            pieChart = new Chart(canvas, {
                type: 'doughnut',
                data: {
                    labels,
                    datasets: [{
                        data,
                        backgroundColor: colors,
                        borderColor: 'transparent',
                        borderWidth: 0,
                        hoverOffset: 8,
                    }],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '65%',
                    plugins: {
                        legend: {
                            display: true,
                            position: 'bottom',
                            labels: {
                                color: '#8892b0',
                                font: { family: 'Inter', size: 11 },
                                padding: 14,
                                usePointStyle: true,
                                pointStyleWidth: 10,
                            },
                        },
                        tooltip: {
                            backgroundColor: '#1a1f2e',
                            titleColor: '#e8eaf6',
                            bodyColor: '#8892b0',
                            borderColor: '#1e2a3a',
                            borderWidth: 1,
                            cornerRadius: 8,
                            padding: 12,
                            callbacks: {
                                label: function (ctx) {
                                    const val = ctx.parsed;
                                    const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                                    const pct = ((val / total) * 100).toFixed(1);
                                    return ` ${formatRupiah(val)} (${pct}%)`;
                                },
                            },
                        },
                    },
                },
            });
        }
    }

    function renderCategoryBreakdown(totalExpense) {
        const container = document.getElementById('category-breakdown-list');
        const catTotals = {};
        state.expenses.forEach(e => {
            if (!catTotals[e.categoryId]) catTotals[e.categoryId] = 0;
            catTotals[e.categoryId] += e.amount;
        });

        const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);

        if (entries.length === 0) {
            container.innerHTML = '<p class="chart-empty">Belum ada data</p>';
            return;
        }

        container.innerHTML = entries.map(([catId, amount]) => {
            const cat = getCategoryById(catId);
            const name = cat ? cat.name : 'Lainnya';
            const color = cat ? cat.color : '#78909c';
            const pct = totalExpense > 0 ? ((amount / totalExpense) * 100).toFixed(1) : 0;
            return `
                <div class="cat-breakdown-item">
                    <div class="cat-dot" style="background:${color}"></div>
                    <div class="cat-breakdown-info">
                        <div class="cat-breakdown-name">${name}</div>
                        <div class="cat-breakdown-bar">
                            <div class="cat-breakdown-fill" style="width:${pct}%;background:${color}"></div>
                        </div>
                    </div>
                    <div class="cat-breakdown-amount">
                        ${formatRupiah(amount)}
                        <div class="cat-breakdown-pct">${pct}%</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderRecentTransactions() {
        const container = document.getElementById('recent-transactions-list');
        const sorted = [...state.expenses].sort((a, b) => {
            const da = new Date(a.date);
            const db = new Date(b.date);
            if (db - da !== 0) return db - da;
            return b.createdAt - a.createdAt;
        });
        const recent = sorted.slice(0, 5);

        if (recent.length === 0) {
            container.innerHTML = '<p class="empty-state">Belum ada transaksi</p>';
            return;
        }

        container.innerHTML = recent.map(exp => {
            const cat = getCategoryById(exp.categoryId);
            const catName = cat ? cat.name : 'Lainnya';
            const catColor = cat ? cat.color : '#78909c';
            const catIcon = cat ? cat.icon : 'fa-ellipsis';
            return `
                <div class="transaction-item">
                    <div class="expense-icon" style="background:${catColor}20; color:${catColor}">
                        <i class="fas ${catIcon}"></i>
                    </div>
                    <div class="expense-details">
                        <div class="expense-name">${escapeHtml(exp.name)}</div>
                        <div class="expense-meta">
                            <span><i class="fas fa-tag"></i> ${escapeHtml(catName)}</span>
                            <span><i class="fas fa-calendar"></i> ${formatDateDisplay(exp.date)}</span>
                        </div>
                    </div>
                    <div class="expense-amount">-${formatRupiah(exp.amount)}</div>
                </div>
            `;
        }).join('');
    }

    function updateSavingsWidget() {
        const savingsExpenses = state.expenses
            .filter(e => e.categoryId === 'cat_tabungan')
            .reduce((sum, e) => sum + e.amount, 0);
        const target = state.savingsTarget;
        const pct = target > 0 ? Math.min((savingsExpenses / target) * 100, 100) : 0;

        // Sidebar widget
        const sidebarFill = document.getElementById('sidebar-savings-fill');
        const sidebarInfo = document.getElementById('sidebar-savings-info');
        if (sidebarFill) sidebarFill.style.width = pct + '%';
        if (sidebarInfo) sidebarInfo.textContent = `${formatRupiah(savingsExpenses)} / ${formatRupiah(target)}`;

        // Settings page
        const settingsFill = document.getElementById('settings-savings-fill');
        const settingsDetail = document.getElementById('settings-savings-detail');
        if (settingsFill) settingsFill.style.width = pct + '%';
        if (settingsDetail) settingsDetail.textContent = `Tabungan: ${formatRupiah(savingsExpenses)} dari target ${formatRupiah(target)} (${pct.toFixed(0)}%)`;
    }

    // ==============================
    // EXPENSE MANAGEMENT
    // ==============================
    function addExpense(data) {
        const expense = {
            id: generateId(),
            name: data.name,
            categoryId: data.categoryId,
            amount: data.amount,
            date: data.date,
            note: data.note || '',
            createdAt: Date.now(),
        };
        state.expenses.push(expense);
        saveData();
        showToast(`Pengeluaran "${expense.name}" berhasil ditambahkan`, 'success');
        renderDashboard();
        renderExpenseList();
    }

    function updateExpense(id, data) {
        const idx = state.expenses.findIndex(e => e.id === id);
        if (idx === -1) return;
        state.expenses[idx] = { ...state.expenses[idx], ...data };
        saveData();
        showToast('Pengeluaran berhasil diperbarui', 'success');
        renderDashboard();
        renderExpenseList();
    }

    function deleteExpense(id) {
        const exp = state.expenses.find(e => e.id === id);
        if (!exp) return;
        showConfirm(
            'Hapus Pengeluaran',
            `Apakah Anda yakin ingin menghapus "${exp.name}"?`,
            () => {
                state.expenses = state.expenses.filter(e => e.id !== id);
                saveData();
                showToast('Pengeluaran berhasil dihapus', 'info');
                renderDashboard();
                renderExpenseList();
                renderHistory();
            }
        );
    }

    function renderExpenseList() {
        const container = document.getElementById('expense-list');
        const sorted = [...state.expenses].sort((a, b) => {
            const da = new Date(a.date);
            const db = new Date(b.date);
            if (db - da !== 0) return db - da;
            return b.createdAt - a.createdAt;
        });

        if (sorted.length === 0) {
            container.innerHTML = '<p class="empty-state">Belum ada pengeluaran yang ditambahkan</p>';
            return;
        }

        container.innerHTML = sorted.map(exp => {
            const cat = getCategoryById(exp.categoryId);
            const catName = cat ? cat.name : 'Lainnya';
            const catColor = cat ? cat.color : '#78909c';
            const catIcon = cat ? cat.icon : 'fa-ellipsis';
            const noteHtml = exp.note ? `<div class="expense-note">📝 ${escapeHtml(exp.note)}</div>` : '';
            return `
                <div class="expense-item" data-id="${exp.id}">
                    <div class="expense-icon" style="background:${catColor}20; color:${catColor}">
                        <i class="fas ${catIcon}"></i>
                    </div>
                    <div class="expense-details">
                        <div class="expense-name">${escapeHtml(exp.name)}</div>
                        <div class="expense-meta">
                            <span><i class="fas fa-tag"></i> ${escapeHtml(catName)}</span>
                            <span><i class="fas fa-calendar"></i> ${formatDateDisplay(exp.date)}</span>
                        </div>
                        ${noteHtml}
                    </div>
                    <div class="expense-amount">-${formatRupiah(exp.amount)}</div>
                    <div class="expense-actions">
                        <button class="btn btn-icon" onclick="FinTrack.editExpense('${exp.id}')" title="Edit">
                            <i class="fas fa-pen"></i>
                        </button>
                        <button class="btn btn-icon btn-delete" onclick="FinTrack.deleteExpense('${exp.id}')" title="Hapus">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    function openEditExpenseModal(id) {
        const exp = state.expenses.find(e => e.id === id);
        if (!exp) return;
        editingExpenseId = id;

        populateCategorySelect('edit-expense-category');

        document.getElementById('edit-expense-id').value = id;
        document.getElementById('edit-expense-name').value = exp.name;
        document.getElementById('edit-expense-category').value = exp.categoryId;
        document.getElementById('edit-expense-amount').value = exp.amount.toLocaleString('id-ID');
        document.getElementById('edit-expense-date').value = exp.date;
        document.getElementById('edit-expense-note').value = exp.note || '';

        document.getElementById('modal-edit-expense').classList.remove('hidden');
    }

    function closeEditExpenseModal() {
        document.getElementById('modal-edit-expense').classList.add('hidden');
        editingExpenseId = null;
    }

    // ==============================
    // CATEGORY MANAGEMENT
    // ==============================
    function addCategory(data) {
        const exists = state.categories.find(c => c.name.toLowerCase() === data.name.toLowerCase());
        if (exists) {
            showToast('Kategori dengan nama tersebut sudah ada', 'warning');
            return;
        }
        const category = {
            id: generateId(),
            name: data.name,
            icon: data.icon || 'fa-ellipsis',
            color: data.color || '#00e5ff',
            isDefault: false,
        };
        state.categories.push(category);
        saveData();
        showToast(`Kategori "${category.name}" berhasil ditambahkan`, 'success');
        renderCategoryList();
        populateCategorySelect();
    }

    function deleteCategory(id) {
        const cat = getCategoryById(id);
        if (!cat) return;
        if (cat.isDefault) {
            showToast('Kategori default tidak dapat dihapus', 'warning');
            return;
        }
        const hasExpenses = state.expenses.some(e => e.categoryId === id);
        const message = hasExpenses
            ? `Kategori "${cat.name}" memiliki pengeluaran terkait. Pengeluaran akan dipindahkan ke "Lain-lain". Lanjutkan?`
            : `Apakah Anda yakin ingin menghapus kategori "${cat.name}"?`;

        showConfirm('Hapus Kategori', message, () => {
            if (hasExpenses) {
                state.expenses.forEach(e => {
                    if (e.categoryId === id) e.categoryId = 'cat_lainnya';
                });
            }
            state.categories = state.categories.filter(c => c.id !== id);
            saveData();
            showToast('Kategori berhasil dihapus', 'info');
            renderCategoryList();
            populateCategorySelect();
            renderDashboard();
        });
    }

    function openEditCategoryModal(id) {
        const cat = getCategoryById(id);
        if (!cat) return;

        document.getElementById('edit-category-id').value = id;
        document.getElementById('edit-category-name').value = cat.name;
        document.getElementById('edit-category-color').value = cat.color;

        document.getElementById('modal-edit-category').classList.remove('hidden');
    }

    function closeEditCategoryModal() {
        document.getElementById('modal-edit-category').classList.add('hidden');
    }

    function renderCategoryList() {
        const container = document.getElementById('category-list');
        if (state.categories.length === 0) {
            container.innerHTML = '<p class="empty-state">Belum ada kategori</p>';
            return;
        }

        container.innerHTML = state.categories.map(cat => {
            const expCount = state.expenses.filter(e => e.categoryId === cat.id).length;
            const deleteBtn = cat.isDefault
                ? ''
                : `<button class="btn btn-icon btn-delete" onclick="FinTrack.deleteCategory('${cat.id}')" title="Hapus"><i class="fas fa-trash"></i></button>`;
            return `
                <div class="category-item">
                    <div class="category-dot" style="background:${cat.color}; box-shadow: 0 0 8px ${cat.color}40"></div>
                    <i class="fas ${cat.icon}" style="color:${cat.color}; width: 20px; text-align:center;"></i>
                    <span class="category-name">${escapeHtml(cat.name)}</span>
                    <span class="category-badge">${expCount} transaksi</span>
                    <div class="expense-actions">
                        <button class="btn btn-icon" onclick="FinTrack.editCategory('${cat.id}')" title="Edit">
                            <i class="fas fa-pen"></i>
                        </button>
                        ${deleteBtn}
                    </div>
                </div>
            `;
        }).join('');
    }

    // ==============================
    // HISTORY & FILTERING
    // ==============================
    function renderHistory(filters = {}) {
        const container = document.getElementById('history-list');
        let filtered = [...state.expenses];

        if (filters.dateStart) {
            filtered = filtered.filter(e => e.date >= filters.dateStart);
        }
        if (filters.dateEnd) {
            filtered = filtered.filter(e => e.date <= filters.dateEnd);
        }
        if (filters.category) {
            filtered = filtered.filter(e => e.categoryId === filters.category);
        }

        filtered.sort((a, b) => {
            const da = new Date(a.date);
            const db = new Date(b.date);
            if (db - da !== 0) return db - da;
            return b.createdAt - a.createdAt;
        });

        if (filtered.length === 0) {
            container.innerHTML = '<p class="empty-state">Tidak ada transaksi ditemukan</p>';
            return;
        }

        // Group by date
        const grouped = {};
        filtered.forEach(exp => {
            if (!grouped[exp.date]) grouped[exp.date] = [];
            grouped[exp.date].push(exp);
        });

        let html = '';
        Object.entries(grouped).forEach(([date, expenses]) => {
            const dayTotal = expenses.reduce((s, e) => s + e.amount, 0);
            html += `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0 6px;border-bottom:1px solid var(--border);margin-top:8px;">
                <strong style="font-size:0.82rem;color:var(--text-secondary);">${formatDateDisplay(date)}</strong>
                <span style="font-size:0.78rem;color:var(--danger);font-weight:600;">-${formatRupiah(dayTotal)}</span>
            </div>`;
            expenses.forEach(exp => {
                const cat = getCategoryById(exp.categoryId);
                const catName = cat ? cat.name : 'Lainnya';
                const catColor = cat ? cat.color : '#78909c';
                const catIcon = cat ? cat.icon : 'fa-ellipsis';
                const noteHtml = exp.note ? `<div class="expense-note">📝 ${escapeHtml(exp.note)}</div>` : '';
                html += `
                    <div class="expense-item" data-id="${exp.id}">
                        <div class="expense-icon" style="background:${catColor}20; color:${catColor}">
                            <i class="fas ${catIcon}"></i>
                        </div>
                        <div class="expense-details">
                            <div class="expense-name">${escapeHtml(exp.name)}</div>
                            <div class="expense-meta">
                                <span><i class="fas fa-tag"></i> ${escapeHtml(catName)}</span>
                            </div>
                            ${noteHtml}
                        </div>
                        <div class="expense-amount">-${formatRupiah(exp.amount)}</div>
                        <div class="expense-actions">
                            <button class="btn btn-icon" onclick="FinTrack.editExpense('${exp.id}')" title="Edit">
                                <i class="fas fa-pen"></i>
                            </button>
                            <button class="btn btn-icon btn-delete" onclick="FinTrack.deleteExpense('${exp.id}')" title="Hapus">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                `;
            });
        });

        container.innerHTML = html;
    }

    // ==============================
    // SETTINGS
    // ==============================
    function renderSettings() {
        const salaryInput = document.getElementById('salary-input');
        if (state.salary > 0) salaryInput.value = state.salary.toLocaleString('id-ID');

        const savingsInput = document.getElementById('savings-target-input');
        if (state.savingsTarget > 0) savingsInput.value = state.savingsTarget.toLocaleString('id-ID');

        document.getElementById('toggle-overspend').checked = state.settings.overspendAlert;
        document.getElementById('toggle-spending-alert').checked = state.settings.spendingAlert;

        updateSavingsWidget();
    }

    // ==============================
    // CSV EXPORT
    // ==============================
    function exportCSV(expenses) {
        if (expenses.length === 0) {
            showToast('Tidak ada data untuk di-export', 'warning');
            return;
        }

        const headers = ['Nama', 'Kategori', 'Nominal', 'Tanggal', 'Catatan'];
        const rows = expenses.map(e => {
            const cat = getCategoryById(e.categoryId);
            return [
                `"${e.name}"`,
                `"${cat ? cat.name : 'Lainnya'}"`,
                e.amount,
                e.date,
                `"${e.note || ''}"`,
            ].join(',');
        });

        const csv = [headers.join(','), ...rows].join('\n');
        const bom = '\uFEFF'; // UTF-8 BOM for Excel compatibility
        const blob = new Blob([bom + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `fintrack_export_${getTodayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Data berhasil di-export ke CSV!', 'success');
    }

    // ==============================
    // SECURITY: Escape HTML
    // ==============================
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ==============================
    // EVENT LISTENERS
    // ==============================
    function initEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', e => {
                e.preventDefault();
                navigateTo(item.dataset.section);
            });
        });

        // Sidebar toggle
        document.getElementById('menu-toggle').addEventListener('click', openSidebar);
        document.getElementById('sidebar-close').addEventListener('click', closeSidebar);

        // Quick add button
        document.getElementById('btn-quick-add').addEventListener('click', () => {
            navigateTo('expenses');
            setTimeout(() => document.getElementById('expense-name').focus(), 300);
        });

        // View all transactions
        document.getElementById('view-all-transactions').addEventListener('click', e => {
            e.preventDefault();
            navigateTo('history');
        });

        // Expense form
        const expenseForm = document.getElementById('expense-form');
        expenseForm.addEventListener('submit', e => {
            e.preventDefault();
            const name = document.getElementById('expense-name').value.trim();
            const categoryId = document.getElementById('expense-category').value;
            const amount = parseRupiahInput(document.getElementById('expense-amount').value);
            const date = document.getElementById('expense-date').value;
            const note = document.getElementById('expense-note').value.trim();

            if (!name || !categoryId || !amount || !date) {
                showToast('Mohon lengkapi semua field yang wajib diisi', 'error');
                return;
            }

            addExpense({ name, categoryId, amount, date, note });
            expenseForm.reset();
            document.getElementById('expense-date').value = getTodayISO();
        });

        // Set default date
        document.getElementById('expense-date').value = getTodayISO();

        // Edit expense form
        document.getElementById('edit-expense-form').addEventListener('submit', e => {
            e.preventDefault();
            const id = document.getElementById('edit-expense-id').value;
            const name = document.getElementById('edit-expense-name').value.trim();
            const categoryId = document.getElementById('edit-expense-category').value;
            const amount = parseRupiahInput(document.getElementById('edit-expense-amount').value);
            const date = document.getElementById('edit-expense-date').value;
            const note = document.getElementById('edit-expense-note').value.trim();

            if (!name || !categoryId || !amount || !date) {
                showToast('Mohon lengkapi semua field yang wajib diisi', 'error');
                return;
            }

            updateExpense(id, { name, categoryId, amount, date, note });
            closeEditExpenseModal();
        });

        // Edit expense modal close
        document.getElementById('modal-edit-close').addEventListener('click', closeEditExpenseModal);
        document.getElementById('btn-cancel-edit').addEventListener('click', closeEditExpenseModal);
        document.getElementById('modal-edit-expense').addEventListener('click', e => {
            if (e.target === e.currentTarget) closeEditExpenseModal();
        });

        // Category form
        document.getElementById('category-form').addEventListener('submit', e => {
            e.preventDefault();
            const name = document.getElementById('category-name').value.trim();
            const icon = document.getElementById('category-icon').value;
            const color = document.getElementById('category-color').value;

            if (!name) {
                showToast('Nama kategori harus diisi', 'error');
                return;
            }

            addCategory({ name, icon, color });
            document.getElementById('category-name').value = '';
        });

        // Edit category form
        document.getElementById('edit-category-form').addEventListener('submit', e => {
            e.preventDefault();
            const id = document.getElementById('edit-category-id').value;
            const name = document.getElementById('edit-category-name').value.trim();
            const color = document.getElementById('edit-category-color').value;

            if (!name) {
                showToast('Nama kategori harus diisi', 'error');
                return;
            }

            const cat = getCategoryById(id);
            if (cat) {
                cat.name = name;
                cat.color = color;
                saveData();
                showToast('Kategori berhasil diperbarui', 'success');
                renderCategoryList();
                populateCategorySelect();
                renderDashboard();
            }
            closeEditCategoryModal();
        });

        document.getElementById('modal-cat-edit-close').addEventListener('click', closeEditCategoryModal);
        document.getElementById('btn-cancel-cat-edit').addEventListener('click', closeEditCategoryModal);
        document.getElementById('modal-edit-category').addEventListener('click', e => {
            if (e.target === e.currentTarget) closeEditCategoryModal();
        });

        // Filter
        document.getElementById('btn-apply-filter').addEventListener('click', () => {
            const dateStart = document.getElementById('filter-date-start').value;
            const dateEnd = document.getElementById('filter-date-end').value;
            const category = document.getElementById('filter-category').value;
            renderHistory({ dateStart, dateEnd, category });
        });

        document.getElementById('btn-clear-filter').addEventListener('click', () => {
            document.getElementById('filter-date-start').value = '';
            document.getElementById('filter-date-end').value = '';
            document.getElementById('filter-category').value = '';
            renderHistory();
        });

        // Settings: Save salary
        document.getElementById('btn-save-salary').addEventListener('click', () => {
            const val = parseRupiahInput(document.getElementById('salary-input').value);
            if (val <= 0) {
                showToast('Masukkan jumlah gaji yang valid', 'error');
                return;
            }
            state.salary = val;
            saveData();
            showToast(`Gaji berhasil disimpan: ${formatRupiah(val)}`, 'success');
            renderDashboard();
            sessionStorage.removeItem('fintrack_80_alert_shown');
        });

        // Settings: Save savings target
        document.getElementById('btn-save-savings-target').addEventListener('click', () => {
            const val = parseRupiahInput(document.getElementById('savings-target-input').value);
            state.savingsTarget = val;
            saveData();
            showToast(`Target tabungan disimpan: ${formatRupiah(val)}`, 'success');
            updateSavingsWidget();
        });

        // Settings: Toggles
        document.getElementById('toggle-overspend').addEventListener('change', function () {
            state.settings.overspendAlert = this.checked;
            saveData();
        });

        document.getElementById('toggle-spending-alert').addEventListener('change', function () {
            state.settings.spendingAlert = this.checked;
            saveData();
        });

        // Settings: Reset
        document.getElementById('btn-reset-expenses').addEventListener('click', () => {
            showConfirm('Reset Pengeluaran', 'Semua data pengeluaran akan dihapus. Tindakan ini tidak dapat dibatalkan. Lanjutkan?', () => {
                state.expenses = [];
                saveData();
                showToast('Semua pengeluaran berhasil direset', 'info');
                renderDashboard();
                renderExpenseList();
                renderHistory();
            });
        });

        document.getElementById('btn-reset-all').addEventListener('click', () => {
            showConfirm('Reset Semua Data', 'SEMUA data termasuk gaji, kategori, dan pengeluaran akan dihapus. Lanjutkan?', () => {
                state.salary = 0;
                state.expenses = [];
                state.categories = [...DEFAULT_CATEGORIES];
                state.savingsTarget = 0;
                state.settings = { ...DEFAULT_SETTINGS };
                saveData();
                sessionStorage.removeItem('fintrack_80_alert_shown');
                showToast('Semua data berhasil direset', 'info');
                renderSettings();
                renderDashboard();
            });
        });

        // Confirm dialog
        document.getElementById('btn-confirm-yes').addEventListener('click', () => {
            if (confirmCallback) confirmCallback();
            closeConfirm();
        });
        document.getElementById('btn-confirm-cancel').addEventListener('click', closeConfirm);
        document.getElementById('modal-confirm-close').addEventListener('click', closeConfirm);
        document.getElementById('modal-confirm').addEventListener('click', e => {
            if (e.target === e.currentTarget) closeConfirm();
        });

        // Export CSV
        document.getElementById('btn-export-csv').addEventListener('click', () => {
            exportCSV(state.expenses);
        });

        document.getElementById('btn-export-history-csv').addEventListener('click', () => {
            // Use current filters
            const dateStart = document.getElementById('filter-date-start').value;
            const dateEnd = document.getElementById('filter-date-end').value;
            const category = document.getElementById('filter-category').value;

            let filtered = [...state.expenses];
            if (dateStart) filtered = filtered.filter(e => e.date >= dateStart);
            if (dateEnd) filtered = filtered.filter(e => e.date <= dateEnd);
            if (category) filtered = filtered.filter(e => e.categoryId === category);

            exportCSV(filtered);
        });

        // Rupiah input formatting
        setupRupiahInput(document.getElementById('expense-amount'));
        setupRupiahInput(document.getElementById('edit-expense-amount'));
        setupRupiahInput(document.getElementById('salary-input'));
        setupRupiahInput(document.getElementById('savings-target-input'));

        // Keyboard: Escape closes modals
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                closeEditExpenseModal();
                closeEditCategoryModal();
                closeConfirm();
            }
        });
    }

    // ==============================
    // INITIALIZATION
    // ==============================
    function init() {
        loadData();
        initEventListeners();
        populateCategorySelect();
        populateCategorySelect('edit-expense-category');
        renderDashboard();
    }

    // Expose public API for inline onclick handlers
    window.FinTrack = {
        editExpense: openEditExpenseModal,
        deleteExpense: deleteExpense,
        editCategory: openEditCategoryModal,
        deleteCategory: deleteCategory,
    };

    // Run on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
