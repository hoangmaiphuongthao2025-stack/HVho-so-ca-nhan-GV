/* =============================================
   utils.js – Tiện ích dùng chung
   ============================================= */

'use strict';

// ---- Cấu hình dayjs ----
dayjs.locale('vi');
dayjs.extend(window.dayjs_plugin_weekOfYear);
dayjs.extend(window.dayjs_plugin_isoWeek);
dayjs.extend(window.dayjs_plugin_customParseFormat);

// ---- Tạo UUID ----
function generateId() {
  return crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

// ---- Tên loại hồ sơ ----
const CATEGORY_LABELS = {
  HOI_DONG:       '🏛️ Họp Hội Đồng',
  TO_CHUYEN_MON:  '📚 Họp Tổ CM',
  HOP_DAU_TUAN:   '📋 Họp Đầu Tuần',
  THOI_KHOA_BIEU: '🗓️ Thời Khóa Biểu',
  GHI_CHU:        '📝 Ghi Chú',
  KHAC:           '📄 Khác',
  CHO_PHAN_LOAI:  '⏳ Chờ Phân Loại',
};
const CATEGORY_SHORT = {
  HOI_DONG:       'Họp HĐ',
  TO_CHUYEN_MON:  'Tổ CM',
  HOP_DAU_TUAN:   'Đầu tuần',
  THOI_KHOA_BIEU: 'TKB',
  GHI_CHU:        'Ghi chú',
  KHAC:           'Khác',
  CHO_PHAN_LOAI:  'Chờ phân loại',
};

// ---- Icon theo loại file ----
function getFileIcon(fileName) {
  const ext = (fileName || '').split('.').pop().toLowerCase();
  const icons = { docx: '📄', doc: '📄', pdf: '📕', txt: '📃', xlsx: '📊', pptx: '📑' };
  return icons[ext] || '📁';
}

// ---- Format ngày hiển thị ----
function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = dayjs(dateStr);
  return d.isValid() ? d.format('DD/MM/YYYY') : dateStr;
}
function formatDateLong(dateStr) {
  if (!dateStr) return '—';
  const d = dayjs(dateStr);
  if (!d.isValid()) return dateStr;
  const days = ['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
  return `${days[d.day()]}, ngày ${d.format('DD/MM/YYYY')}`;
}
function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const d = dayjs(isoStr);
  return d.isValid() ? d.format('HH:mm DD/MM/YYYY') : isoStr;
}

// ---- Tính số tuần ISO ----
function getWeekNumber(dateStr) {
  if (!dateStr) return null;
  const d = dayjs(dateStr);
  return d.isValid() ? d.isoWeek() : null;
}

// ---- Tính tuần trong tháng ----
function getWeekOfMonth(dateStr) {
  if (!dateStr) return null;
  const d = dayjs(dateStr);
  if (!d.isValid()) return null;
  const startOfMonth = d.startOf('month');
  return Math.ceil((d.date() + startOfMonth.day()) / 7);
}

// ---- Tên tháng tiếng Việt ----
function getMonthName(month) {
  return `Tháng ${month}`;
}

// ---- Số tuần trong năm cho nhãn ----
function getWeekLabel(weekNumber, year) {
  return `Tuần ${weekNumber} – ${year}`;
}

// ---- Ngày đầu / cuối tuần ISO ----
function getWeekRange(year, isoWeek) {
  const start = dayjs().year(year).isoWeek(isoWeek).startOf('isoWeek');
  const end = dayjs().year(year).isoWeek(isoWeek).endOf('isoWeek');
  return { start: start.format('DD/MM'), end: end.format('DD/MM/YYYY') };
}

// ---- Tuần hiện tại ----
function getCurrentWeek() {
  return dayjs().isoWeek();
}
function getCurrentYear() {
  return dayjs().year();
}
function getCurrentMonth() {
  return dayjs().month() + 1;
}

// ---- Kiểm tra ngày quá hạn ----
function isOverdue(dateStr) {
  if (!dateStr) return false;
  return dayjs(dateStr).isBefore(dayjs(), 'day');
}
function isDueSoon(dateStr, days = 3) {
  if (!dateStr) return false;
  const d = dayjs(dateStr);
  return d.isAfter(dayjs()) && d.diff(dayjs(), 'day') <= days;
}

// ---- Ngày hôm nay dưới dạng YYYY-MM-DD ----
function todayStr() {
  return dayjs().format('YYYY-MM-DD');
}

// ---- Escape HTML ----
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---- Truncate ----
function truncate(str, maxLen = 80) {
  if (!str) return '';
  return str.length > maxLen ? str.slice(0, maxLen) + '…' : str;
}

// ---- Nhóm mảng theo key ----
function groupBy(arr, keyFn) {
  const map = {};
  for (const item of arr) {
    const k = keyFn(item);
    if (!map[k]) map[k] = [];
    map[k].push(item);
  }
  return map;
}

// ---- Sort mảng hồ sơ ----
function sortDocs(docs, direction = 'newest') {
  return [...docs].sort((a, b) => {
    const da = a.meeting_date || a.created_at || '';
    const db = b.meeting_date || b.created_at || '';
    return direction === 'newest' ? db.localeCompare(da) : da.localeCompare(db);
  });
}

// ---- Thứ trong tuần ----
const THU_LABELS = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7' };
const TIET_LABELS = { 1: 'Tiết 1', 2: 'Tiết 2', 3: 'Tiết 3', 4: 'Tiết 4', 5: 'Tiết 5' };

// ---- Debounce ----
function debounce(fn, delay = 300) {
  let timer;
  return function(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

// ---- Download Blob ----
function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---- Đọc file thành ArrayBuffer ----
function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

// ---- Đọc file thành Text ----
function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsText(file, 'UTF-8');
  });
}

// ---- Định dạng kích thước file ----
function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
