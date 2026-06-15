const STORAGE_KEY = "ledger.records.v1";

const typeMeta = {
  income: { label: "收入", sign: 1 },
  expense: { label: "支出", sign: -1 },
  debt: { label: "欠款", sign: 1 },
  repayment: { label: "还款", sign: -1 },
};

let records = loadRecords();

const elements = {
  navItems: document.querySelectorAll(".nav-item"),
  views: {
    records: document.querySelector("#recordsView"),
    people: document.querySelector("#peopleView"),
    summary: document.querySelector("#summaryView"),
  },
  openCreate: document.querySelector("#openCreate"),
  exportData: document.querySelector("#exportData"),
  importData: document.querySelector("#importData"),
  recordDialog: document.querySelector("#recordDialog"),
  recordForm: document.querySelector("#recordForm"),
  closeDialog: document.querySelector("#closeDialog"),
  cancelDialog: document.querySelector("#cancelDialog"),
  dialogTitle: document.querySelector("#dialogTitle"),
  recordId: document.querySelector("#recordId"),
  nameInput: document.querySelector("#nameInput"),
  amountInput: document.querySelector("#amountInput"),
  recordTypeInput: document.querySelector("#recordTypeInput"),
  dateInput: document.querySelector("#dateInput"),
  noteInput: document.querySelector("#noteInput"),
  recordRows: document.querySelector("#recordRows"),
  emptyRecords: document.querySelector("#emptyRecords"),
  emptyPeople: document.querySelector("#emptyPeople"),
  searchInput: document.querySelector("#searchInput"),
  typeFilter: document.querySelector("#typeFilter"),
  totalBalance: document.querySelector("#totalBalance"),
  incomeTotal: document.querySelector("#incomeTotal"),
  expenseTotal: document.querySelector("#expenseTotal"),
  personCount: document.querySelector("#personCount"),
  personGrid: document.querySelector("#personGrid"),
  categoryList: document.querySelector("#categoryList"),
  recentRecords: document.querySelector("#recentRecords"),
  storageStatus: document.querySelector("#storageStatus"),
};

function loadRecords() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return seedRecords();

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function seedRecords() {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: crypto.randomUUID(),
      name: "张三",
      amount: 120,
      type: "income",
      date: today,
      note: "示例收入",
      createdAt: Date.now(),
    },
    {
      id: crypto.randomUUID(),
      name: "李四",
      amount: 35.5,
      type: "expense",
      date: today,
      note: "示例支出",
      createdAt: Date.now() - 1000,
    },
  ];
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  elements.storageStatus.textContent = "已同步";
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  navigator.serviceWorker.register("./service-worker.js").catch(() => {
    elements.storageStatus.textContent = "离线缓存未启用";
  });
}

function money(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    minimumFractionDigits: 2,
  }).format(value);
}

function signedAmount(record) {
  return record.amount * typeMeta[record.type].sign;
}

function currentFilters() {
  return {
    query: elements.searchInput.value.trim().toLowerCase(),
    type: elements.typeFilter.value,
  };
}

function filteredRecords() {
  const { query, type } = currentFilters();
  return records
    .filter((record) => {
      const matchesType = type === "all" || record.type === type;
      const haystack = `${record.name} ${record.note || ""}`.toLowerCase();
      return matchesType && (!query || haystack.includes(query));
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function renderMetrics() {
  const income = records
    .filter((record) => record.type === "income" || record.type === "debt")
    .reduce((sum, record) => sum + record.amount, 0);
  const expense = records
    .filter((record) => record.type === "expense" || record.type === "repayment")
    .reduce((sum, record) => sum + record.amount, 0);
  const people = new Set(records.map((record) => record.name.trim()).filter(Boolean));

  elements.totalBalance.textContent = money(income - expense);
  elements.incomeTotal.textContent = money(income);
  elements.expenseTotal.textContent = money(expense);
  elements.personCount.textContent = people.size;
}

function renderRecords() {
  const visibleRecords = filteredRecords();
  elements.recordRows.innerHTML = "";

  visibleRecords.forEach((record) => {
    const row = document.createElement("tr");
    const amount = signedAmount(record);
    const amountClass = amount < 0 ? "negative" : "positive";

    row.innerHTML = `
      <td data-label="姓名">${escapeHtml(record.name)}</td>
      <td data-label="类型"><span class="tag">${typeMeta[record.type].label}</span></td>
      <td data-label="金额" class="amount ${amountClass}">${money(amount)}</td>
      <td data-label="日期">${record.date}</td>
      <td data-label="备注">${escapeHtml(record.note || "-")}</td>
      <td data-label="操作">
        <div class="actions">
          <button class="text-button" type="button" data-action="edit" data-id="${record.id}">编辑</button>
          <button class="text-button danger" type="button" data-action="delete" data-id="${record.id}">删除</button>
        </div>
      </td>
    `;

    elements.recordRows.appendChild(row);
  });

  elements.emptyRecords.classList.toggle("visible", visibleRecords.length === 0);
}

function renderPeople() {
  const people = records.reduce((map, record) => {
    const key = record.name.trim();
    if (!key) return map;

    const current = map.get(key) || { name: key, total: 0, count: 0 };
    current.total += signedAmount(record);
    current.count += 1;
    map.set(key, current);
    return map;
  }, new Map());

  const peopleList = Array.from(people.values()).sort((a, b) => b.total - a.total);
  elements.personGrid.innerHTML = "";

  peopleList.forEach((person) => {
    const card = document.createElement("article");
    const amountClass = person.total < 0 ? "negative" : "positive";
    card.className = "person-card";
    card.innerHTML = `
      <header>
        <div>
          <h3>${escapeHtml(person.name)}</h3>
          <small>${person.count} 条记录</small>
        </div>
        <span class="tag">累计</span>
      </header>
      <strong class="amount ${amountClass}">${money(person.total)}</strong>
    `;
    elements.personGrid.appendChild(card);
  });

  elements.emptyPeople.classList.toggle("visible", peopleList.length === 0);
}

function renderSummary() {
  const categories = Object.entries(typeMeta).map(([type, meta]) => {
    const total = records
      .filter((record) => record.type === type)
      .reduce((sum, record) => sum + record.amount, 0);
    return { type, label: meta.label, total };
  });

  elements.categoryList.innerHTML = categories
    .map(
      (category) => `
        <div class="category-row">
          <div>
            <strong>${category.label}</strong>
            <small>${category.type}</small>
          </div>
          <span class="amount">${money(category.total)}</span>
        </div>
      `,
    )
    .join("");

  const recent = records
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);

  elements.recentRecords.innerHTML =
    recent.length > 0
      ? recent
          .map(
            (record) => `
              <div class="recent-row">
                <div>
                  <strong>${escapeHtml(record.name)}</strong>
                  <small>${record.date} · ${typeMeta[record.type].label}</small>
                </div>
                <span class="amount ${signedAmount(record) < 0 ? "negative" : "positive"}">${money(signedAmount(record))}</span>
              </div>
            `,
          )
          .join("")
      : '<div class="empty-state visible"><h3>暂无记录</h3><p>新增账目后，这里会显示最近 5 条。</p></div>';
}

function renderAll() {
  renderMetrics();
  renderRecords();
  renderPeople();
  renderSummary();
}

function openRecordDialog(record) {
  const isEditing = Boolean(record);
  elements.dialogTitle.textContent = isEditing ? "编辑账目" : "新增账目";
  elements.recordId.value = record?.id || "";
  elements.nameInput.value = record?.name || "";
  elements.amountInput.value = record?.amount || "";
  elements.recordTypeInput.value = record?.type || "income";
  elements.dateInput.value = record?.date || new Date().toISOString().slice(0, 10);
  elements.noteInput.value = record?.note || "";
  elements.recordDialog.showModal();
  elements.nameInput.focus();
}

function closeRecordDialog() {
  elements.recordDialog.close();
  elements.recordForm.reset();
}

function upsertRecord(event) {
  event.preventDefault();

  const id = elements.recordId.value;
  const amount = Number(elements.amountInput.value);
  if (!Number.isFinite(amount) || amount < 0) {
    elements.amountInput.setCustomValidity("金额必须是大于或等于 0 的数字");
    elements.amountInput.reportValidity();
    return;
  }
  elements.amountInput.setCustomValidity("");

  const payload = {
    name: elements.nameInput.value.trim(),
    amount,
    type: elements.recordTypeInput.value,
    date: elements.dateInput.value,
    note: elements.noteInput.value.trim(),
  };

  if (id) {
    records = records.map((record) =>
      record.id === id ? { ...record, ...payload, updatedAt: Date.now() } : record,
    );
  } else {
    records = [
      {
        id: crypto.randomUUID(),
        ...payload,
        createdAt: Date.now(),
      },
      ...records,
    ];
  }

  saveRecords();
  renderAll();
  closeRecordDialog();
}

function deleteRecord(id) {
  const record = records.find((item) => item.id === id);
  if (!record) return;

  const confirmed = window.confirm(`确认删除 ${record.name} 的这条账目吗？`);
  if (!confirmed) return;

  records = records.filter((item) => item.id !== id);
  saveRecords();
  renderAll();
}

function exportRecords() {
  const payload = {
    app: "ledger",
    version: 1,
    exportedAt: new Date().toISOString(),
    records,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function importRecords(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const data = JSON.parse(String(reader.result));
      const importedRecords = Array.isArray(data) ? data : data.records;
      if (!Array.isArray(importedRecords)) {
        throw new Error("Invalid backup");
      }

      const confirmed = window.confirm("导入会覆盖当前手机里的账目数据，确认继续吗？");
      if (!confirmed) return;

      records = importedRecords
        .filter((record) => record.name && Number.isFinite(Number(record.amount)))
        .map((record) => ({
          id: record.id || crypto.randomUUID(),
          name: String(record.name).trim(),
          amount: Number(record.amount),
          type: typeMeta[record.type] ? record.type : "income",
          date: record.date || new Date().toISOString().slice(0, 10),
          note: record.note || "",
          createdAt: record.createdAt || Date.now(),
          updatedAt: record.updatedAt,
        }));
      saveRecords();
      renderAll();
    } catch {
      window.alert("导入失败，请选择之前导出的 ledger 备份文件。");
    } finally {
      elements.importData.value = "";
    }
  });
  reader.readAsText(file);
}

function switchView(viewName) {
  elements.navItems.forEach((item) => {
    item.classList.toggle("active", item.dataset.view === viewName);
  });

  Object.entries(elements.views).forEach(([name, view]) => {
    view.classList.toggle("active", name === viewName);
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

elements.navItems.forEach((item) => {
  item.addEventListener("click", () => switchView(item.dataset.view));
});

elements.openCreate.addEventListener("click", () => openRecordDialog());
elements.closeDialog.addEventListener("click", closeRecordDialog);
elements.cancelDialog.addEventListener("click", closeRecordDialog);
elements.recordForm.addEventListener("submit", upsertRecord);
elements.exportData.addEventListener("click", exportRecords);
elements.importData.addEventListener("change", importRecords);
elements.searchInput.addEventListener("input", renderRecords);
elements.typeFilter.addEventListener("change", renderRecords);

elements.recordRows.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const record = records.find((item) => item.id === button.dataset.id);
  if (button.dataset.action === "edit" && record) openRecordDialog(record);
  if (button.dataset.action === "delete") deleteRecord(button.dataset.id);
});

saveRecords();
registerServiceWorker();
renderAll();
