/* ==========================================================================
   APP.JS – LOGIC SỔ TAY HỒ SƠ GIÁO VIÊN & SỔ ĐIỂM EXCEL & GHI SỔ ĐẦU BÀI TỰ ĐỘNG
   ========================================================================== */

'use strict';

const CATEGORY_MAP = {
  HOP_HOI_DONG:         '1. Họp Hội Đồng',
  HOP_TO_CHUYEN_MON:    '2. Họp Tổ Chuyên Môn',
  HOP_DAU_TUAN:         '3. Họp Đầu Tuần',
  THOI_KHOA_BIEU:       '4. Thời Khóa Biểu',
  VAN_BAN_CONG_VAN:     '5. Văn Bản – Công Văn',
  KE_HOACH_CA_NHAN:     '6. Kế Hoạch Cá Nhân',
  GIAO_AN_CHUYEN_MON:   '7. Giáo Án & Chuyên Môn',
  SO_DIEM:              '8. Sổ Điểm',
  GHI_SO_DAU_BAI:       '9. Ghi Sổ Đầu Bài'
};

const State = {
  currentView: 'dashboard',
  currentCategory: 'HOP_HOI_DONG',
  pendingTargetCategory: 'HOP_HOI_DONG',
  currentViewDocId: null,
  isFullscreen: false,
  sdbSession: 'SANG',
  sdbDate: '2026-09-07',
  catDate: '2026-09-07',
  catWeek: 1,
  catFilterWeek: 'ALL',
  academicYear: '2026-2027',
  soDiemClass: '6A',
  activeTkbPhase: 1,
  modalTkbSession: 'SANG'
};

window.addEventListener('DOMContentLoaded', async () => {
  setupFileInputEventListener();
  setupDragAndDrop();
  initAcademicWeeks();
  await initTeachingPlansAndTkbPhases();
  initSdbView();
  await updateDashboardCounts();
  navigateTo('dashboard');
});

/* ==========================================================================
   XỬ LÝ THỜI GIAN & HỆ THỐNG 38 TUẦN THEO TỪNG NĂM HỌC
   ========================================================================== */

function getAcademicStartDatesMap() {
  return {
    '2026-2027': new Date(2026, 8, 7),  // Thứ 2, 07/09/2026
    '2027-2028': new Date(2027, 8, 6),  // Thứ 2, 06/09/2027
    '2028-2029': new Date(2028, 8, 4),  // Thứ 2, 04/09/2028
    '2029-2030': new Date(2029, 8, 3),  // Thứ 2, 03/09/2029
    '2030-2031': new Date(2030, 8, 2)   // Thứ 2, 02/09/2030
  };
}

function getAcademicStartDate() {
  const map = getAcademicStartDatesMap();
  return map[State.academicYear] || new Date(2026, 8, 7);
}

function parseDateIso(dateStr) {
  if (!dateStr) return getAcademicStartDate();
  const parts = dateStr.split('-');
  return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
}

function getWeekDateRange(weekNum) {
  const start = getAcademicStartDate();
  const weekStart = new Date(start.getTime() + (weekNum - 1) * 7 * 24 * 60 * 60 * 1000);
  const weekEnd = new Date(weekStart.getTime() + 6 * 24 * 60 * 60 * 1000);

  const formatDate = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const formatIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return {
    startStr: formatDate(weekStart),
    endStr: formatDate(weekEnd),
    startIso: formatIso(weekStart),
    endIso: formatIso(weekEnd)
  };
}

function getWeekNumFromDate(dateStr) {
  if (!dateStr) return 1;
  const d = parseDateIso(dateStr);
  const start = getAcademicStartDate();

  const diffTime = d.getTime() - start.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 3600 * 24));
  let weekNum = Math.floor(diffDays / 7) + 1;

  if (weekNum < 1 || isNaN(weekNum)) weekNum = 1;
  if (weekNum > 38) weekNum = 38;
  return weekNum;
}

async function onAcademicYearChange(selectedYear) {
  State.academicYear = selectedYear;

  const topbarSelect = document.getElementById('global-academic-year-select');
  const heroSelect = document.getElementById('dash-academic-year-select');

  if (topbarSelect) topbarSelect.value = selectedYear;
  if (heroSelect) heroSelect.value = selectedYear;

  const start = getAcademicStartDate();
  const yearStr = selectedYear.replace('-', ' - ');
  State.sdbDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
  State.catDate = State.sdbDate;
  State.catWeek = 1;

  const subTitleEl = document.getElementById('dash-academic-year-subtitle');
  if (subTitleEl) subTitleEl.textContent = `SỔ TAY LƯU TRỮ HỒ SƠ CÁ NHÂN GIÁO VIÊN - NĂM HỌC ${yearStr} (38 TUẦN)`;

  initAcademicWeeks();
  await initTeachingPlansAndTkbPhases();
  initSdbView();

  await updateDashboardCounts();
  await renderSdbHistory();
  await renderSchoolTkbArea();
  await loadGradebookForClass(State.soDiemClass);

  if (State.currentCategory && State.currentCategory !== 'SO_DIEM') {
    await renderCategoryDocs(State.currentCategory);
  }

  showToast(`Đã chuyển sang Dữ liệu & Hồ sơ Năm học ${yearStr}!`, 'success');
}

function initAcademicWeeks() {
  const tkbSelect = document.getElementById('tkb-week-select');
  const sdbSelect = document.getElementById('sdb-week-select');
  const catSelect = document.getElementById('cat-week-select');

  let optionsHtml = '';
  for (let w = 1; w <= 38; w++) {
    const range = getWeekDateRange(w);
    optionsHtml += `<option value="${w}">Tuần ${w} (${range.startStr} - ${range.endStr})</option>`;
  }

  if (tkbSelect) tkbSelect.innerHTML = optionsHtml;
  if (sdbSelect) sdbSelect.innerHTML = optionsHtml;
  if (catSelect) catSelect.innerHTML = optionsHtml;

  const currentWeek = getWeekNumFromDate(State.sdbDate);

  if (tkbSelect) tkbSelect.value = String(currentWeek);
  if (sdbSelect) sdbSelect.value = String(currentWeek);
  if (catSelect) catSelect.value = String(currentWeek);

  updateTkbWeekInfoBadge(currentWeek);
  updateCatWeekInfoBadge(currentWeek);
}

function updateTkbWeekInfoBadge(weekNum) {
  const badge = document.getElementById('tkb-week-info-badge');
  if (badge) {
    const range = getWeekDateRange(weekNum);
    badge.textContent = `Tuần ${weekNum}: ${range.startStr} - ${range.endStr}`;
  }
}

function updateCatWeekInfoBadge(weekNum) {
  const badge = document.getElementById('cat-week-info-badge');
  if (badge) {
    const range = getWeekDateRange(weekNum);
    badge.textContent = `Tuần ${weekNum}: ${range.startStr} - ${range.endStr}`;
  }
}

function onTkbWeekChange(weekNum) {
  const w = parseInt(weekNum, 10);
  const range = getWeekDateRange(w);
  const tkbDateInput = document.getElementById('tkb-date-input');
  if (tkbDateInput) tkbDateInput.value = range.startIso;
  updateTkbWeekInfoBadge(w);
}

function onTkbDateChange(dateVal) {
  const w = getWeekNumFromDate(dateVal);
  const tkbSelect = document.getElementById('tkb-week-select');
  if (tkbSelect) tkbSelect.value = String(w);
  updateTkbWeekInfoBadge(w);
}

function onSdbWeekSelectChange(weekNum) {
  const w = parseInt(weekNum, 10);
  const range = getWeekDateRange(w);
  const sdbDateInput = document.getElementById('sdb-date-input');
  if (sdbDateInput) {
    sdbDateInput.value = range.startIso;
    onSdbDateChange(range.startIso);
  }
}

function onCategoryWeekChange(weekNum) {
  const w = parseInt(weekNum, 10);
  State.catWeek = w;
  const range = getWeekDateRange(w);
  State.catDate = range.startIso;

  const dateInput = document.getElementById('cat-date-input');
  if (dateInput) dateInput.value = range.startIso;

  updateCatWeekInfoBadge(w);
  renderCategoryDocs(State.currentCategory);
}

function onCategoryDateChange(dateVal) {
  State.catDate = dateVal;
  const w = getWeekNumFromDate(dateVal);
  State.catWeek = w;

  const catSelect = document.getElementById('cat-week-select');
  if (catSelect) catSelect.value = String(w);

  updateCatWeekInfoBadge(w);
  renderCategoryDocs(State.currentCategory);
}

/* ==========================================================================
   KẾ HOẠCH BÀI DẠY (PPCT) & THỜI KHÓA BIỂU CÁ NHÂN THEO GIAI ĐOẠN 8 TUẦN
   ========================================================================== */

function getDefaultSamplePlans() {
  const initialSlots = [
    { key: 'Slot1', name: 'Vật Lý Khối 6', locked: true },
    { key: 'Slot2', name: 'Hóa Học Khối 8', locked: true },
    { key: 'Slot3', name: 'Hóa Học Khối 9', locked: true },
    { key: 'Slot4', name: '', locked: false },
    { key: 'Slot5', name: '', locked: false },
    { key: 'Slot6', name: '', locked: false },
    { key: 'Slot7', name: '', locked: false },
    { key: 'Slot8', name: '', locked: false },
    { key: 'Slot9', name: '', locked: false }
  ];

  const sampleTitles = {
    'Vật Lý Khối 6': [
      'Mở đầu về Khoa học tự nhiên và các quy tắc an toàn',
      'Các dụng cụ đo trong phân môn Vật lý',
      'Đo chiều dài và cách sử dụng thước đo',
      'Thực hành đo chiều dài của một số vật',
      'Đo khối lượng và cách sử dụng cân',
      'Thực hành đo khối lượng của vật mẫu',
      'Đo thời gian và sử dụng đồng hồ bấm giờ',
      'Đo nhiệt độ và các loại nhiệt kế',
      'Thực hành đo nhiệt độ cơ thể và nước',
      'Lực và sự tác dụng của lực lên vật',
      'Biểu diễn lực bằng mũi tên',
      'Sự biến dạng của lò xo và lực đàn hồi',
      'Thực hành đo lực bằng lực kế',
      'Lực hấp dẫn và trọng lực của Trái Đất',
      'Trọng lượng và khối lượng của vật',
      'Lực ma sát nghỉ, ma sát trượt và ma sát lăn',
      'Tác dụng của ma sát trong đời sống',
      'Lực cản của nước và không khí',
      'Khối lượng riêng và phương pháp xác định',
      'Trọng lượng riêng của chất rắn và chất lỏng',
      'Thực hành xác định khối lượng riêng của vật rắn',
      'Tác dụng của lực làm thay đổi tốc độ chuyển động',
      'Tác dụng của lực làm thay đổi hướng chuyển động',
      'Năng lượng và các dạng năng lượng trong tự nhiên',
      'Sự truyền năng lượng và các hình thức truyền',
      'Năng lượng hao phí và năng lượng có ích',
      'Nhiên liệu và sự giải phóng năng lượng',
      'Năng lượng tái tạo và năng lượng không tái tạo',
      'Ôn tập giữa học kỳ 1',
      'Kiểm tra đánh giá giữa học kỳ 1',
      'Chuyển động cơ học và các dạng chuyển động',
      'Tốc độ chuyển động và công thức tính',
      'Đơn vị đo tốc độ và cách đổi đơn vị',
      'Đồ thị quãng đường - thời gian',
      'Sự phản xạ ánh sáng và định luật phản xạ',
      'Ảnh của vật tạo bởi gương phẳng',
      'Sự truyền ánh sáng và chùm sáng',
      'Bóng tối và bóng nửa tối',
      'Âm thanh và nguồn âm',
      'Độ cao của âm và tần số dao động',
      'Độ to của âm và biên độ dao động',
      'Sự truyền âm trong các môi trường',
      'Phản xạ âm và tiếng vang',
      'Chống ô nhiễm tiếng ồn',
      'Ôn tập cuối học kỳ 1',
      'Kiểm tra đánh giá cuối học kỳ 1',
      'Điện tích và sự nhiễm điện do cọ xát',
      'Hai loại điện tích và sự tương tác',
      'Dòng điện và nguồn điện',
      'Chất dẫn điện và chất cách điện',
      'Sơ đồ mạch điện và chiều dòng điện',
      'Tác dụng nhiệt và tác dụng phát sáng của dòng điện',
      'Tác dụng từ, tác dụng hóa học và sinh lý của dòng điện',
      'Cường độ dòng điện và cách đo',
      'Hiệu điện thế và đo hiệu điện thế',
      'Hiệu điện thế giữa hai đầu dụng cụ dùng điện',
      'An toàn khi sử dụng điện',
      'Ôn tập giữa học kỳ 2',
      'Kiểm tra đánh giá giữa học kỳ 2',
      'Nhiệt năng và sự thay đổi nhiệt năng',
      'Dẫn nhiệt và sự dẫn nhiệt của các chất',
      'Đối lưu và bức xạ nhiệt',
      'Công cơ học và công thức tính công',
      'Cơ năng, thế năng và động năng',
      'Sự chuyển hóa và bảo toàn cơ năng',
      'Ôn tập tổng hợp học kỳ 2',
      'Kiểm tra đánh giá cuối năm học'
    ],
    'Hóa Học Khối 8': [
      'Mở đầu môn Hóa học và dụng cụ thí nghiệm',
      'Quy tắc an toàn trong phòng thí nghiệm hóa học',
      'Chất và các trạng thái của chất',
      'Tính chất vật lý và tính chất hóa học của chất',
      'Chất tinh khiết và hỗn hợp',
      'Tách chất ra khỏi hỗn hợp bằng các phương pháp',
      'Nguyên tử, hạt nhân và lớp vỏ nguyên tử',
      'Nguyên tố hóa học và ký hiệu hóa học',
      'Khối lượng nguyên tử và đơn vị cacbon',
      'Đơn chất và hợp chất trong tự nhiên',
      'Phân tử và khối lượng phân tử',
      'Công thức hóa học của đơn chất và hợp chất',
      'Hóa trị của nguyên tố và quy tắc hóa trị',
      'Lập công thức hóa học dựa vào hóa trị',
      'Sự biến đổi vật lý và sự biến đổi hóa học',
      'Phản ứng hóa học và điều kiện xảy ra',
      'Hiện tượng kèm theo phản ứng hóa học',
      'Định luật bảo toàn khối lượng các chất',
      'Phương trình hóa học và các bước lập',
      'Ý nghĩa của phương trình hóa học',
      'Ôn tập giữa học kỳ 1',
      'Kiểm tra đánh giá giữa học kỳ 1',
      'Mol và khối lượng mol của chất',
      'Thể tích mol của chất khí',
      'Tỷ khối của chất khí này so với chất khí khác',
      'Tính theo công thức hóa học',
      'Tính theo phương trình hóa học',
      'Hiệu suất phản ứng hóa học',
      'Oxi và tính chất vật lý của Oxi',
      'Tính chất hóa học của Oxi với kim loại và phi kim',
      'Sự oxi hóa và phản ứng hóa hợp',
      'Ứng dụng và điều chế Oxi trong phòng thí nghiệm',
      'Không khí và sự cháy',
      'Phản ứng phân hủy',
      'Ôn tập cuối học kỳ 1',
      'Kiểm tra đánh giá cuối học kỳ 1',
      'Hidro và tính chất vật lý của Hidro',
      'Tính chất hóa học của Hidro với Oxi và Oxit kim loại',
      'Ứng dụng và điều chế Hidro',
      'Phản ứng thế',
      'Nước và thành phần hóa học của nước',
      'Tính chất hóa học của nước',
      'Axit, Bazo và Muối - Khái niệm và phân loại',
      'Dung dịch, chất tan và dung môi',
      'Độ tan của một chất trong nước',
      'Nồng độ phần trăm của dung dịch',
      'Nồng độ mol của dung dịch',
      'Pha chế dung dịch theo nồng độ cho trước',
      'Ôn tập giữa học kỳ 2',
      'Kiểm tra đánh giá giữa học kỳ 2',
      'Tính chất hóa học chung của Oxit',
      'Tính chất hóa học chung của Axit',
      'Tính chất hóa học chung của Bazo',
      'Tính chất hóa học chung của Muối',
      'Phản ứng trao đổi trong dung dịch',
      'Mối quan hệ giữa các hợp chất vô cơ',
      'Ôn tập tổng hợp Hóa học 8',
      'Kiểm tra đánh giá cuối năm học'
    ],
    'Hóa Học Khối 9': [
      'Nhận biết một số dụng cụ, hoá chất và quy tắc an toàn',
      'Tính chất hóa học của Oxit bazo và Oxit axit',
      'Một số oxit quan trọng: Canxi oxit (Vôi sống)',
      'Một số oxit quan trọng: Lưu huỳnh dioxit',
      'Tính chất hóa học của Axit',
      'Axit clohidric (HCl) và ứng dụng',
      'Axit sunfuric (H2SO4) đặc và loãng',
      'Sản xuất Axit sunfuric trong công nghiệp',
      'Tính chất hóa học của Bazo',
      'Một số bazo quan trọng: Natri hidroxit (NaOH)',
      'Một số bazo quan trọng: Canxi hidroxit (Ca(OH)2)',
      'Thang pH và ý nghĩa của độ pH',
      'Tính chất hóa học của Muối',
      'Phản ứng trao đổi trong dung dịch chất điện phân',
      'Một số muối quan trọng: Natri clorua (NaCl)',
      'Phân bón hóa học đơn và phân bón phức hợp',
      'Mối quan hệ giữa các loại hợp chất vô cơ',
      'Thực hành tính chất hóa học của Oxit và Axit',
      'Ôn tập giữa học kỳ 1',
      'Kiểm tra đánh giá giữa học kỳ 1',
      'Tính chất vật lý chung của Kim loại',
      'Tính chất hóa học chung của Kim loại',
      'Dãy hoạt động hóa học của Kim loại và ý nghĩa',
      'Nhôm (Al) - Tính chất và ứng dụng',
      'Sắt (Fe) - Tính chất và ứng dụng',
      'Hợp kim của sắt: Gang và Thép',
      'Sự ăn mòn kim loại và biện pháp bảo vệ',
      'Phi kim - Tính chất vật lý và hóa học',
      'Clo (Cl2) - Tính chất và ứng dụng',
      'Cacbon (C) và các dạng hình thù',
      'Các oxit của Cacbon: CO và CO2',
      'Axit cacbonic và muối cacbonat',
      'Sơ lược về Bảng tuần hoàn các nguyên tố hóa học',
      'Ôn tập cuối học kỳ 1',
      'Kiểm tra đánh giá cuối học kỳ 1',
      'Khái niệm về Hợp chất hữu cơ và Hóa học hữu cơ',
      'Cấu tạo phân tử hợp chất hữu cơ',
      'Metan (CH4) - Cấu tạo và tính chất',
      'Etilen (C2H4) - Cấu tạo và tính chất',
      'Axetilen (C2H2) - Cấu tạo và tính chất',
      'Benzen (C6H6) - Cấu tạo và tính chất',
      'Dầu mỏ và khí thiên nhiên',
      'Nhiên liệu và sử dụng nhiên liệu hiệu quả',
      'Rượu etylic (C2H5OH) - Tính chất và ứng dụng',
      'Axit axetic (CH3COOH) - Tính chất và ứng dụng',
      'Mối quan hệ giữa Etylen, Rượu etylic và Axit axetic',
      'Chất béo - Thành phần và tính chất',
      'Glucozo (C6H12O6) - Tính chất và ứng dụng',
      'Saccharozo (C12H22O11) - Tính chất và ứng dụng',
      'Tinh bột và Xenlulozo',
      'Protein - Cấu tạo và tính chất',
      'Polime - Khái niệm, cấu tạo và phân loại',
      'Thực hành Hóa học hữu cơ',
      'Ôn tập tổng hợp Hóa học 9',
      'Kiểm tra đánh giá cuối năm học'
    ]
  };

  return initialSlots.map((slot, idx) => {
    let lessons = [];
    if (slot.name) {
      const baseTitles = sampleTitles[slot.name] || [];
      lessons = Array.from({ length: 70 }, (_, i) => {
        const title = baseTitles[i % baseTitles.length] || `Nội dung giảng dạy tiết ${i + 1}`;
        return `Bài ${i + 1}: ${title}`;
      });
    }

    return {
      id: `plan_${State.academicYear}_${slot.key}`,
      academicYear: State.academicYear,
      subjectKey: slot.key,
      slotNum: idx + 1,
      subjectName: slot.name,
      periodsPerWeek: 2,
      isLocked: slot.locked || false,
      lessons: lessons
    };
  });
}

function getDefaultSamplePhases() {
  const days = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const phases = [];

  for (let p = 1; p <= 5; p++) {
    let startW = (p - 1) * 8 + 1;
    let endW = Math.min(p * 8, 38);

    const schedule = {};
    days.forEach(day => {
      schedule[day] = {
        SANG: { t1: { className: '', subjectKey: '', subjectName: '' }, t2: { className: '', subjectKey: '', subjectName: '' }, t3: { className: '', subjectKey: '', subjectName: '' }, t4: { className: '', subjectKey: '', subjectName: '' } },
        CHIEU: { t1: { className: '', subjectKey: '', subjectName: '' }, t2: { className: '', subjectKey: '', subjectName: '' }, t3: { className: '', subjectKey: '', subjectName: '' }, t4: { className: '', subjectKey: '', subjectName: '' } }
      };
    });

    // Cấu hình mẫu Thời khóa biểu cá nhân chuẩn (Ví dụ: Buổi sáng dạy 2 tiết, buổi chiều dạy theo phân công)
    schedule['Thứ 2'].SANG.t1 = { className: '7A', subjectKey: 'Slot1', subjectName: 'Hóa Học' };
    schedule['Thứ 2'].SANG.t2 = { className: '8A', subjectKey: 'Slot2', subjectName: 'Hóa Học' };

    schedule['Thứ 3'].SANG.t1 = { className: '9A', subjectKey: 'Slot3', subjectName: 'Hóa Học' };
    schedule['Thứ 3'].SANG.t2 = { className: '6A', subjectKey: 'Slot4', subjectName: 'Vật Lý' };

    schedule['Thứ 4'].SANG.t1 = { className: '6B', subjectKey: 'Slot4', subjectName: 'Vật Lý' };
    schedule['Thứ 4'].SANG.t2 = { className: '7B', subjectKey: 'Slot1', subjectName: 'Hóa Học' };

    schedule['Thứ 5'].SANG.t1 = { className: '8B', subjectKey: 'Slot2', subjectName: 'Hóa Học' };
    schedule['Thứ 5'].SANG.t2 = { className: '9B', subjectKey: 'Slot3', subjectName: 'Hóa Học' };

    schedule['Thứ 6'].SANG.t1 = { className: '7A', subjectKey: 'Slot1', subjectName: 'Hóa Học' };
    schedule['Thứ 6'].SANG.t2 = { className: '9A', subjectKey: 'Slot3', subjectName: 'Hóa Học' };

    schedule['Thứ 7'].SANG.t1 = { className: '8A', subjectKey: 'Slot2', subjectName: 'Hóa Học' };
    schedule['Thứ 7'].SANG.t2 = { className: '6B', subjectKey: 'Slot4', subjectName: 'Vật Lý' };

    phases.push({
      id: `tkb_phase_${State.academicYear}_phase_${p}`,
      academicYear: State.academicYear,
      phaseNum: p,
      phaseName: `Giai đoạn ${p} (Tuần ${startW} - ${endW})`,
      startWeek: startW,
      endWeek: endW,
      schedule: schedule
    });
  }

  return phases;
}

async function initTeachingPlansAndTkbPhases() {
  const existingPlans = await dbGetTeachingPlans();
  const currentPlans = existingPlans.filter(p => p.academicYear === State.academicYear);

  if (!currentPlans.length) {
    const defaults = getDefaultSamplePlans();
    for (const p of defaults) {
      await dbSaveTeachingPlan(p);
    }
  } else {
    // Tự động nâng cấp các kế hoạch cũ nếu bị trùng bài "Mở đầu & Thí nghiệm"
    for (let plan of currentPlans) {
      if (plan.lessons && plan.lessons.length > 5) {
        const uniqueTitles = new Set(plan.lessons.map(l => l.replace(/^Bài\s*\d+\s*:\s*/i, '').trim()));
        if (uniqueTitles.size <= 2) {
          const defaults = getDefaultSamplePlans();
          const defPlan = defaults.find(d => d.subjectKey === plan.subjectKey);
          if (defPlan && defPlan.lessons && defPlan.lessons.length) {
            plan.lessons = defPlan.lessons;
            await dbSaveTeachingPlan(plan);
          }
        }
      }
    }
  }

  const existingPhases = await dbGetTkbPhases();
  const currentPhases = existingPhases.filter(p => p.academicYear === State.academicYear);

  let needResetPhases = false;
  if (!currentPhases.length) {
    needResetPhases = true;
  } else {
    // Kiểm tra xem các pha TKB có bị rỗng hoàn toàn không
    let totalSlots = 0;
    currentPhases.forEach(ph => {
      if (ph.schedule) {
        Object.keys(ph.schedule).forEach(d => {
          ['SANG', 'CHIEU'].forEach(s => {
            if (ph.schedule[d] && ph.schedule[d][s]) {
              [1, 2, 3, 4].forEach(t => {
                if (ph.schedule[d][s][`t${t}`] && ph.schedule[d][s][`t${t}`].className) totalSlots++;
              });
            }
          });
        });
      }
    });
    if (totalSlots < 3) needResetPhases = true;
  }

  if (needResetPhases) {
    const defaults = getDefaultSamplePhases();
    for (const p of defaults) {
      await dbSaveTkbPhase(p);
    }
  }

  await renderTeachingPlanCardCounts();
}

async function renderTeachingPlanCardCounts() {
  const container = document.getElementById('tp-cards-container');
  if (!container) return;

  const plans = await dbGetTeachingPlans();

  let html = '';
  for (let i = 1; i <= 9; i++) {
    const key = `Slot${i}`;
    let plan = plans.find(p => p.subjectKey === key && p.academicYear === State.academicYear);

    if (!plan && i <= 4) {
      const oldKeys = ['Ly6', 'Hoa8', 'Hoa9', 'Khac'];
      plan = plans.find(p => p.subjectKey === oldKeys[i - 1] && p.academicYear === State.academicYear);
    }

    const hasData = plan && plan.subjectName && plan.lessons && plan.lessons.length;
    const isLocked = plan ? !!plan.isLocked : false;

    if (isLocked && hasData) {
      // TRẠNG THÁI 🔒 ĐÃ KHÓA: Ô MÔN CỐ ĐỊNH AN TOÀN
      html += `
        <div class="tp-card-box tp-card-locked">
          <div class="tp-header" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span class="tp-badge" style="background:rgba(16,185,129,0.15);color:#10b981;border:1px solid rgba(16,185,129,0.3);padding:2px 8px;border-radius:12px;font-weight:700;font-size:0.78rem;">
              Môn ${i}
            </span>
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="color:#10b981;font-weight:700;font-size:0.75rem;"><i class="fa-solid fa-lock"></i> Đã Khóa</span>
              <button class="btn-lock-toggle" onclick="toggleLockTeachingPlanSlot('${key}')" title="Bấm để mở khóa chỉnh sửa">
                <i class="fa-solid fa-lock-open"></i> Mở Khóa
              </button>
            </div>
          </div>

          <h4 class="tp-title" style="margin-bottom:4px;font-size:1.02rem;color:var(--accent-gold);font-weight:800;letter-spacing:0.5px;">
            ${escHtml(plan.subjectName.toUpperCase())}
          </h4>
          
          <p class="tp-sub" style="font-size:0.8rem;color:var(--text-muted);margin-bottom:12px;">
            Đã nạp ${plan.lessons.length} bài (${plan.periodsPerWeek || 2} tiết/tuần)
          </p>

          <button class="btn-tp-edit" onclick="openTeachingPlanModal('${key}')" style="width:100%;font-size:0.82rem;padding:7px 10px;display:flex;align-items:center;justify-content:center;gap:6px;background:rgba(37,99,235,0.2);color:#60a5fa;border:1px solid rgba(37,99,235,0.3);border-radius:8px;cursor:pointer;">
            <i class="fa-solid fa-eye"></i> Xem / Sửa Bài Dạy
          </button>
        </div>`;
    } else {
      // TRẠNG THÁI 🔓 CHƯA KHÓA HOẶC Ô TRỐNG: CHO PHÉP TỰ ĐIỀN TÊN MÔN
      const curName = plan ? (plan.subjectName || '') : '';
      const lessonCnt = plan && plan.lessons ? plan.lessons.length : 0;

      html += `
        <div class="tp-card-box ${lessonCnt ? '' : 'tp-card-empty'}">
          <div class="tp-header" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span class="tp-badge" style="background:rgba(245,158,11,0.15);color:var(--accent-gold);border:1px solid rgba(245,158,11,0.3);padding:2px 8px;border-radius:12px;font-weight:700;font-size:0.78rem;">
              Môn ${i} ${lessonCnt ? '' : '(Trống)'}
            </span>
            <button class="btn-lock-toggle" onclick="lockSlotWithCheck('${key}', ${i})" style="color:var(--accent-gold);border-color:rgba(245,158,11,0.4);" title="Khóa ô này sau khi tự điền tên môn">
              <i class="fa-solid fa-lock"></i> Khóa Ô
            </button>
          </div>

          <div style="margin-bottom:8px;">
            <label style="display:block;font-size:0.75rem;font-weight:700;color:var(--accent-cyan);margin-bottom:3px;">
              ✏️ Tên Môn & Khối (Tự điền):
            </label>
            <input type="text" id="tp-card-name-input-${i}" class="input-control" value="${escHtml(curName)}" placeholder="VD: Ngữ Văn 6, Tiếng Anh 8..." style="width:100%;font-size:0.88rem;padding:6px 10px;font-weight:600;" onchange="saveCardSubjectName('${key}', this.value)" />
          </div>

          <p class="tp-sub" style="font-size:0.78rem;color:var(--text-muted);margin-bottom:10px;">
            ${lessonCnt ? `Đã có ${lessonCnt} bài` : 'Chưa có bài dạy'}
          </p>

          <button class="btn-tp-edit" onclick="openTeachingPlanModal('${key}')" style="width:100%;font-size:0.82rem;padding:6px 10px;display:flex;align-items:center;justify-content:center;gap:6px;background:rgba(245,158,11,0.15);color:#fbbf24;border:1px solid rgba(245,158,11,0.3);border-radius:8px;cursor:pointer;">
            <i class="fa-solid fa-file-word"></i> ${lessonCnt ? 'Nạp / Sửa Kế Hoạch' : '📁 Nạp File Kế Hoạch'}
          </button>
        </div>`;
    }
  }

  container.innerHTML = html;
}

async function saveCardSubjectName(subjKey, nameVal) {
  const plans = await dbGetTeachingPlans();
  let plan = plans.find(p => p.subjectKey === subjKey && p.academicYear === State.academicYear);

  if (!plan) {
    plan = {
      id: `plan_${State.academicYear}_${subjKey}`,
      academicYear: State.academicYear,
      subjectKey: subjKey,
      subjectName: nameVal.trim(),
      periodsPerWeek: 2,
      isLocked: false,
      lessons: []
    };
  } else {
    plan.subjectName = nameVal.trim();
  }

  await dbSaveTeachingPlan(plan);
}

async function lockSlotWithCheck(subjKey, slotNum) {
  const nameEl = document.getElementById(`tp-card-name-input-${slotNum}`);
  let nameVal = nameEl ? nameEl.value.trim() : '';

  if (!nameVal) {
    const plans = await dbGetTeachingPlans();
    const plan = plans.find(p => p.subjectKey === subjKey && p.academicYear === State.academicYear);
    if (plan) nameVal = plan.subjectName || '';
  }

  if (!nameVal) {
    showToast(`Vui lòng tự điền Tên môn (VD: Ngữ Văn 6, Tiếng Anh 8, Toán 9...) trước khi Khóa!`, 'error');
    if (nameEl) nameEl.focus();
    return;
  }

  await saveCardSubjectName(subjKey, nameVal);

  const plans = await dbGetTeachingPlans();
  let plan = plans.find(p => p.subjectKey === subjKey && p.academicYear === State.academicYear);
  if (plan) {
    plan.isLocked = true;
    await dbSaveTeachingPlan(plan);
  }

  showToast(`🔒 Đã Khóa Ô Môn ${slotNum}: "${nameVal}"!`, 'success');
  await renderTeachingPlanCardCounts();
}

async function toggleLockTeachingPlanSlot(subjKey) {
  const plans = await dbGetTeachingPlans();
  let plan = plans.find(p => p.subjectKey === subjKey && p.academicYear === State.academicYear);

  if (!plan) {
    plan = {
      id: `plan_${State.academicYear}_${subjKey}`,
      academicYear: State.academicYear,
      subjectKey: subjKey,
      subjectName: '',
      periodsPerWeek: 2,
      isLocked: true,
      lessons: []
    };
  } else {
    plan.isLocked = !plan.isLocked;
  }

  await dbSaveTeachingPlan(plan);
  showToast(plan.isLocked ? `🔒 Đã KHÓA ô chứa Kế hoạch ${subjKey}!` : `🔓 Đã MỞ KHÓA ô chứa Kế hoạch ${subjKey}!`, 'info');
  await renderTeachingPlanCardCounts();
}

function triggerTpWordUpload() {
  const input = document.getElementById('tp-modal-file-input');
  if (input) {
    input.value = '';
    input.click();
  } else {
    showToast('Không tìm thấy ô chọn tệp Kế hoạch!', 'error');
  }
}

async function handleTpWordUpload(inputEl) {
  if (!inputEl.files || !inputEl.files.length) return;
  const file = inputEl.files[0];

  const nameInput = document.getElementById('tp-modal-subject-name-input');
  const customSubjectName = nameInput && nameInput.value.trim() ? nameInput.value.trim() : '';

  showToast(`Đang trích xuất Kế hoạch từ file: ${file.name}...`, 'info');

  try {
    const lessons = await parseTeachingPlanFile(file, customSubjectName);

    if (lessons && lessons.length) {
      const txtArea = document.getElementById('tp-modal-lessons-textarea');
      if (txtArea) txtArea.value = lessons.join('\n');

      const badgeEl = document.getElementById('tp-modal-status-badge');
      if (badgeEl) badgeEl.textContent = `${lessons.length} tiết đã nạp từ tệp ${file.name}`;

      showToast(`⚡ Đã nạp thành công ${lessons.length} bài dạy bản gốc từ file "${file.name}"!`, 'success');
    } else {
      showToast('Không trích xuất được danh sách bài học. Vui lòng kiểm tra tệp Word/Excel!', 'error');
    }
  } catch (err) {
    console.error('Lỗi nạp file Kế hoạch:', err);
    showToast('Có lỗi khi đọc file Kế hoạch. Vui lòng thử lại!', 'error');
  }

  inputEl.value = '';
}

async function openTeachingPlanModal(subjKey = 'Slot1') {
  const select = document.getElementById('tp-modal-subject-select');
  if (select) select.value = subjKey;
  await onTeachingPlanSubjectChange(subjKey);
  openModal('modal-teaching-plan');
}

async function onTeachingPlanSubjectChange(subjKey) {
  const plans = await dbGetTeachingPlans();
  let plan = plans.find(p => p.subjectKey === subjKey && p.academicYear === State.academicYear);

  if (!plan && (subjKey === 'Ly6' || subjKey === 'Hoa8' || subjKey === 'Hoa9' || subjKey === 'Khac')) {
    plan = plans.find(p => p.subjectKey === subjKey);
  }

  const nameInput = document.getElementById('tp-modal-subject-name-input');
  const periodsSelect = document.getElementById('tp-modal-periods-per-week');
  const lockCheckbox = document.getElementById('tp-modal-lock-checkbox');
  const txtArea = document.getElementById('tp-modal-lessons-textarea');
  const badgeEl = document.getElementById('tp-modal-status-badge');

  if (plan) {
    if (nameInput) nameInput.value = plan.subjectName || '';
    if (periodsSelect) periodsSelect.value = String(plan.periodsPerWeek || 2);
    if (lockCheckbox) lockCheckbox.checked = !!plan.isLocked;
    if (txtArea) txtArea.value = plan.lessons ? plan.lessons.join('\n') : '';
    if (badgeEl) badgeEl.textContent = `${plan.lessons ? plan.lessons.length : 0} tiết trong hệ thống ${plan.isLocked ? '🔒 (Đang Khóa)' : '🔓 (Có thể sửa)'}`;
  } else {
    if (nameInput) nameInput.value = '';
    if (periodsSelect) periodsSelect.value = '2';
    if (lockCheckbox) lockCheckbox.checked = false;
    if (txtArea) txtArea.value = '';
    if (badgeEl) badgeEl.textContent = `0 tiết trong hệ thống (Ô trống)`;
  }
}

async function saveTeachingPlanFromModal() {
  const select = document.getElementById('tp-modal-subject-select');
  const subjKey = select ? select.value : 'Slot1';

  const nameInput = document.getElementById('tp-modal-subject-name-input');
  const periodsSelect = document.getElementById('tp-modal-periods-per-week');
  const lockCheckbox = document.getElementById('tp-modal-lock-checkbox');
  const txtArea = document.getElementById('tp-modal-lessons-textarea');

  const customSubjectName = nameInput && nameInput.value.trim() ? nameInput.value.trim() : '';
  const periodsPerW = periodsSelect ? parseInt(periodsSelect.value, 10) : 2;
  const isLocked = lockCheckbox ? lockCheckbox.checked : false;

  const rawLines = txtArea.value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const cleanedLines = cleanAndFilterPlanText(rawLines);
  const finalLessons = filterLessonsBySubdiscipline(cleanedLines, customSubjectName);

  const plan = {
    id: `plan_${State.academicYear}_${subjKey}`,
    academicYear: State.academicYear,
    subjectKey: subjKey,
    subjectName: customSubjectName,
    periodsPerWeek: periodsPerW,
    isLocked: isLocked,
    lessons: finalLessons
  };

  await dbSaveTeachingPlan(plan);
  showToast(`Đã lưu Kế hoạch ô "${customSubjectName || subjKey}" (${finalLessons.length} bài) - ${isLocked ? '🔒 Đã Khóa' : '🔓 Mở Khóa'}!`, 'success');
  closeModal('modal-teaching-plan');
  await renderTeachingPlanCardCounts();
}

async function resetDefaultTeachingPlan() {
  const select = document.getElementById('tp-modal-subject-select');
  const subjKey = select ? select.value : 'Slot1';

  const defaults = getDefaultSamplePlans();
  const defaultPlan = defaults.find(p => p.subjectKey === subjKey);

  if (defaultPlan) {
    document.getElementById('tp-modal-lessons-textarea').value = defaultPlan.lessons.join('\n');
    showToast('Đã khôi phục danh sách bài mẫu 70 tiết!', 'info');
  }
}

function toggleTpModalFullscreen() {
  const modalOverlay = document.getElementById('modal-teaching-plan');
  if (!modalOverlay) return;

  const modalCard = modalOverlay.querySelector('.modal');
  const btnHeader = document.getElementById('btn-tp-fullscreen');
  const btnFooter = document.getElementById('btn-tp-fullscreen-footer');

  if (!modalCard) return;

  const isFS = modalCard.classList.toggle('modal-fullscreen');

  const btnContent = isFS
    ? '<i class="fa-solid fa-compress"></i> 🗗 Thu Nhỏ Màn Hình'
    : '<i class="fa-solid fa-expand"></i> ⛶ Xem Toàn Màn Hình';

  if (btnHeader) btnHeader.innerHTML = btnContent;
  if (btnFooter) btnFooter.innerHTML = btnContent;

  if (isFS) {
    showToast('⚡ Đã mở rộng Kế hoạch bài dạy ra TOÀN MÀN HÌNH!', 'info');
  } else {
    showToast('Đã thu nhỏ cửa sổ Kế hoạch bài dạy.', 'info');
  }
}

/* --- MODAL CẤU HÌNH TKB CÁ NHÂN THEO GIAI ĐOẠN --- */

async function openTkbPhaseModal(phaseNum = 1) {
  const select = document.getElementById('tkb-modal-phase-select');
  if (select) select.value = String(phaseNum);
  await onTkbPhaseSelectChange(phaseNum);
  openModal('modal-tkb-phase');
}

async function onTkbPhaseSelectChange(phaseNum) {
  const num = parseInt(phaseNum, 10);
  const phases = await dbGetTkbPhases();
  const phase = phases.find(p => p.phaseNum === num && p.academicYear === State.academicYear) || (getDefaultSamplePhases())[num - 1];

  renderTkbModalGrid(phase);
}

function switchTkbModalSession(session) {
  State.modalTkbSession = session;
  const sangBtn = document.getElementById('btn-tkb-modal-sang');
  const chieuBtn = document.getElementById('btn-tkb-modal-chieu');

  if (session === 'SANG') {
    sangBtn.classList.add('active');
    chieuBtn.classList.remove('active');
  } else {
    chieuBtn.classList.add('active');
    sangBtn.classList.remove('active');
  }

  const select = document.getElementById('tkb-modal-phase-select');
  const num = select ? parseInt(select.value, 10) : 1;
  onTkbPhaseSelectChange(num);
}

function renderTkbModalGrid(phase) {
  const tbody = document.getElementById('tkb-modal-grid-body');
  if (!tbody) return;

  const days = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const session = State.modalTkbSession || 'SANG';

  let html = '';
  [1, 2, 3, 4].forEach(tIdx => {
    html += `<tr><td style="font-weight:700;color:var(--accent-cyan);">Tiết ${tIdx}</td>`;

    days.forEach(day => {
      const cellData = (phase.schedule && phase.schedule[day] && phase.schedule[day][session]) ? phase.schedule[day][session][`t${tIdx}`] || {} : {};

      html += `
        <td style="padding:4px;">
          <div style="display:flex;flex-direction:column;gap:4px;">
            <select class="select-control tkb-cell-class" data-day="${day}" data-tiet="t${tIdx}" style="padding:4px;font-size:0.8rem;">
              <option value="">-- Trống --</option>
              <option value="6A" ${cellData.className === '6A' ? 'selected' : ''}>6A</option>
              <option value="6B" ${cellData.className === '6B' ? 'selected' : ''}>6B</option>
              <option value="7A" ${cellData.className === '7A' ? 'selected' : ''}>7A</option>
              <option value="7B" ${cellData.className === '7B' ? 'selected' : ''}>7B</option>
              <option value="8A" ${cellData.className === '8A' ? 'selected' : ''}>8A</option>
              <option value="8B" ${cellData.className === '8B' ? 'selected' : ''}>8B</option>
              <option value="9A" ${cellData.className === '9A' ? 'selected' : ''}>9A</option>
              <option value="9B" ${cellData.className === '9B' ? 'selected' : ''}>9B</option>
              <option value="9C" ${cellData.className === '9C' ? 'selected' : ''}>9C</option>
            </select>
            <select class="select-control tkb-cell-subj" data-day="${day}" data-tiet="t${tIdx}" style="padding:4px;font-size:0.8rem;color:var(--accent-gold);">
              <option value="">-- Môn --</option>
              <option value="Ly6" ${cellData.subjectKey === 'Ly6' ? 'selected' : ''}>Vật Lý 6</option>
              <option value="Hoa8" ${cellData.subjectKey === 'Hoa8' ? 'selected' : ''}>Hóa Học 8</option>
              <option value="Hoa9" ${cellData.subjectKey === 'Hoa9' ? 'selected' : ''}>Hóa Học 9</option>
              <option value="Khac" ${cellData.subjectKey === 'Khac' ? 'selected' : ''}>Sinh/Môn Khác</option>
            </select>
          </div>
        </td>`;
    });

    html += `</tr>`;
  });

  tbody.innerHTML = html;
}

async function saveTkbPhaseFromModal() {
  const select = document.getElementById('tkb-modal-phase-select');
  const pNum = select ? parseInt(select.value, 10) : 1;

  const phases = await dbGetTkbPhases();
  let phase = phases.find(p => p.phaseNum === pNum && p.academicYear === State.academicYear) || (getDefaultSamplePhases())[pNum - 1];

  const tbody = document.getElementById('tkb-modal-grid-body');
  const session = State.modalTkbSession || 'SANG';

  const namesMap = { Ly6: 'Vật Lý', Hoa8: 'Hóa Học', Hoa9: 'Hóa Học', Khac: 'Sinh Học' };

  if (tbody) {
    const classSelects = tbody.querySelectorAll('.tkb-cell-class');
    classSelects.forEach(cSel => {
      const day = cSel.getAttribute('data-day');
      const tiet = cSel.getAttribute('data-tiet');
      const sSel = tbody.querySelector(`.tkb-cell-subj[data-day="${day}"][data-tiet="${tiet}"]`);

      const cVal = cSel.value;
      const sVal = sSel ? sSel.value : '';

      if (!phase.schedule[day]) phase.schedule[day] = {};
      if (!phase.schedule[day][session]) phase.schedule[day][session] = {};

      phase.schedule[day][session][tiet] = {
        className: cVal,
        subjectKey: sVal,
        subjectName: namesMap[sVal] || sVal
      };
    });
  }

  await dbSaveTkbPhase(phase);
  showToast(`Đã lưu cấu hình Thời khóa biểu Giai đoạn ${pNum} (${phase.phaseName})!`, 'success');
  closeModal('modal-tkb-phase');
}

/* ==========================================================================
   QUẢN LÝ MỤC 8: SỔ ĐIỂM (EXCEL SHEET CHUẨN SỞ & CHO ĐIỂM TỪNG NGÀY)
   ========================================================================== */

async function switchSoDiemClass(className) {
  State.soDiemClass = className;

  document.querySelectorAll('.btn-class-tab').forEach(b => b.classList.remove('active'));
  const activeTab = document.getElementById('tab-class-' + className);
  if (activeTab) activeTab.classList.add('active');

  const titleEl = document.getElementById('so-diem-current-class-title');
  if (titleEl) titleEl.textContent = className;

  const btnLabelEl = document.getElementById('so-diem-btn-class-label');
  if (btnLabelEl) btnLabelEl.textContent = className;

  const emptyLabelEl = document.getElementById('so-diem-empty-class-label');
  if (emptyLabelEl) emptyLabelEl.textContent = className;

  const attTitleEl = document.getElementById('so-diem-attached-class-title');
  if (attTitleEl) attTitleEl.textContent = className;

  await loadGradebookForClass(className);
}

async function loadGradebookForClass(className) {
  const wrapper = document.getElementById('excel-sheet-display-wrapper');
  if (!wrapper) return;

  const allRecords = await dbGetGradebookRecords();
  const rec = allRecords.find(r => r.className === className && (r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027')));

  if (!rec || (!rec.students && !rec.htmlContent)) {
    wrapper.innerHTML = `
      <div class="school-tkb-placeholder" style="padding:40px 20px;">
        <i class="fa-solid fa-file-excel" style="font-size:3.8rem;color:var(--accent-gold);margin-bottom:15px;"></i>
        <p style="font-size:1.15rem;font-weight:700;">Chưa nạp file Excel Sổ điểm cho Lớp <span class="text-cyan">${className}</span>.</p>
        <p style="font-size:0.9rem;color:var(--text-muted);margin-top:6px;max-width:600px;margin-left:auto;margin-right:auto;">
          Nhấn nút <strong>"➕ Nạp File Excel Sổ Điểm Lớp ${className}"</strong> ở trên (hoặc nút "+ NẠP TÀI LIỆU LÊN") để tải tệp Excel mẫu danh sách lớp của bạn (.xlsx) từ Sở lên nhập/cho điểm từng ngày.
        </p>
      </div>`;
    await renderAttachedGradebookFiles(className);
    return;
  }

  renderCleanDepartmentTable(wrapper, rec);
  await renderAttachedGradebookFiles(className);
}

function renderCleanDepartmentTable(container, rec) {
  const titleSubject = rec.titleSubject || `BẢNG KẾT QUẢ ĐÁNH GIÁ MÔN KHOA HỌC TỰ NHIÊN - LỚP ${rec.className}`;
  const titleSemester = rec.titleSemester || `Học kỳ I - Năm học ${State.academicYear.replace('-', ' - ')}`;
  const students = rec.students || [];

  let html = `
    <div class="excel-sheet-render" id="active-excel-sheet-render">
      <div style="text-align:center;margin-bottom:20px;color:#111827;">
        <h2 style="font-family:'Times New Roman', serif;font-size:1.4rem;font-weight:700;margin-bottom:4px;color:#111827;">${escHtml(titleSubject)}</h2>
        <p style="font-family:'Times New Roman', serif;font-size:1.05rem;font-weight:500;color:#374151;">${escHtml(titleSemester)}</p>
      </div>

      <table style="width:100%;border-collapse:collapse;margin:0 auto;background:#ffffff;color:#111827;font-family:'Times New Roman', serif;">
        <thead>
          <tr>
            <th rowspan="2" style="width:50px;border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">STT</th>
            <th rowspan="2" style="width:140px;border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">Mã học sinh</th>
            <th rowspan="2" style="width:240px;border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">Họ và tên</th>
            <th colspan="4" style="border:1px solid #374151;padding:6px;background:#f3f4f6;text-align:center;font-weight:700;">ĐĐG TX</th>
            <th rowspan="2" style="width:80px;border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">ĐĐG GK</th>
            <th rowspan="2" style="width:80px;border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">ĐĐG CK</th>
            <th rowspan="2" style="width:90px;border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">TBM HKI</th>
            <th rowspan="2" style="border:1px solid #374151;padding:8px;background:#f3f4f6;text-align:center;font-weight:700;">Nhận xét HKI</th>
          </tr>
          <tr>
            <th style="width:65px;border:1px solid #374151;padding:6px;background:#f3f4f6;text-align:center;font-weight:700;">1</th>
            <th style="width:65px;border:1px solid #374151;padding:6px;background:#f3f4f6;text-align:center;font-weight:700;">2</th>
            <th style="width:65px;border:1px solid #374151;padding:6px;background:#f3f4f6;text-align:center;font-weight:700;">3</th>
            <th style="width:65px;border:1px solid #374151;padding:6px;background:#f3f4f6;text-align:center;font-weight:700;">4</th>
          </tr>
        </thead>
        <tbody>`;

  students.forEach((st, idx) => {
    html += `
      <tr data-student-idx="${idx}">
        <td style="border:1px solid #374151;padding:6px;text-align:center;font-weight:600;">${st.stt || (idx + 1)}</td>
        <td style="border:1px solid #374151;padding:6px;text-align:center;font-weight:600;">${escHtml(st.studentId || '')}</td>
        <td style="border:1px solid #374151;padding:6px;text-align:left;font-weight:600;">${escHtml(st.name || '')}</td>
        
        <td style="border:1px solid #374151;padding:4px;text-align:center;">
          <input type="text" class="excel-cell-input score-tx1" value="${st.tx1 || ''}" placeholder="--" oninput="calcDeptRowTbm(this)" />
        </td>
        <td style="border:1px solid #374151;padding:4px;text-align:center;">
          <input type="text" class="excel-cell-input score-tx2" value="${st.tx2 || ''}" placeholder="--" oninput="calcDeptRowTbm(this)" />
        </td>
        <td style="border:1px solid #374151;padding:4px;text-align:center;">
          <input type="text" class="excel-cell-input score-tx3" value="${st.tx3 || ''}" placeholder="--" oninput="calcDeptRowTbm(this)" />
        </td>
        <td style="border:1px solid #374151;padding:4px;text-align:center;">
          <input type="text" class="excel-cell-input score-tx4" value="${st.tx4 || ''}" placeholder="--" oninput="calcDeptRowTbm(this)" />
        </td>
        <td style="border:1px solid #374151;padding:4px;text-align:center;">
          <input type="text" class="excel-cell-input score-gk" value="${st.gk || ''}" placeholder="--" oninput="calcDeptRowTbm(this)" />
        </td>
        <td style="border:1px solid #374151;padding:4px;text-align:center;">
          <input type="text" class="excel-cell-input score-ck" value="${st.ck || ''}" placeholder="--" oninput="calcDeptRowTbm(this)" />
        </td>
        
        <td style="border:1px solid #374151;padding:6px;text-align:center;font-weight:700;background:#fef3c7;color:#92400e;" class="score-tbm">
          ${st.tbm || '--'}
        </td>
        
        <td style="border:1px solid #374151;padding:4px;">
          <input type="text" class="excel-cell-input student-note" value="${escHtml(st.note || '')}" placeholder="Nhận xét..." style="text-align:left;" />
        </td>
      </tr>`;
  });

  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

function calcDeptRowTbm(inputEl) {
  const tr = inputEl.closest('tr');
  if (!tr) return;

  const parseNum = (sel) => {
    const val = tr.querySelector(sel).value.replace(',', '.').trim();
    const num = parseFloat(val);
    return isNaN(num) ? null : num;
  };

  const tx1 = parseNum('.score-tx1');
  const tx2 = parseNum('.score-tx2');
  const tx3 = parseNum('.score-tx3');
  const tx4 = parseNum('.score-tx4');
  const gk = parseNum('.score-gk');
  const ck = parseNum('.score-ck');

  const tbmCell = tr.querySelector('.score-tbm');

  let totalScore = 0;
  let totalCoef = 0;

  if (tx1 !== null) { totalScore += tx1 * 1; totalCoef += 1; }
  if (tx2 !== null) { totalScore += tx2 * 1; totalCoef += 1; }
  if (tx3 !== null) { totalScore += tx3 * 1; totalCoef += 1; }
  if (tx4 !== null) { totalScore += tx4 * 1; totalCoef += 1; }
  if (gk  !== null) { totalScore += gk * 2;  totalCoef += 2; }
  if (ck  !== null) { totalScore += ck * 3;  totalCoef += 3; }

  if (totalCoef > 0) {
    const avg = totalScore / totalCoef;
    tbmCell.textContent = avg.toFixed(1);
  } else {
    tbmCell.textContent = '--';
  }
}

function triggerSoDiemExcelUpload() {
  State.pendingTargetCategory = 'SO_DIEM';
  const input = document.getElementById('so-diem-excel-input');
  if (input) input.click();
}

async function handleSoDiemExcelUpload(inputEl) {
  if (!inputEl.files || !inputEl.files.length) return;
  await processSelectedFiles(Array.from(inputEl.files));
  inputEl.value = '';
}

async function saveGradebookForClass() {
  const className = State.soDiemClass;
  const wrapper = document.getElementById('active-excel-sheet-render');

  if (!wrapper) {
    showToast('Chưa nạp file Excel Sổ điểm để lưu!', 'error');
    return;
  }

  const allRecords = await dbGetGradebookRecords();
  const existingRec = allRecords.find(r => r.className === className && (r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027'))) || {};

  const rows = wrapper.querySelectorAll('tbody tr');
  const updatedStudents = [];

  rows.forEach((tr, idx) => {
    const stt = tr.querySelector('td:nth-child(1)').textContent.trim();
    const studentId = tr.querySelector('td:nth-child(2)').textContent.trim();
    const name = tr.querySelector('td:nth-child(3)').textContent.trim();

    const tx1 = tr.querySelector('.score-tx1').value.trim();
    const tx2 = tr.querySelector('.score-tx2').value.trim();
    const tx3 = tr.querySelector('.score-tx3').value.trim();
    const tx4 = tr.querySelector('.score-tx4').value.trim();
    const gk  = tr.querySelector('.score-gk').value.trim();
    const ck  = tr.querySelector('.score-ck').value.trim();
    const tbm = tr.querySelector('.score-tbm').textContent.trim();
    const note = tr.querySelector('.student-note').value.trim();

    updatedStudents.push({
      stt, studentId, name, tx1, tx2, tx3, tx4, gk, ck, tbm, note
    });
  });

  const recordId = `so_diem_${State.academicYear}_${className}`;
  const record = {
    ...existingRec,
    id: recordId,
    academicYear: State.academicYear,
    className: className,
    students: updatedStudents,
    updatedAt: new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  };

  await dbSaveGradebookRecord(record);
  showToast(`Đã lưu điểm cho Sổ điểm Lớp ${className} (${updatedStudents.length} học sinh) thành công!`, 'success');
  await updateDashboardCounts();
}

function editGradebookForClass() {
  const editorCard = document.getElementById('so-diem-excel-viewer-card');
  if (editorCard) {
    editorCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    editorCard.classList.add('highlight-flash');
    setTimeout(() => editorCard.classList.remove('highlight-flash'), 2500);
  }
  showToast(`Đã sẵn sàng cho điểm & chỉnh sửa Lớp ${State.soDiemClass}!`, 'info');
}

function toggleExcelViewerFullscreen() {
  const wrapper = document.getElementById('active-excel-sheet-render');
  if (!wrapper || !wrapper.innerHTML.trim()) {
    showToast('Vui lòng nạp file Excel trước khi xem toàn màn hình!', 'error');
    return;
  }

  document.getElementById('viewer-file-title').textContent = `SỔ ĐIỂM EXCEL LỚP ${State.soDiemClass} (NĂM HỌC ${State.academicYear})`;
  const subEl = document.getElementById('viewer-file-sub');
  if (subEl) subEl.textContent = `Chế độ cho điểm toàn màn hình chuẩn Excel`;

  const contentEl = document.getElementById('viewer-file-content');
  contentEl.innerHTML = `<div class="excel-sheet-render">${wrapper.innerHTML}</div>`;

  resetViewerFullscreen();
  toggleViewerFullscreen();
  openModal('modal-viewer');
}

async function exportGradebookToExcel() {
  const className = State.soDiemClass;
  const allRecords = await dbGetGradebookRecords();
  const rec = allRecords.find(r => r.className === className && (r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027')));

  if (!rec || !rec.students || !rec.students.length) {
    showToast('Chưa có dữ liệu sổ điểm để tải xuống!', 'error');
    return;
  }

  if (rec.rawBase64) {
    try {
      const binaryString = atob(rec.rawBase64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const workbook = XLSX.read(bytes, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      const nameCol = rec.nameCol || 2;
      const tx1Col = rec.tx1Col || (nameCol + 1);
      const tx2Col = rec.tx2Col || (nameCol + 2);
      const tx3Col = rec.tx3Col || (nameCol + 3);
      const tx4Col = rec.tx4Col || (nameCol + 4);
      const gkCol  = rec.gkCol  || (nameCol + 5);
      const ckCol  = rec.ckCol  || (nameCol + 6);
      const tbmCol = rec.tbmCol || (nameCol + 7);
      const noteCol = rec.noteCol || (nameCol + 8);

      rec.students.forEach((st) => {
        const r = st.excelRowIdx;
        if (!r) return;

        const setCellVal = (cIdx, val) => {
          if (!val) return;
          const cellAddress = XLSX.utils.encode_cell({ r: r, c: cIdx });
          const num = parseFloat(val.replace(',', '.'));
          if (!isNaN(num)) {
            worksheet[cellAddress] = { t: 'n', v: num };
          } else {
            worksheet[cellAddress] = { t: 's', v: val };
          }
        };

        setCellVal(tx1Col, st.tx1);
        setCellVal(tx2Col, st.tx2);
        setCellVal(tx3Col, st.tx3);
        setCellVal(tx4Col, st.tx4);
        setCellVal(gkCol, st.gk);
        setCellVal(ckCol, st.ck);
        setCellVal(tbmCol, st.tbm);
        setCellVal(noteCol, st.note);
      });

      const fileName = `So_Diem_Lop_${className}_ChuânSo.xlsx`;
      XLSX.writeFile(workbook, fileName);
      showToast(`Đã xuất file Excel chuẩn 100% của Sở về máy: ${fileName}!`, 'success');
      return;
    } catch (e) {
      console.warn('Xuất file gốc thất bại, chuyển sang tạo file Excel chuẩn:', e);
    }
  }

  const yearStr = State.academicYear.replace('-', ' - ');
  const titleSubject = rec.titleSubject || `BẢNG KẾT QUẢ ĐÁNH GIÁ MÔN KHOA HỌC TỰ NHIÊN - LỚP ${className}`;
  const titleSemester = rec.titleSemester || `Học kỳ I - Năm học ${yearStr}`;

  const excelRows = [
    ["UBND XÃ QUANG HƯNG"],
    ["TRƯỜNG THCS QUANG HƯNG"],
    [""],
    [titleSubject],
    [titleSemester],
    [""],
    ["STT", "Mã học sinh", "Họ và tên", "ĐĐG TX1", "ĐĐG TX2", "ĐĐG TX3", "ĐĐG TX4", "ĐĐG GK", "ĐĐG CK", "TBM HKI", "Nhận xét HKI"]
  ];

  rec.students.forEach((st, idx) => {
    excelRows.push([
      st.stt || (idx + 1),
      st.studentId || '',
      st.name || '',
      st.tx1 ? parseFloat(st.tx1) || st.tx1 : '',
      st.tx2 ? parseFloat(st.tx2) || st.tx2 : '',
      st.tx3 ? parseFloat(st.tx3) || st.tx3 : '',
      st.tx4 ? parseFloat(st.tx4) || st.tx4 : '',
      st.gk  ? parseFloat(st.gk)  || st.gk  : '',
      st.ck  ? parseFloat(st.ck)  || st.ck  : '',
      st.tbm !== '--' ? parseFloat(st.tbm) || st.tbm : '',
      st.note || ''
    ]);
  });

  const worksheet = XLSX.utils.aoa_to_sheet(excelRows);
  worksheet['!cols'] = [
    { wch: 6 }, { wch: 15 }, { wch: 28 },
    { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 },
    { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 30 }
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, `SoDiem_${className}`);

  const fileName = `Bang_Diem_Lop_${className}_NamHoc_${State.academicYear}.xlsx`;
  XLSX.writeFile(workbook, fileName);

  showToast(`Đã tải xuống file Excel chuẩn: ${fileName}!`, 'success');
}

async function renderAttachedGradebookFiles(className) {
  const container = document.getElementById('so-diem-attached-files-list');
  if (!container) return;

  const allDocs = await dbGetAllDocs();
  const docs = allDocs.filter(d => d.category === 'SO_DIEM' && d.soDiemClass === className && (d.academicYear === State.academicYear || (!d.academicYear && State.academicYear === '2026-2027')));

  if (!docs.length) {
    container.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:20px;">Chưa nạp file Excel mẫu nào cho Lớp ${className}.</p>`;
    return;
  }

  let html = `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:50px;">Định dạng</th>
          <th>Tên Tệp Excel Sổ Điểm Mẫu Đã Nạp</th>
          <th style="width:120px;">Dung lượng</th>
          <th style="width:160px;">📅 Ngày nạp</th>
          <th style="width:180px;text-align:right;">Thao tác</th>
        </tr>
      </thead>
      <tbody>`;

  docs.forEach(doc => {
    html += `
      <tr>
        <td style="text-align:center;font-size:1.3rem;"><i class="fa-solid fa-file-excel text-green"></i></td>
        <td><strong style="color:var(--text-main);">${escHtml(doc.name)}</strong></td>
        <td style="font-size:0.88rem;color:var(--text-muted);">${doc.size}</td>
        <td style="font-size:0.88rem;color:var(--accent-gold);">${doc.date}</td>
        <td style="text-align:right;">
          <button class="btn btn-primary" style="padding:6px 10px;font-size:0.8rem;" onclick="viewOriginalFile('${doc.id}')"><i class="fa-solid fa-eye"></i> Xem File</button>
          <button class="btn btn-danger" style="padding:6px 8px;font-size:0.8rem;margin-left:4px;" onclick="deleteDocItem('${doc.id}')"><i class="fa-solid fa-trash"></i> Xóa</button>
        </td>
      </tr>`;
  });

  html += `</tbody></table>`;
  container.innerHTML = html;
}

/* ==========================================================================
   TKB TOÀN TRƯỜNG THEO NĂM HỌC
   ========================================================================== */

function triggerSchoolTkbUpload() {
  const input = document.getElementById('tkb-school-file-input');
  if (input) input.click();
}

async function handleSchoolTkbUpload(inputEl) {
  if (!inputEl.files || !inputEl.files.length) return;
  const file = inputEl.files[0];

  const allRecords = await dbGetSchoolTkb();
  const existingRecords = allRecords.filter(r => r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027'));
  const nextVer = existingRecords.length + 1;

  let defaultRangePrompt = 'Tuần 1 đến Tuần 7';
  if (nextVer === 2) defaultRangePrompt = 'Tuần 8 đến Tuần 15';
  else if (nextVer === 3) defaultRangePrompt = 'Tuần 16 đến Tuần 24';
  else if (nextVer === 4) defaultRangePrompt = 'Tuần 25 đến Tuần 32';
  else if (nextVer === 5) defaultRangePrompt = 'Tuần 33 đến Tuần 38';

  const userRangeStr = prompt(`NẠP TKB TOÀN TRƯỜNG (LẦN ${nextVer}):\n\nNhập phạm vi tuần áp dụng cho thời khóa biểu này (VD: "Tuần 1 đến Tuần 7", "Tuần 8 đến Tuần 15"...):`, defaultRangePrompt);
  if (userRangeStr === null) {
    inputEl.value = '';
    return;
  }

  const rangeText = userRangeStr.trim() || `Tuần ${nextVer}`;
  const startWeekMatch = rangeText.match(/\d+/);
  const startWeek = startWeekMatch ? parseInt(startWeekMatch[0], 10) : 1;

  showToast(`Đang nạp TKB Toàn trường Lần ${nextVer} (${rangeText}): ${file.name}...`, 'info');

  const dataUrl = await readFileAsDataUrl(file);
  const htmlContent = await parseFileToHtml(file);
  const uploadDateStr = new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

  const tkbRecord = {
    id: 'school_tkb_' + State.academicYear + '_' + Date.now(),
    name: file.name,
    versionNum: nextVer,
    applyFromWeek: startWeek,
    applyRangeStr: rangeText,
    versionTitle: `TKB Toàn Trường Lần ${nextVer} (${rangeText})`,
    academicYear: State.academicYear,
    type: file.name.split('.').pop().toUpperCase(),
    date: uploadDateStr,
    dataUrl: dataUrl,
    htmlContent: htmlContent
  };

  await dbSaveSchoolTkb(tkbRecord);
  State.selectedSchoolTkbId = tkbRecord.id;

  showToast(`⚡ Đã lưu TKB Lần ${nextVer} (${rangeText}) thành công!`, 'success');

  inputEl.value = '';
  await renderSchoolTkbArea();
}

async function renderSchoolTkbArea() {
  const container = document.getElementById('school-tkb-display-area');
  if (!container) return;

  const allRecords = await dbGetSchoolTkb();
  const records = allRecords.filter(r => r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027'));

  // Sắp xếp các lần đổi TKB theo thứ tự từ mới nhất đến cũ nhất
  records.sort((a, b) => (b.versionNum || 0) - (a.versionNum || 0) || (b.applyFromWeek || 0) - (a.applyFromWeek || 0));

  if (!records.length) {
    container.innerHTML = `
      <div class="school-tkb-placeholder">
        <i class="fa-solid fa-table-list" style="font-size:3.5rem;color:var(--accent-gold);margin-bottom:15px;"></i>
        <p style="font-size:1.1rem;font-weight:600;">Chưa nạp tệp Thời khóa biểu toàn trường nào cho Năm học ${State.academicYear.replace('-', ' - ')}.</p>
        <p style="font-size:0.9rem;color:var(--text-muted);margin-top:6px;">Trường đổi TKB 7 - 10 lần/năm? Bấm nút <strong>"+ NẠP TKB TOÀN TRƯỜNG"</strong> để nạp và tự do điền tuần áp dụng cho từng lần đổi!</p>
      </div>`;
    return;
  }

  // Chọn bản ghi đang xem
  let activeRecord = records.find(r => r.id === State.selectedSchoolTkbId);
  if (!activeRecord) {
    activeRecord = records[0];
    State.selectedSchoolTkbId = activeRecord.id;
  }

  const ext = activeRecord.name.split('.').pop().toLowerCase();
  let contentHtml = '';

  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext) && activeRecord.dataUrl) {
    contentHtml = `
      <div style="text-align:center;padding:15px;overflow:auto;">
        <div style="margin-bottom:12px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button class="btn btn-secondary" onclick="rotateInlineImage('school-tkb-inline-img', -90)" style="border-color:var(--accent-cyan);color:var(--accent-cyan);"><i class="fa-solid fa-rotate-left"></i> Xoay Trái 90°</button>
          <button class="btn btn-secondary" onclick="rotateInlineImage('school-tkb-inline-img', 90)" style="border-color:var(--accent-cyan);color:var(--accent-cyan);"><i class="fa-solid fa-rotate-right"></i> Xoay Phải 90°</button>
          <button class="btn btn-primary" onclick="viewSchoolTkbModal('${activeRecord.id}')"><i class="fa-solid fa-expand"></i> ⛶ Mở Xem Phóng To Màn Hình</button>
        </div>
        <div style="overflow:auto;padding:10px;">
          <img id="school-tkb-inline-img" src="${activeRecord.dataUrl}" style="max-width:100%;border-radius:8px;box-shadow:var(--shadow);transition:transform 0.25s ease;transform-origin:center center;" data-rotation="0" />
        </div>
      </div>`;
  } else {
    contentHtml = `<div class="word-a4-page" style="margin:0 auto;">${activeRecord.htmlContent || '<p>Nội dung TKB toàn trường đã được lưu trữ.</p>'}</div>`;
  }

  // Tạo bộ chọn phiên bản TKB
  let versionOptions = '';
  records.forEach(r => {
    const rangeStr = r.applyRangeStr || `Tuần ${r.applyFromWeek || 1}`;
    const vTitle = r.versionTitle || `TKB Lần ${r.versionNum || 1} (${rangeStr})`;
    versionOptions += `<option value="${r.id}" ${r.id === activeRecord.id ? 'selected' : ''}>${escHtml(vTitle)} - Nạp ngày ${r.date}</option>`;
  });

  // Tạo bảng lịch sử danh sách 7-10 lần đổi TKB trong năm
  let historyRowsHtml = '';
  records.forEach((r, idx) => {
    const rangeStr = r.applyRangeStr || `Tuần ${r.applyFromWeek || 1}`;
    const vTitle = r.versionTitle || `TKB Lần ${r.versionNum || (records.length - idx)} (${rangeStr})`;
    const isCurrent = r.id === activeRecord.id;

    historyRowsHtml += `
      <tr style="${isCurrent ? 'background:rgba(245,158,11,0.08);' : ''}">
        <td style="text-align:center;font-weight:bold;color:var(--accent-gold);">
          ${isCurrent ? '<i class="fa-solid fa-star text-gold"></i> ' : ''}Lần ${r.versionNum || (records.length - idx)}
        </td>
        <td>
          <strong style="color:var(--text-main);">${escHtml(vTitle)}</strong>
          <div style="font-size:0.78rem;color:var(--text-muted);">Tệp: ${escHtml(r.name)} (${r.type})</div>
        </td>
        <td style="font-size:0.85rem;color:var(--accent-cyan);font-weight:700;">
          <span>${escHtml(rangeStr)}</span>
          <button class="btn btn-ghost" style="padding:2px 6px;font-size:0.75rem;margin-left:4px;color:var(--accent-gold);" onclick="editSchoolTkbApplyRange('${r.id}')" title="Sửa phạm vi tuần áp dụng">
            <i class="fa-solid fa-pen-to-square"></i> Sửa
          </button>
        </td>
        <td style="font-size:0.82rem;color:var(--text-muted);">${r.date}</td>
        <td style="text-align:right;">
          <button class="btn ${isCurrent ? 'btn-accent' : 'btn-primary'}" style="padding:4px 10px;font-size:0.8rem;" onclick="selectSchoolTkbVersion('${r.id}')">
            <i class="fa-solid ${isCurrent ? 'fa-eye' : 'fa-hand-pointer'}"></i> ${isCurrent ? 'Đang xem' : 'Chọn xem'}
          </button>
          <button class="btn btn-secondary" style="padding:4px 10px;font-size:0.8rem;margin-left:4px;" onclick="viewSchoolTkbModal('${r.id}')">
            <i class="fa-solid fa-expand"></i> Phóng to
          </button>
          <button class="btn btn-danger" style="padding:4px 8px;font-size:0.8rem;margin-left:4px;" onclick="deleteSchoolTkb('${r.id}')">
            <i class="fa-solid fa-trash"></i> Xóa
          </button>
        </td>
      </tr>`;
  });

  container.innerHTML = `
    <div style="background:#090d16;padding:20px;border-radius:12px;border:1px solid var(--border-color);margin-bottom:25px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:15px;padding-bottom:12px;border-bottom:1px dashed var(--border-color);flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <label style="font-weight:800;color:var(--accent-gold);font-size:0.95rem;display:flex;align-items:center;gap:6px;">
            <i class="fa-solid fa-clock-rotate-left"></i> CHỌN LẦN ĐỔI TKB CẦN XEM (${records.length} lần nạp):
          </label>
          <select class="select-control" style="min-width:360px;font-weight:700;color:var(--accent-gold);" onchange="selectSchoolTkbVersion(this.value)">
            ${versionOptions}
          </select>
        </div>

        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" onclick="viewSchoolTkbModal('${activeRecord.id}')"><i class="fa-solid fa-expand"></i> Phóng To Màn Hình</button>
          <button class="btn btn-danger" onclick="deleteSchoolTkb('${activeRecord.id}')"><i class="fa-solid fa-trash"></i> Xóa Lần Này</button>
        </div>
      </div>

      <div style="max-height:70vh;overflow-y:auto;overflow-x:auto;">${contentHtml}</div>
    </div>

    <!-- BẢNG LỊCH SỬ 7-10 LẦN ĐỔI TKB TOÀN TRƯỜNG TRONG NĂM HỌC -->
    <div class="card" style="margin-top:20px;">
      <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;">
        <h3><i class="fa-solid fa-timeline text-gold"></i> LỊCH SỬ LƯU TRỮ CÁC LẦN ĐỔI TKB TOÀN TRƯỜNG (${records.length} lần đổi)</h3>
        <span style="font-size:0.82rem;color:var(--accent-cyan);">Tự do gõ và chỉnh sửa phạm vi tuần áp dụng</span>
      </div>

      <div class="docs-table-wrapper" style="margin-top:15px;">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:90px;text-align:center;">Lần Đổi</th>
              <th>Thời Khóa Biểu & Tệp Nạp</th>
              <th style="width:210px;">📅 Phạm Vi Tuần Áp Dụng</th>
              <th style="width:160px;">Thời Điểm Nạp</th>
              <th style="width:230px;text-align:right;">Thao Tác Xem / Quản Lý</th>
            </tr>
          </thead>
          <tbody>
            ${historyRowsHtml}
          </tbody>
        </table>
      </div>
    </div>`;
}

async function editSchoolTkbApplyRange(recId) {
  const records = await dbGetSchoolTkb();
  const rec = records.find(r => r.id === recId);
  if (!rec) return;

  const currentVal = rec.applyRangeStr || `Tuần ${rec.applyFromWeek || 1}`;
  const newVal = prompt(`SỬA PHẠM VI TUẦN ÁP DỤNG:\n\nNhập phạm vi tuần áp dụng cho Thời khóa biểu này (VD: "Tuần 1 đến Tuần 7", "Tuần 8 đến Tuần 15"...):`, currentVal);

  if (newVal === null) return;

  rec.applyRangeStr = newVal.trim() || currentVal;
  rec.versionTitle = `TKB Toàn Trường Lần ${rec.versionNum || 1} (${rec.applyRangeStr})`;

  await dbSaveSchoolTkb(rec);
  showToast(`⚡ Đã cập nhật phạm vi áp dụng: "${rec.applyRangeStr}"!`, 'success');
  await renderSchoolTkbArea();
}

function selectSchoolTkbVersion(recId) {
  State.selectedSchoolTkbId = recId;
  renderSchoolTkbArea();
}

async function viewSchoolTkbModal(recId) {
  const records = await dbGetSchoolTkb();
  const record = records.find(r => r.id === recId) || records[0];
  if (!record) return;

  document.getElementById('viewer-file-title').textContent = `TKB TOÀN TRƯỜNG (${record.academicYear || State.academicYear}): ${record.name}`;
  const subEl = document.getElementById('viewer-file-sub');
  if (subEl) subEl.textContent = `Nạp lên ngày: ${record.date} | Loại tệp: ${record.type}`;

  const contentEl = document.getElementById('viewer-file-content');
  const ext = record.name.split('.').pop().toLowerCase();

  resetViewerFullscreen();
  State.imgRotation = 0;
  State.imgScale = 1.0;

  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext) && record.dataUrl) {
    showImageViewerToolbar(true);
    contentEl.innerHTML = `<div style="text-align:center;overflow:auto;padding:30px 20px;min-height:450px;"><img id="viewer-img-target" src="${record.dataUrl}" style="max-width:90%;border-radius:6px;box-shadow:0 8px 25px rgba(0,0,0,0.5);transition:transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);transform-origin:center center;" /></div>`;
  } else {
    showImageViewerToolbar(false);
    contentEl.innerHTML = record.htmlContent || `<p>${escHtml(record.name)}</p>`;
  }

  openModal('modal-viewer');
}

async function deleteSchoolTkb(recId) {
  if (!confirm('Bạn có chắc chắn muốn xóa tệp Thời khóa biểu toàn trường này không?')) return;
  await dbDeleteSchoolTkb(recId);
  showToast('Đã xóa Thời khóa biểu toàn trường.', 'info');
  await renderSchoolTkbArea();
}

/* ==========================================================================
   QUẢN LÝ SỔ ĐẦU BÀI THEO NĂM HỌC (MỤC 9)
   ========================================================================== */

function initSdbView() {
  const dateInput = document.getElementById('sdb-date-input');
  if (dateInput) {
    dateInput.value = State.sdbDate;
    updateDayOfWeekLabel(State.sdbDate);
  }
  updateSdbTableTheme(State.sdbSession || 'SANG');
}

function updateSdbTableTheme(session) {
  const editorCard = document.getElementById('sdb-editor-card');
  if (!editorCard) return;

  if (session === 'SANG') {
    editorCard.classList.remove('sdb-theme-chieu');
    editorCard.classList.add('sdb-theme-sang');
  } else {
    editorCard.classList.remove('sdb-theme-sang');
    editorCard.classList.add('sdb-theme-chieu');
  }
}

function findPlanForSubjectAndClass(plans, subjectName, className) {
  if (!subjectName) return null;
  const gradeDigit = className ? className.charAt(0) : '';

  const cleanSubj = subjectName.toLowerCase()
    .replace(new RegExp(`khối\\s*${gradeDigit}`, 'gi'), '')
    .replace(/khối\s*\d+/gi, '')
    .replace(/lớp\s*\d+/gi, '')
    .trim();

  // Chỉ quét qua 9 Ô Kế hoạch đang có (Slot1 .. Slot9)
  const slotPlans = plans.filter(p => p.academicYear === State.academicYear && p.subjectKey && p.subjectKey.startsWith('Slot'));

  // 1. Ưu tiên 1: Khớp CẢ tên môn VÀ đúng khối lớp trong 9 Ô Kế hoạch
  let match = slotPlans.find(p => {
    if (!p.subjectName) return false;
    const pName = p.subjectName.toLowerCase();
    const hasSubj = pName.includes(cleanSubj) || (cleanSubj && pName.includes(cleanSubj.split(' ')[0]));
    const hasGrade = gradeDigit ? pName.includes(gradeDigit) : true;
    return hasSubj && hasGrade;
  });

  if (match) return match;

  // 2. Ưu tiên 2: Khớp tên môn trong 9 Ô Kế hoạch
  match = slotPlans.find(p => {
    if (!p.subjectName) return false;
    const pName = p.subjectName.toLowerCase();
    return pName.includes(cleanSubj) || (cleanSubj && pName.includes(cleanSubj.split(' ')[0]));
  });

  if (match) return match;

  // 3. Fallback: Trả về Ô 1 (Slot1) hoặc ô đầu tiên của Năm học
  return slotPlans.find(p => p.subjectKey === 'Slot1') || plans.find(p => p.academicYear === State.academicYear) || null;
}

async function onSdbClassSelectChange(tietIdx, className) {
  const sEl = document.getElementById(`sdb-t${tietIdx}-subject`);
  const lSel = document.getElementById(`sdb-t${tietIdx}-lesson-select`);
  const pSel = document.getElementById(`sdb-t${tietIdx}-period-select`);

  if (!className) {
    if (sEl) sEl.innerHTML = '<option value="">-- Môn học --</option>';
    if (lSel) lSel.innerHTML = '<option value="">-- Chọn bài dạy từ Kế hoạch --</option>';
    if (pSel) pSel.innerHTML = '<option value="Tiết 1">Tiết 1</option>';
    return;
  }

  const gradeDigit = className.charAt(0);
  const plans = await dbGetTeachingPlans();

  const matchingPlans = plans.filter(p => p.academicYear === State.academicYear && p.subjectKey && p.subjectKey.startsWith('Slot') && p.subjectName && p.subjectName.includes(gradeDigit));

  const subjects = new Set();
  matchingPlans.forEach(p => {
    let cleanName = p.subjectName.replace(new RegExp(`Khối\\s*${gradeDigit}`, 'gi'), '').trim();
    cleanName = cleanName.replace(new RegExp(`Khối\\s*\\d+`, 'gi'), '').trim();
    const nameToUse = cleanName || p.subjectName;
    if (nameToUse) subjects.add(nameToUse);
  });

  let optionsHtml = '';
  if (subjects.size > 0) {
    Array.from(subjects).forEach((subj, idx) => {
      optionsHtml += `<option value="${escHtml(subj)}">${escHtml(subj)}</option>`;
    });
  }
  
  // Bổ sung danh sách môn chuẩn để đảm bảo sEl luôn chứa môn cần chọn
  ['Hóa Học', 'Vật Lý', 'Sinh Học', 'Ngữ Văn', 'Toán', 'Tiếng Anh', 'Lịch Sử', 'Địa Lý'].forEach(s => {
    if (!subjects.has(s)) {
      optionsHtml += `<option value="${escHtml(s)}">${escHtml(s)}</option>`;
    }
  });

  if (sEl) {
    sEl.innerHTML = optionsHtml;
  }

  const selectedSubject = sEl ? sEl.value : '';
  await onSdbSubjectSelectChange(tietIdx, selectedSubject);
}

function cleanAndFilterPlanText(rawTextOrLines) {
  let lines = [];
  if (Array.isArray(rawTextOrLines)) {
    lines = rawTextOrLines;
  } else if (typeof rawTextOrLines === 'string') {
    lines = rawTextOrLines.split('\n');
  }

  const cleaned = [];

  lines.forEach(line => {
    let str = String(line || '').trim();
    if (!str) return;

    const lower = str.toLowerCase();

    // 1. Loại bỏ các dòng tiêu đề header, mẫu kế hoạch, chỉ dẫn rác
    if (lower.includes('mẫu kế hoạch bài dạy')) return;
    if (lower.includes('trường thcs')) return;
    if (lower.includes('phân môn:')) return;
    if (lower.includes('nguồn dữ liệu:')) return;
    if (lower.includes('bộ sách:')) return;
    if (lower.includes('lưu ý:')) return;
    if (lower.includes('thứ tự các dòng tương ứng')) return;
    if (lower.includes('giữ nguyên tên bài')) return;
    if (lower.includes('tên bài dạy') && lower.includes('nội dung')) return;
    if (lower === 'tiết ppct' || lower === 'tiết' || lower === 'stt' || lower === 'tuần' || lower === 'số tiết') return;
    if (lower === 'phòng bộ môn' || lower === 'tivi' || lower === 'bảng') return;

    // 2. Loại bỏ các dòng chỉ chứa chữ "Tiết 1", "Tiết 2", "Tiết 3"... hoặc chỉ chứa số
    if (lower.match(/^tiết\s*\d+\s*$/i)) return;
    if (lower.match(/^\d+$/)) return;

    cleaned.push(str);
  });

  return cleaned;
}

function sanitizePlanLessons(rawLessons, subjectName = 'Bài') {
  if (!rawLessons || !rawLessons.length) return [];

  const cleanedLines = cleanAndFilterPlanText(rawLessons);

  return cleanedLines.map((les) => {
    let cleanLes = String(les || '').trim();

    // Loại bỏ cụm rác mẫu cũ nếu có
    cleanLes = cleanLes.replace(/Bài\s*học\s*Phân\s*môn\s*[^\-:\n]+/gi, '');
    cleanLes = cleanLes.replace(/Phân\s*môn\s*[^\-:\n]+/gi, '');
    cleanLes = cleanLes.replace(/\(Tiết\s*\d+\)/gi, '');
    cleanLes = cleanLes.replace(/^(Bài\s*\d+\s*:\s*)[\s:\-\._]+/i, '$1');
    cleanLes = cleanLes.replace(/^[\s:\-\._]+/g, '').trim();

    return cleanLes;
  });
}

async function onSdbSubjectSelectChange(tietIdx, subjectName) {
  const cEl = document.getElementById(`sdb-t${tietIdx}-class`);
  const className = cEl ? cEl.value : '';

  const lSel = document.getElementById(`sdb-t${tietIdx}-lesson-select`);
  const pSel = document.getElementById(`sdb-t${tietIdx}-period-select`);

  if (!subjectName || !className) {
    if (lSel) lSel.innerHTML = '<option value="">-- Chọn bài dạy từ Kế hoạch --</option>';
    if (pSel) pSel.innerHTML = '<option value="Tiết 1">Tiết 1</option>';
    return;
  }

  const dateVal = (document.getElementById('sdb-date-input') ? document.getElementById('sdb-date-input').value : '') || State.sdbDate;
  const weekNum = getWeekNumFromDate(dateVal);

  const plans = await dbGetTeachingPlans();
  const plan = findPlanForSubjectAndClass(plans, subjectName, className);

  let sanitizedLessons = [];
  if (plan && plan.lessons && plan.lessons.length > 0) {
    sanitizedLessons = sanitizePlanLessons(plan.lessons, subjectName);
  } else {
    sanitizedLessons = Array.from({ length: 70 }, (_, i) => `Bài ${i + 1}: Bài học Phân môn ${subjectName} Khối ${className.charAt(0)} (Tiết ${i + 1})`);
  }

  if (sanitizedLessons.length > 0 && lSel) {
    let lHtml = '';
    const periodsPerW = plan ? (plan.periodsPerWeek || 2) : 2;
    let targetLessonIdx = (weekNum - 1) * periodsPerW + (tietIdx - 1);
    if (targetLessonIdx < 0) targetLessonIdx = 0;
    if (targetLessonIdx >= sanitizedLessons.length) targetLessonIdx = (weekNum - 1) % sanitizedLessons.length;

    sanitizedLessons.forEach((lesTitle, idx) => {
      lHtml += `<option value="${escHtml(lesTitle)}" ${idx === targetLessonIdx ? 'selected' : ''}>${escHtml(lesTitle)}</option>`;
    });

    lSel.innerHTML = lHtml;

    const selectedLesson = sanitizedLessons[targetLessonIdx] || sanitizedLessons[0];
    updateSdbPeriodOptions(tietIdx, selectedLesson, plan, targetLessonIdx + 1);
  } else {
    if (lSel) lSel.innerHTML = `<option value="Bài 1: Bài dạy Môn ${subjectName} Lớp ${className}">Bài 1: Bài dạy Môn ${subjectName} Lớp ${className}</option>`;
    updateSdbPeriodOptions(tietIdx, '', null, 1);
  }
}

async function onSdbLessonSelectChange(tietIdx, selectedLesson) {
  const className = document.getElementById(`sdb-t${tietIdx}-class`).value;
  const subjectName = document.getElementById(`sdb-t${tietIdx}-subject`).value;

  const plans = await dbGetTeachingPlans();
  const plan = findPlanForSubjectAndClass(plans, subjectName, className);

  let lessonNum = 1;
  if (plan && plan.lessons) {
    const idx = plan.lessons.findIndex(l => l === selectedLesson);
    if (idx !== -1) lessonNum = idx + 1;
  }

  updateSdbPeriodOptions(tietIdx, selectedLesson, plan, lessonNum);
}

function updateSdbPeriodOptions(tietIdx, lessonTitle, plan = null, defaultPeriodNum = 1) {
  const pSel = document.getElementById(`sdb-t${tietIdx}-period-select`);
  if (!pSel) return;

  const totalCount = (plan && plan.lessons && plan.lessons.length) ? plan.lessons.length : 70;
  const maxP = Math.max(totalCount, 70);

  let html = '';
  for (let p = 1; p <= maxP; p++) {
    const val = `Tiết ${p}`;
    html += `<option value="${val}" ${p === defaultPeriodNum ? 'selected' : ''}>${val}</option>`;
  }

  pSel.innerHTML = html;
}

function getDayOfWeekStr(dateStr) {
  if (!dateStr) return '';
  const d = parseDateIso(dateStr);
  const days = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return days[d.getDay()];
}

function updateDayOfWeekLabel(dateStr) {
  const labelEl = document.getElementById('sdb-day-of-week-label');
  if (labelEl) {
    labelEl.textContent = getDayOfWeekStr(dateStr);
  }
}

async function initSdbView() {
  const dateInput = document.getElementById('sdb-date-input');
  if (dateInput) {
    if (!dateInput.value) dateInput.value = State.sdbDate || '2026-09-07';
    State.sdbDate = dateInput.value;
    updateDayOfWeekLabel(dateInput.value);
  }
  await loadSdbFormForCurrentDate();
}

async function onSdbDateChange(dateVal) {
  State.sdbDate = dateVal;
  updateDayOfWeekLabel(dateVal);

  const w = getWeekNumFromDate(dateVal);
  const sdbSelect = document.getElementById('sdb-week-select');
  if (sdbSelect) sdbSelect.value = String(w);

  await loadSdbFormForCurrentDate();
}

async function switchSdbSession(session) {
  State.sdbSession = session;
  const sangBtn = document.getElementById('btn-session-sang');
  const chieuBtn = document.getElementById('btn-session-chieu');

  if (session === 'SANG') {
    if (sangBtn) sangBtn.classList.add('active');
    if (chieuBtn) chieuBtn.classList.remove('active');
  } else {
    if (chieuBtn) chieuBtn.classList.add('active');
    if (sangBtn) sangBtn.classList.remove('active');
  }

  updateSdbTableTheme(session);
  await loadSdbFormForCurrentDate();
}

async function loadSdbFormForCurrentDate() {
  clearSdbForm();
  const allRecords = await dbGetSdbRecords();
  const rec = allRecords.find(r => r.date === State.sdbDate && r.session === State.sdbSession && (r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027')));

  let hasActualLessons = false;
  if (rec && rec.lessons) {
    [1, 2, 3, 4].forEach(i => {
      if (rec.lessons[`t${i}`] && rec.lessons[`t${i}`].className && rec.lessons[`t${i}`].className.trim()) {
        hasActualLessons = true;
      }
    });
  }

  if (rec && rec.lessons && hasActualLessons) {
    for (let i = 1; i <= 4; i++) {
      const les = rec.lessons[`t${i}`] || {};
      const cEl = document.getElementById(`sdb-t${i}-class`);
      const sEl = document.getElementById(`sdb-t${i}-subject`);
      const lSel = document.getElementById(`sdb-t${i}-lesson-select`);
      const pSel = document.getElementById(`sdb-t${i}-period-select`);

      if (cEl) {
        cEl.value = les.className || '';
        if (les.className) {
          await onSdbClassSelectChange(i, les.className);
          if (sEl && les.subject) {
            sEl.value = les.subject;
            await onSdbSubjectSelectChange(i, les.subject);
          }
        }
      }
      if (lSel && les.lesson) {
        lSel.value = les.lesson;
        updateSdbPeriodOptions(i, les.lesson);
      }
      if (pSel && les.comment) pSel.value = les.comment;
    }
  } else {
    // Tự động điền theo TKB Cá nhân và Kế hoạch bài dạy ngay khi mở hoặc chọn ngày
    await autoFillSdbFromPlanAndTkb();
  }
}

function clearSdbForm() {
  [1, 2, 3, 4].forEach(i => {
    const cEl = document.getElementById(`sdb-t${i}-class`);
    const sEl = document.getElementById(`sdb-t${i}-subject`);
    const lSel = document.getElementById(`sdb-t${i}-lesson-select`);
    const pSel = document.getElementById(`sdb-t${i}-period-select`);

    if (cEl) cEl.value = '';
    if (sEl) sEl.innerHTML = '<option value="">-- Môn học --</option>';
    if (lSel) lSel.innerHTML = '<option value="">-- Chọn bài dạy từ Kế hoạch --</option>';
    if (pSel) pSel.innerHTML = '<option value="Tiết 1">Tiết 1</option>';
  });
}

async function autoFillSdbFromPlanAndTkb() {
  let dateInput = document.getElementById('sdb-date-input');
  if (dateInput && !dateInput.value) {
    dateInput.value = State.sdbDate || '2026-09-07';
    State.sdbDate = dateInput.value;
    updateDayOfWeekLabel(dateInput.value);
  }
  let dateVal = (dateInput ? dateInput.value : '') || State.sdbDate || '2026-09-07';

  let dayOfWeek = getDayOfWeekStr(dateVal);

  // Nếu rơi vào Chủ Nhật -> Tự chuyển sang Thứ 2
  if (dayOfWeek === 'Chủ Nhật') {
    dateVal = '2026-09-07';
    if (dateInput) dateInput.value = dateVal;
    State.sdbDate = dateVal;
    dayOfWeek = 'Thứ 2';
    updateDayOfWeekLabel(dateVal);
  }

  const weekNum = getWeekNumFromDate(dateVal);
  const session = State.sdbSession || 'SANG';

  // 1. Xác định giai đoạn TKB cá nhân theo tuần
  let phaseNum = 1;
  if (weekNum >= 33) phaseNum = 5;
  else if (weekNum >= 25) phaseNum = 4;
  else if (weekNum >= 17) phaseNum = 3;
  else if (weekNum >= 9) phaseNum = 2;

  const phases = await dbGetTkbPhases();
  const phase = phases.find(p => p.phaseNum === phaseNum && (p.academicYear === State.academicYear || (!p.academicYear && State.academicYear === '2026-2027'))) || (getDefaultSamplePhases())[phaseNum - 1];

  let filledCount = 0;

  let daySchedule = (phase && phase.schedule && phase.schedule[dayOfWeek] && phase.schedule[dayOfWeek][session]) ? phase.schedule[dayOfWeek][session] : null;

  // Ưu tiên cao nhất: Đọc trực tiếp từ tệp TKB cá nhân MỚI NHẤT vừa nạp trong danh mục THOI_KHOA_BIEU
  const docs = await dbGetDocs();
  const tkbDocs = docs.filter(d => d.category === 'THOI_KHOA_BIEU' && (d.htmlContent || d.textContent));
  const tkbDoc = tkbDocs.length > 0 ? tkbDocs[tkbDocs.length - 1] : null;

  if (tkbDoc) {
    const parsedSchedule = parsePersonalTkbFileToSchedule(tkbDoc.htmlContent || tkbDoc.textContent);
    if (parsedSchedule && parsedSchedule[dayOfWeek] && parsedSchedule[dayOfWeek][session]) {
      daySchedule = parsedSchedule[dayOfWeek][session];
    }
  }

  // Kiểm tra xem daySchedule có ít nhất 1 tiết dạy không
  let hasSlotsInSchedule = false;
  if (daySchedule) {
    [1, 2, 3, 4].forEach(t => {
      if (daySchedule[`t${t}`] && daySchedule[`t${t}`].className && daySchedule[`t${t}`].className.trim() !== '') {
        hasSlotsInSchedule = true;
      }
    });
  }

  // Nếu phase rỗng hoặc chưa nạp, lấy từ mẫu chuẩn mặc định
  if (!hasSlotsInSchedule) {
    const defaultPhases = getDefaultSamplePhases();
    const defaultPhase = defaultPhases[phaseNum - 1] || defaultPhases[0];
    if (defaultPhase && defaultPhase.schedule && defaultPhase.schedule[dayOfWeek] && defaultPhase.schedule[dayOfWeek][session]) {
      daySchedule = defaultPhase.schedule[dayOfWeek][session];
    }
  }

  for (let i = 1; i <= 4; i++) {
    const slot = daySchedule ? daySchedule[`t${i}`] : null;

    const cEl = document.getElementById(`sdb-t${i}-class`);
    const sEl = document.getElementById(`sdb-t${i}-subject`);
    const lSel = document.getElementById(`sdb-t${i}-lesson-select`);
    const pSel = document.getElementById(`sdb-t${i}-period-select`);

    if (slot && slot.className && slot.className.trim() && slot.className.trim() !== '--') {
      const rawClass = slot.className.trim();
      const subjName = slot.subjectName || slot.subjectKey || 'Hóa Học';

      if (cEl) {
        let matchedOpt = Array.from(cEl.options).find(o => 
          o.value && (
            o.value.toLowerCase() === rawClass.toLowerCase() ||
            rawClass.toLowerCase().includes(o.value.toLowerCase()) ||
            o.text.toLowerCase().includes(rawClass.toLowerCase())
          )
        );

        if (matchedOpt) {
          cEl.value = matchedOpt.value;
          await onSdbClassSelectChange(i, matchedOpt.value);

          if (sEl) {
            let foundOpt = Array.from(sEl.options).find(o => 
              o.value && (
                o.value.toLowerCase().includes(subjName.toLowerCase()) ||
                subjName.toLowerCase().includes(o.value.toLowerCase()) ||
                (subjName.toLowerCase().includes('hóa') && o.value.toLowerCase().includes('hóa')) ||
                (subjName.toLowerCase().includes('lý') && o.value.toLowerCase().includes('lý')) ||
                (subjName.toLowerCase().includes('sinh') && o.value.toLowerCase().includes('sinh'))
              )
            );

            if (foundOpt) {
              sEl.value = foundOpt.value;
            } else if (sEl.options.length > 0) {
              sEl.selectedIndex = 0;
            }
            await onSdbSubjectSelectChange(i, sEl.value || subjName);
          }
          filledCount++;
        }
      }
    } else {
      // Tiết trống theo TKB Cá Nhân -> Giữ nguyên chuẩn "-- Không dạy --"
      if (cEl) cEl.value = '';
      if (sEl) sEl.innerHTML = '<option value="">-- Môn học --</option>';
      if (lSel) lSel.innerHTML = '<option value="">-- Chọn bài dạy từ Kế hoạch --</option>';
      if (pSel) pSel.innerHTML = '<option value="Tiết 1">Tiết 1</option>';
    }
  }

  const editorCard = document.getElementById('sdb-editor-card');
  if (editorCard) {
    editorCard.classList.add('highlight-flash');
    setTimeout(() => editorCard.classList.remove('highlight-flash'), 1800);
  }

  if (filledCount > 0) {
    showToast(`⚡ Đã tự động liên kết ${filledCount} tiết dạy ${dayOfWeek} (${session === 'SANG' ? 'Buổi Sáng' : 'Buổi Chiều'}) theo đúng TKB cá nhân của bạn!`, 'success');
  } else {
    showToast(`Theo TKB cá nhân, ${dayOfWeek} (${session === 'SANG' ? 'Buổi Sáng' : 'Buổi Chiều'}) bạn không có tiết dạy nào.`, 'info');
  }
}

async function saveSdbRecord() {
  const dateVal = document.getElementById('sdb-date-input').value;
  if (!dateVal) {
    showToast('Vui lòng chọn ngày giảng dạy!', 'error');
    return;
  }

  const sessionName = State.sdbSession === 'SANG' ? 'Buổi Sáng' : 'Buổi Chiều';
  const dayStr = getDayOfWeekStr(dateVal);
  const weekNum = getWeekNumFromDate(dateVal);

  const lessons = {};
  let hasData = false;

  [1, 2, 3, 4].forEach(i => {
    const className = document.getElementById(`sdb-t${i}-class`).value;
    const subject = document.getElementById(`sdb-t${i}-subject`).value.trim();
    const lSel = document.getElementById(`sdb-t${i}-lesson-select`);
    const pSel = document.getElementById(`sdb-t${i}-period-select`);

    const lesson = lSel ? lSel.value.trim() : '';
    const comment = pSel ? pSel.value.trim() : 'Tiết 1/1';

    if (className || subject || lesson) hasData = true;

    lessons[`t${i}`] = { className, subject, lesson, comment };
  });

  if (!hasData) {
    showToast('Vui lòng chọn ít nhất 1 tiết dạy!', 'error');
    return;
  }

  const recordId = `sdb_${State.academicYear}_${dateVal}_${State.sdbSession}`;
  const dateParts = dateVal.split('-');
  const formattedDate = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;

  const record = {
    id: recordId,
    academicYear: State.academicYear,
    date: dateVal,
    formattedDate: formattedDate,
    dayOfWeek: dayStr,
    weekNum: weekNum,
    session: State.sdbSession,
    sessionName: sessionName,
    lessons: lessons,
    updatedAt: new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  };

  await dbSaveSdbRecord(record);
  showToast(`Đã lưu Sổ Đầu Bài Năm học ${State.academicYear} - Tuần ${weekNum} (${formattedDate})!`, 'success');

  await updateDashboardCounts();
  await renderSdbHistory();
}

async function viewSdbDetail(dateVal, session) {
  const allRecords = await dbGetSdbRecords();
  const rec = allRecords.find(r => r.date === dateVal && r.session === session && (r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027')));

  if (!rec) {
    showToast('Không tìm thấy dữ liệu sổ đầu bài này!', 'error');
    return;
  }

  document.getElementById('sdb-detail-modal-title').textContent = `📖 SỔ ĐẦU BÀI: NĂM HỌC ${rec.academicYear || State.academicYear} - TUẦN ${rec.weekNum || 1} (${rec.formattedDate}) - ${rec.sessionName}`;

  let tableHtml = `
    <table class="data-table" style="margin-top:10px;">
      <thead>
        <tr>
          <th style="width:70px;">Tiết</th>
          <th style="width:130px;">Lớp Dạy</th>
          <th style="width:140px;">Môn Học</th>
          <th>Tên Bài Dạy</th>
          <th style="width:140px;">Tiết theo PPCT</th>
        </tr>
      </thead>
      <tbody>`;

  [1, 2, 3, 4].forEach(i => {
    const les = rec.lessons[`t${i}`] || {};
    tableHtml += `
      <tr>
        <td style="font-weight:700;color:var(--accent-cyan);">Tiết ${i}</td>
        <td style="font-weight:700;color:var(--accent-gold);">${les.className ? 'Lớp ' + les.className : '-- Không dạy --'}</td>
        <td>${escHtml(les.subject || '-')}</td>
        <td>${escHtml(les.lesson || '-')}</td>
        <td style="font-weight:600;color:var(--accent-cyan);">${escHtml(les.comment || 'Tiết 1/1')}</td>
      </tr>`;
  });

  tableHtml += `</tbody></table>`;

  const btnEdit = document.getElementById('btn-sdb-modal-edit');
  if (btnEdit) {
    btnEdit.onclick = () => {
      closeModal('modal-sdb-detail');
      editSdbRecord(dateVal, session);
    };
  }

  document.getElementById('sdb-detail-modal-content').innerHTML = tableHtml;
  openModal('modal-sdb-detail');
}

async function editSdbRecord(dateVal, session) {
  State.sdbDate = dateVal;
  State.sdbSession = session;

  const dateInput = document.getElementById('sdb-date-input');
  if (dateInput) dateInput.value = dateVal;

  const w = getWeekNumFromDate(dateVal);
  const sdbSelect = document.getElementById('sdb-week-select');
  if (sdbSelect) sdbSelect.value = String(w);

  updateDayOfWeekLabel(dateVal);
  await switchSdbSession(session);

  const editorCard = document.getElementById('sdb-editor-card');
  if (editorCard) {
    editorCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    editorCard.classList.add('highlight-flash');
    setTimeout(() => editorCard.classList.remove('highlight-flash'), 2500);
  }

  showToast(`Đã cuộn lên biểu mẫu để bạn chỉnh sửa Sổ đầu bài ngày ${dateVal}!`, 'info');
}

async function renderSdbHistory() {
  const container = document.getElementById('sdb-history-list');
  if (!container) return;

  const allRecords = await dbGetSdbRecords();
  const records = allRecords.filter(r => r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027'));

  if (!records.length) {
    container.innerHTML = `<p style="text-align:center;color:var(--text-muted);padding:20px;">Chưa có nhật ký sổ đầu bài nào được lưu cho Năm học ${State.academicYear.replace('-', ' - ')}.</p>`;
    return;
  }

  let html = `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:90px;">Tuần Học</th>
          <th style="width:130px;">📅 Ngày Dạy</th>
          <th style="width:80px;">Thứ</th>
          <th style="width:130px;">Buổi</th>
          <th>Chi Tiết Tiết Dạy, Tên Bài Dạy & Tiết PPCT Đã Ghi</th>
          <th style="width:240px;text-align:right;">Thao Tác</th>
        </tr>
      </thead>
      <tbody>`;

  records.forEach(rec => {
    let detailStr = [];
    [1, 2, 3, 4].forEach(i => {
      const les = rec.lessons[`t${i}`];
      if (les && les.className) {
        let itemText = `<strong>Tiết ${i}:</strong> <span style="color:var(--accent-gold);font-weight:700;">Lớp ${les.className}</span> (${les.subject || 'Môn dạy'})`;
        
        if (les.lesson) {
          itemText += ` - <em style="color:#f8fafc;font-style:normal;">${escHtml(les.lesson)}</em>`;
        }
        if (les.comment) {
          itemText += ` <span style="color:var(--accent-cyan);font-weight:700;background:rgba(6,182,212,0.15);padding:2px 6px;border-radius:4px;border:1px solid rgba(6,182,212,0.3);">[${escHtml(les.comment)}]</span>`;
        }
        
        detailStr.push(itemText);
      }
    });

    const isSang = rec.session === 'SANG';
    const badgeHtml = isSang 
      ? `<span style="background:linear-gradient(135deg, rgba(245,158,11,0.2), rgba(217,119,6,0.3));color:#fbbf24;border:1px solid rgba(245,158,11,0.4);padding:4px 10px;border-radius:12px;font-weight:700;font-size:0.8rem;display:inline-flex;align-items:center;gap:6px;"><i class="fa-solid fa-sun"></i> Buổi Sáng</span>`
      : `<span style="background:linear-gradient(135deg, rgba(129,140,248,0.2), rgba(99,102,241,0.3));color:#a5b4fc;border:1px solid rgba(129,140,248,0.4);padding:4px 10px;border-radius:12px;font-weight:700;font-size:0.8rem;display:inline-flex;align-items:center;gap:6px;"><i class="fa-solid fa-moon"></i> Buổi Chiều</span>`;

    const rowBgStyle = isSang ? 'background:rgba(245,158,11,0.02);' : 'background:rgba(129,140,248,0.03);';

    html += `
      <tr style="${rowBgStyle}">
        <td style="font-weight:700;color:var(--accent-cyan);">Tuần ${rec.weekNum || 1}</td>
        <td style="font-weight:700;color:var(--accent-gold);">${rec.formattedDate}</td>
        <td style="font-weight:600;color:var(--text-main);">${rec.dayOfWeek}</td>
        <td>${badgeHtml}</td>
        <td style="font-size:0.88rem;line-height:1.7;">${detailStr.length ? detailStr.join('<br/>') : 'Chưa nhập chi tiết tiết'}</td>
        <td style="text-align:right;">
          <button class="btn btn-primary" style="padding:6px 10px;font-size:0.8rem;" onclick="viewSdbDetail('${rec.date}', '${rec.session}')">
            <i class="fa-solid fa-eye"></i> Xem Chi Tiết
          </button>
          <button class="btn btn-accent" style="padding:6px 10px;font-size:0.8rem;margin-left:4px;" onclick="editSdbRecord('${rec.date}', '${rec.session}')">
            <i class="fa-solid fa-pen-to-square"></i> Sửa
          </button>
          <button class="btn btn-danger" style="padding:6px 10px;font-size:0.8rem;margin-left:4px;" onclick="deleteSdbHistory('${rec.id}')">
            <i class="fa-solid fa-trash"></i> Xóa
          </button>
        </td>
      </tr>`;
  });

  html += `</tbody></table>`;
  container.innerHTML = html;
}

async function deleteSdbHistory(id) {
  if (!confirm('Bạn có chắc chắn muốn xóa nhật ký sổ đầu bài này không?')) return;
  await dbDeleteSdbRecord(id);
  showToast('Đã xóa nhật ký sổ đầu bài.', 'info');
  await updateDashboardCounts();
  await renderSdbHistory();
}

/* ==========================================================================
   QUẢN LÝ TÀI LIỆU CÁ NHÂN THEO TỪNG TUẦN HỌC (1-38) & NĂM HỌC
   ========================================================================== */

function triggerMainFilePicker() {
  State.pendingTargetCategory = State.currentCategory || 'HOP_HOI_DONG';
  const input = document.getElementById('main-file-input');
  if (input) input.click();
}

function triggerCategoryUpload(catKey) {
  State.pendingTargetCategory = catKey;
  const input = document.getElementById('main-file-input');
  if (input) input.click();
}

function setupFileInputEventListener() {
  const mainInput = document.getElementById('main-file-input');
  if (mainInput) {
    mainInput.addEventListener('change', async (e) => {
      if (e.target.files && e.target.files.length) {
        await processSelectedFiles(Array.from(e.target.files));
        e.target.value = '';
      }
    });
  }
}

async function processSelectedFiles(files) {
  const targetCategory = State.pendingTargetCategory || State.currentCategory || 'HOP_HOI_DONG';
  showToast(`Đang nạp ${files.length} tệp cho Năm học ${State.academicYear}...`, 'info');

  const selectedWeekNum = State.catWeek || getWeekNumFromDate(State.catDate);
  const weekRangeObj = getWeekDateRange(selectedWeekNum);
  const formattedMeetingDate = parseDateIso(State.catDate).toLocaleDateString('vi-VN');

  for (const file of files) {
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const dataUrl = await readFileAsDataUrl(file);
    const uploadDateStr = new Date().toLocaleDateString('vi-VN') + ' ' + new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const fileType = file.name.split('.').pop().toUpperCase();

    let rawBase64 = '';
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    rawBase64 = btoa(binary);

    let parsedDept = null;
    if (['XLSX', 'XLS', 'CSV'].includes(fileType)) {
      parsedDept = parseDepartmentExcelData(arrayBuffer, State.soDiemClass);
    }

    const htmlContent = await parseFileToHtml(file);

    const doc = {
      id: 'doc_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      name: file.name,
      category: targetCategory,
      soDiemClass: State.soDiemClass,
      academicYear: State.academicYear,
      weekNum: selectedWeekNum,
      weekRangeStr: `Tuần ${selectedWeekNum} (${weekRangeObj.startStr} - ${weekRangeObj.endStr})`,
      meetingDate: formattedMeetingDate,
      type: fileType,
      size: (file.size / 1024).toFixed(1) + ' KB',
      date: uploadDateStr,
      dataUrl: dataUrl,
      rawBase64: rawBase64,
      htmlContent: htmlContent,
      textContent: extractTextFromHtml(htmlContent)
    };

    await dbSaveDoc(doc);

    if (targetCategory === 'THOI_KHOA_BIEU') {
      try {
        const parsedSchedule = parsePersonalTkbFileToSchedule(htmlContent || doc.textContent);
        if (parsedSchedule) {
          const phases = await dbGetTkbPhases();
          for (let p = 1; p <= 5; p++) {
            let phase = phases.find(ph => ph.phaseNum === p && (ph.academicYear === State.academicYear || (!ph.academicYear && State.academicYear === '2026-2027'))) || (getDefaultSamplePhases())[p - 1];
            phase.schedule = parsedSchedule;
            await dbSaveTkbPhase(phase);
          }
          showToast('⚡ Đã liên kết TKB Cá nhân từ tệp nạp vào hệ thống Sổ Đầu Bài!', 'success');
        }
      } catch (err) {
        console.error('Lỗi trích xuất TKB cá nhân:', err);
      }
    }

    if (targetCategory === 'SO_DIEM' || ['XLSX', 'XLS', 'CSV'].includes(fileType)) {
      const recordId = `so_diem_${State.academicYear}_${State.soDiemClass}`;
      const record = {
        id: recordId,
        academicYear: State.academicYear,
        className: State.soDiemClass,
        fileName: file.name,
        rawBase64: rawBase64,
        titleSubject: parsedDept ? parsedDept.titleSubject : `BẢNG KẾT QUẢ ĐÁNH GIÁ MÔN KHOA HỌC TỰ NHIÊN - LỚP ${State.soDiemClass}`,
        titleSemester: parsedDept ? parsedDept.titleSemester : `Học kỳ I - Năm học ${State.academicYear.replace('-', ' - ')}`,
        codeCol: parsedDept ? parsedDept.codeCol : 1,
        nameCol: parsedDept ? parsedDept.nameCol : 2,
        tx1Col: parsedDept ? parsedDept.tx1Col : 3,
        tx2Col: parsedDept ? parsedDept.tx2Col : 4,
        tx3Col: parsedDept ? parsedDept.tx3Col : 5,
        tx4Col: parsedDept ? parsedDept.tx4Col : 6,
        gkCol: parsedDept ? parsedDept.gkCol : 7,
        ckCol: parsedDept ? parsedDept.ckCol : 8,
        tbmCol: parsedDept ? parsedDept.tbmCol : 9,
        noteCol: parsedDept ? parsedDept.noteCol : 10,
        students: (parsedDept && parsedDept.students && parsedDept.students.length) ? parsedDept.students : [],
        updatedAt: uploadDateStr
      };
      await dbSaveGradebookRecord(record);
    }
  }

  showToast(`Đã lưu ${files.length} tệp vào Tuần ${selectedWeekNum} thành công!`, 'success');

  await updateDashboardCounts();
  if (targetCategory === 'SO_DIEM' || State.currentCategory === 'SO_DIEM') {
    await loadGradebookForClass(State.soDiemClass);
  } else {
    await renderCategoryDocs(targetCategory);
  }
}

function extractTextFromHtml(htmlStr) {
  if (!htmlStr) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = htmlStr;
  return tmp.textContent || tmp.innerText || '';
}

async function renderCategoryDocs(categoryKey) {
  const container = (categoryKey === 'THOI_KHOA_BIEU') 
    ? document.getElementById('cat-docs-list-tkb') 
    : document.getElementById('cat-docs-list');

  if (!container) return;

  const allDocs = await dbGetAllDocs();
  let docs = allDocs.filter(d => d.category === categoryKey && (d.academicYear === State.academicYear || (!d.academicYear && State.academicYear === '2026-2027')));

  if (State.catFilterWeek && State.catFilterWeek !== 'ALL') {
    const filterW = parseInt(State.catFilterWeek, 10);
    docs = docs.filter(d => d.weekNum === filterW);
  }

  if (!docs.length) {
    container.innerHTML = `
      <div style="text-align:center;padding:30px;color:var(--text-muted);">
        <i class="fa-solid fa-folder-open" style="font-size:2.5rem;margin-bottom:10px;opacity:0.5;"></i>
        <p>Chưa có tài liệu nào trong <strong>${CATEGORY_MAP[categoryKey]}</strong> của Năm học ${State.academicYear.replace('-', ' - ')}.</p>
        <p style="font-size:0.85rem;margin-top:4px;">Bấm nút "+ NẠP TÀI LIỆU LÊN" để nạp biên bản/tài liệu họp lên tuần đang chọn.</p>
      </div>`;
    return;
  }

  let optionsFilter = `<option value="ALL" ${State.catFilterWeek === 'ALL' ? 'selected' : ''}>-- Xem Tất Cả 38 Tuần Học --</option>`;
  for (let w = 1; w <= 38; w++) {
    const range = getWeekDateRange(w);
    optionsFilter += `<option value="${w}" ${State.catFilterWeek == w ? 'selected' : ''}>Tuần ${w} (${range.startStr} - ${range.endStr})</option>`;
  }

  let html = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:15px;background:#0f172a;padding:10px 16px;border-radius:8px;border:1px solid var(--border-color);">
      <span style="font-size:0.9rem;font-weight:700;color:var(--accent-gold);"><i class="fa-solid fa-filter"></i> Lọc Tài Liệu Theo Tuần Họp:</span>
      <select class="select-control" style="width:340px;" onchange="State.catFilterWeek = this.value; renderCategoryDocs('${categoryKey}');">
        ${optionsFilter}
      </select>
    </div>

    <table class="data-table">
      <thead>
        <tr>
          <th style="width:50px;">Định dạng</th>
          <th>Tên Biên Bản / Tài Liệu Họp</th>
          <th style="width:200px;">📅 Tuần Học & Ngày Họp</th>
          <th style="width:110px;">Dung lượng</th>
          <th style="width:180px;text-align:right;">Thao tác</th>
        </tr>
      </thead>
      <tbody>`;

  docs.forEach(doc => {
    const iconClass = getFileIconClass(doc.name);
    const weekStr = doc.weekRangeStr || (doc.weekNum ? `Tuần ${doc.weekNum}` : 'Tuần 1');
    const meetingDateStr = doc.meetingDate || doc.date;

    html += `
      <tr>
        <td style="text-align:center;font-size:1.3rem;"><i class="${iconClass}"></i></td>
        <td>
          <strong style="color:var(--text-main);font-size:0.95rem;">${escHtml(doc.name)}</strong>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">Năm học: ${doc.academicYear || '2026-2027'} | Nạp ngày: ${doc.date}</div>
        </td>
        <td>
          <div style="display:inline-block;background:rgba(245,158,11,0.15);color:var(--accent-gold);border:1px solid rgba(245,158,11,0.3);padding:3px 10px;border-radius:15px;font-size:0.8rem;font-weight:700;margin-bottom:4px;">
            <i class="fa-solid fa-calendar-week"></i> ${weekStr}
          </div>
          <div style="font-size:0.78rem;color:var(--accent-cyan);"><i class="fa-solid fa-calendar-day"></i> Họp ngày: ${meetingDateStr}</div>
        </td>
        <td style="font-size:0.88rem;color:var(--text-muted);">${doc.size}</td>
        <td style="text-align:right;">
          <button class="btn btn-primary" style="padding:6px 12px;font-size:0.82rem;" onclick="viewOriginalFile('${doc.id}')">
            <i class="fa-solid fa-eye"></i> Xem Văn Bản
          </button>
          <button class="btn btn-danger" style="padding:6px 10px;font-size:0.82rem;margin-left:4px;" onclick="deleteDocItem('${doc.id}')">
            <i class="fa-solid fa-trash"></i> Xóa
          </button>
        </td>
      </tr>`;
  });

  html += `</tbody></table>`;
  container.innerHTML = html;
}

async function viewOriginalFile(docId) {
  State.currentViewDocId = docId;
  const doc = await dbGetDocById(docId);
  if (!doc) return;

  document.getElementById('viewer-file-title').textContent = doc.name;
  const subEl = document.getElementById('viewer-file-sub');
  if (subEl) subEl.textContent = `${doc.weekRangeStr || 'Tuần 1'} | Ngày họp: ${doc.meetingDate || doc.date} | Năm học: ${doc.academicYear || '2026-2027'}`;

  const contentEl = document.getElementById('viewer-file-content');
  const ext = doc.name.split('.').pop().toLowerCase();

  resetViewerFullscreen();
  State.imgRotation = 0;
  State.imgScale = 1.0;

  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext) && doc.dataUrl) {
    showImageViewerToolbar(true);
    contentEl.innerHTML = `<div style="text-align:center;overflow:auto;padding:30px 20px;min-height:450px;"><img id="viewer-img-target" src="${doc.dataUrl}" style="max-width:90%;border-radius:6px;box-shadow:0 8px 25px rgba(0,0,0,0.5);transition:transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);transform-origin:center center;" /></div>`;
  } else {
    showImageViewerToolbar(false);
    const html = doc.htmlContent || `<p>${escHtml(doc.textContent || '')}</p>`;
    contentEl.innerHTML = html;
  }

  openModal('modal-viewer');
}

function showImageViewerToolbar(show = true) {
  const tb = document.getElementById('image-viewer-toolbar');
  if (tb) {
    tb.style.display = show ? 'flex' : 'none';
  }
}

function applyViewerImageTransform() {
  const img = document.getElementById('viewer-img-target');
  if (!img) return;

  img.style.transform = `rotate(${State.imgRotation || 0}deg) scale(${State.imgScale || 1.0})`;
}

function rotateViewerImage(degDelta) {
  State.imgRotation = ((State.imgRotation || 0) + degDelta) % 360;
  applyViewerImageTransform();
  showToast(`🔄 Đã xoay ảnh ${State.imgRotation}°`, 'info');
}

function zoomViewerImage(scaleDelta) {
  State.imgScale = Math.max(0.3, Math.min(4.0, (State.imgScale || 1.0) + scaleDelta));
  applyViewerImageTransform();
  showToast(`🔍 Kích thước ảnh: ${Math.round(State.imgScale * 100)}%`, 'info');
}

function resetViewerImageTransform() {
  State.imgRotation = 0;
  State.imgScale = 1.0;
  applyViewerImageTransform();
  showToast('Đã đặt lại góc xoay và kích thước gốc', 'info');
}

function rotateInlineImage(imgId, degDelta) {
  const img = document.getElementById(imgId);
  if (!img) return;

  let current = parseInt(img.getAttribute('data-rotation') || '0', 10);
  current = (current + degDelta) % 360;
  img.setAttribute('data-rotation', current);
  img.style.transform = `rotate(${current}deg)`;
  showToast(`🔄 Đã xoay ảnh ${current}°`, 'info');
}

function toggleViewerFullscreen() {
  const viewerContainer = document.getElementById('word-viewer-container');
  const icon = document.getElementById('fullscreen-icon');
  const text = document.getElementById('fullscreen-text');

  if (!viewerContainer) return;

  State.isFullscreen = !State.isFullscreen;

  if (State.isFullscreen) {
    viewerContainer.classList.add('fullscreen');
    if (icon) icon.className = 'fa-solid fa-compress';
    if (text) text.textContent = 'Thu Nhỏ';
    showToast('Đã mở rộng xem toàn màn hình', 'info');
  } else {
    viewerContainer.classList.remove('fullscreen');
    if (icon) icon.className = 'fa-solid fa-expand';
    if (text) text.textContent = 'Toàn Màn Hình';
  }
}

function resetViewerFullscreen() {
  const viewerContainer = document.getElementById('word-viewer-container');
  const icon = document.getElementById('fullscreen-icon');
  const text = document.getElementById('fullscreen-text');

  State.isFullscreen = false;
  if (viewerContainer) viewerContainer.classList.remove('fullscreen');
  if (icon) icon.className = 'fa-solid fa-expand';
  if (text) text.textContent = 'Toàn Màn Hình';
}

async function downloadOriginalFile() {
  if (!State.currentViewDocId) return;
  const doc = await dbGetDocById(State.currentViewDocId);
  if (!doc) return;

  const a = document.createElement('a');
  a.href = doc.dataUrl || 'data:text/plain;charset=utf-8,' + encodeURIComponent(doc.textContent || doc.name);
  a.download = doc.name;
  a.click();
}

async function deleteDocItem(docId) {
  const doc = await dbGetDocById(docId);
  const name = doc ? doc.name : 'tài liệu này';

  if (!confirm(`XÁC NHẬN XÓA:\n\nBạn có chắc chắn muốn xóa file "${name}" khỏi kho lưu trữ cá nhân không?`)) {
    return;
  }

  await dbDeleteDoc(docId);
  showToast(`Đã xóa file "${name}" thành công!`, 'info');

  await updateDashboardCounts();
  if (State.currentCategory === 'SO_DIEM') {
    await renderAttachedGradebookFiles(State.soDiemClass);
  } else if (State.currentCategory) {
    await renderCategoryDocs(State.currentCategory);
  }
}

async function navigateTo(viewName) {
  State.currentView = viewName;

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const slug = viewName.toLowerCase().replace(/_/g, '-');
  const navEl = document.getElementById('nav-' + slug);
  if (navEl) navEl.classList.add('active');

  if (slug === 'ghi-so-dau-bai') {
    document.getElementById('view-ghi-so-dau-bai').classList.add('active');
    await loadSdbFormForCurrentDate();
    await renderSdbHistory();
    return;
  }

  if (slug === 'so-diem') {
    State.currentCategory = 'SO_DIEM';
    document.getElementById('view-so-diem').classList.add('active');
    await switchSoDiemClass(State.soDiemClass);
    return;
  }

  if (slug === 'thoi-khoa-bieu') {
    State.currentCategory = 'THOI_KHOA_BIEU';
    document.getElementById('view-thoi-khoa-bieu').classList.add('active');
    await renderCategoryDocs('THOI_KHOA_BIEU');
    await renderSchoolTkbArea();
    return;
  }

  const catKey = viewName.toUpperCase().replace(/-/g, '_');
  if (CATEGORY_MAP[catKey]) {
    State.currentCategory = catKey;
    document.getElementById('cat-view-title').textContent = CATEGORY_MAP[catKey];
    document.getElementById('view-category-generic').classList.add('active');

    initAcademicWeeks();
    await renderCategoryDocs(State.currentCategory);
    return;
  }

  const target = document.getElementById('view-' + slug);
  if (target) {
    target.classList.add('active');
  } else {
    document.getElementById('view-dashboard').classList.add('active');
  }
}

async function updateDashboardCounts() {
  const allDocs = await dbGetAllDocs();
  const allSdb = await dbGetSdbRecords();
  const allGradebooks = await dbGetGradebookRecords();

  const docs = allDocs.filter(d => d.academicYear === State.academicYear || (!d.academicYear && State.academicYear === '2026-2027'));
  const sdbRecords = allSdb.filter(r => r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027'));
  const gradebookRecords = allGradebooks.filter(r => r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027'));

  const docsEl = document.getElementById('dash-stat-docs');
  if (docsEl) docsEl.textContent = docs.length;

  const sdbEl = document.getElementById('dash-stat-sdb');
  if (sdbEl) sdbEl.textContent = sdbRecords.length;

  const sodiemEl = document.getElementById('dash-stat-sodiem');
  if (sodiemEl) sodiemEl.textContent = gradebookRecords.length;

  const counts = {};
  Object.keys(CATEGORY_MAP).forEach(k => counts[k] = 0);

  docs.forEach(d => {
    if (counts[d.category] !== undefined) counts[d.category]++;
  });

  const catIdMap = {
    HOP_HOI_DONG:       'cnt-hop-hoi-dong',
    HOP_TO_CHUYEN_MON:  'cnt-hop-to-chuyen-mon',
    HOP_DAU_TUAN:       'cnt-hop-dau-tuan',
    THOI_KHOA_BIEU:     'cnt-thoi-khoa-bieu',
    VAN_BAN_CONG_VAN:   'cnt-van-ban-cong-van',
    KE_HOACH_CA_NHAN:   'cnt-ke-hoach-ca-nhan',
    GIAO_AN_CHUYEN_MON: 'cnt-giao-an-chuyen-mon'
  };

  Object.entries(catIdMap).forEach(([key, elId]) => {
    const el = document.getElementById(elId);
    if (el) el.textContent = `${counts[key]} tài liệu`;
  });

  const sdbCntEl = document.getElementById('cnt-ghi-so-dau-bai');
  if (sdbCntEl) sdbCntEl.textContent = `${sdbRecords.length} nhật ký`;

  const sodiemCntEl = document.getElementById('cnt-so-diem');
  if (sodiemCntEl) sodiemCntEl.textContent = `9 Lớp học`;
}

function getFileIconClass(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  if (ext === 'pdf') return 'fa-solid fa-file-pdf text-danger';
  if (['doc', 'docx'].includes(ext)) return 'fa-solid fa-file-word text-cyan';
  if (['xls', 'xlsx'].includes(ext)) return 'fa-solid fa-file-excel text-green';
  if (['jpg', 'jpeg', 'png'].includes(ext)) return 'fa-solid fa-file-image text-gold';
  if (ext === 'txt') return 'fa-solid fa-file-lines text-muted';
  return 'fa-solid fa-file';
}

function setupDragAndDrop() {
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', async (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length) {
      await processSelectedFiles(Array.from(e.dataTransfer.files));
    }
  });
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('hidden');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('hidden');
}

function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.style.cssText = 'background:#1e293b;color:white;padding:12px 20px;border-radius:8px;margin-top:10px;box-shadow:0 4px 12px rgba(0,0,0,0.3);border-left:4px solid var(--accent-cyan);font-size:0.9rem;';
  if (type === 'success') toast.style.borderLeftColor = '#22c55e';
  if (type === 'error') toast.style.borderLeftColor = '#ef4444';
  toast.textContent = msg;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

/* ==========================================================================
   TÍNH NĂNG XUẤT FILE WORD CHI TIẾT KÝ SỔ ĐẦU BÀI THEO LỚP & MÔN
   ========================================================================== */

async function openExportSdbWordModal() {
  openModal('modal-export-sdb-word');
  try {
    const classSelect = document.getElementById('export-sdb-class-select');
    if (classSelect) {
      if (!classSelect.value) classSelect.value = '9A';
    }
    await updateExportSubjectOptions();
    await onExportSdbModalChange();
  } catch (err) {
    console.error('Lỗi khởi tạo modal xuất file Word ký sổ:', err);
  }
}

async function updateExportSubjectOptions() {
  const classSelect = document.getElementById('export-sdb-class-select');
  const subjSelect = document.getElementById('export-sdb-subject-select');
  if (!classSelect || !subjSelect) return;

  const selectedClass = classSelect.value || '9A';
  const plans = await dbGetTeachingPlans();
  const allRecords = await dbGetSdbRecords();

  const subjects = new Set();

  plans.forEach(p => {
    if (p.subjectName) {
      const gDigit = selectedClass.charAt(0);
      if (p.subjectName.includes(gDigit) || (p.subjectKey && p.subjectKey.includes(gDigit))) {
        let cleanName = p.subjectName.replace(new RegExp(`Khối\\s*${gDigit}`, 'gi'), '').trim();
        cleanName = cleanName.replace(new RegExp(`Khối\\s*\\d+`, 'gi'), '').trim();
        if (cleanName) subjects.add(cleanName);
        else subjects.add(p.subjectName);
      }
    }
  });

  allRecords.forEach(r => {
    if (r.lessons) {
      [1, 2, 3, 4].forEach(i => {
        const les = r.lessons[`t${i}`];
        if (les && les.className === selectedClass && les.subject) {
          subjects.add(les.subject.trim());
        }
      });
    }
  });

  let html = `<option value="ALL">-- Tất cả các môn (${subjects.size > 0 ? Array.from(subjects).join(', ') : 'Xuất riêng từng môn'}) --</option>`;
  subjects.forEach(subj => {
    html += `<option value="${escHtml(subj)}">Môn ${escHtml(subj)} - Lớp ${selectedClass}</option>`;
  });

  if (!subjects.size) {
    html += `<option value="Hóa Học">Môn Hóa Học - Lớp ${selectedClass}</option>`;
    html += `<option value="Vật Lý">Môn Vật Lý - Lớp ${selectedClass}</option>`;
  }

  subjSelect.innerHTML = html;
}

async function onExportSdbModalChange() {
  const classSelect = document.getElementById('export-sdb-class-select');
  const subjSelect = document.getElementById('export-sdb-subject-select');
  const weekSelect = document.getElementById('export-sdb-week-select');
  const previewBox = document.getElementById('export-sdb-word-preview');
  const infoSpan = document.getElementById('export-sdb-modal-info');

  if (!classSelect || !subjSelect || !weekSelect || !previewBox) return;

  const className = classSelect.value;
  const targetSubject = subjSelect.value;
  const toWeek = parseInt(weekSelect.value, 10) || 38;

  const reports = await compileSdbReportData(className, targetSubject, 1, toWeek);

  let fullPreviewHtml = '';
  let totalRows = 0;

  reports.forEach(rep => {
    totalRows += rep.rows.length;
    fullPreviewHtml += buildSdbWordHtmlDoc(rep.className, rep.subjectName, rep.rows, 1, toWeek);
  });

  previewBox.innerHTML = fullPreviewHtml;

  if (infoSpan) {
    if (targetSubject === 'ALL') {
      infoSpan.textContent = `⚡ Chuẩn bị xuất ${reports.length} tệp Word riêng biệt (${totalRows} tiết dạy của ${reports.length} môn thuộc Lớp ${className} từ Tuần 1 - Tuần ${toWeek})`;
    } else {
      infoSpan.textContent = `⚡ Chuẩn bị xuất 1 tệp Word (${totalRows} tiết dạy Môn ${targetSubject} - Lớp ${className} từ Tuần 1 - Tuần ${toWeek})`;
    }
  }
}

async function compileSdbReportData(className, targetSubject, fromWeek = 1, toWeek = 38) {
  const allRecords = await dbGetSdbRecords();
  const plans = await dbGetTeachingPlans();

  let subjectList = [];
  if (targetSubject === 'ALL') {
    const subjectsSet = new Set();
    const gDigit = className.charAt(0);

    const slotPlans = plans.filter(p => p.academicYear === State.academicYear && p.subjectKey && p.subjectKey.startsWith('Slot'));
    slotPlans.forEach(p => {
      if (p.subjectName && p.subjectName.includes(gDigit)) {
        let cleanName = p.subjectName.replace(new RegExp(`Khối\\s*${gDigit}`, 'gi'), '').trim();
        cleanName = cleanName.replace(new RegExp(`Khối\\s*\\d+`, 'gi'), '').trim();
        subjectsSet.add(cleanName || p.subjectName);
      }
    });

    allRecords.forEach(r => {
      if (r.lessons) {
        [1, 2, 3, 4].forEach(i => {
          const les = r.lessons[`t${i}`];
          if (les && les.className === className && les.subject) {
            subjectsSet.add(les.subject.trim());
          }
        });
      }
    });

    subjectList = Array.from(subjectsSet);
    if (!subjectList.length) subjectList = ['Hóa Học'];
  } else {
    subjectList = [targetSubject];
  }

  const reports = [];

  for (const subjName of subjectList) {
    const rows = [];
    let stt = 1;

    // Lấy đúng Kế hoạch bài dạy đã lưu từ 9 Ô tương ứng với Môn & Khối
    const plan = findPlanForSubjectAndClass(plans, subjName, className);
    let lessonsList = plan && plan.lessons ? plan.lessons : [];

    // Làm sạch và lọc tên bài
    lessonsList = sanitizePlanLessons(lessonsList, subjName);

    const periodsPerW = plan ? (plan.periodsPerWeek || 2) : 2;

    for (let w = fromWeek; w <= toWeek; w++) {
      const weekRecords = allRecords.filter(r => r.weekNum === w && (r.academicYear === State.academicYear || (!r.academicYear && State.academicYear === '2026-2027')));
      let lessonCountInWeek = 0;

      // 1. Quét các tiết đã được ghi / đã dạy trong Sổ đầu bài cho lớp và môn này
      weekRecords.forEach(r => {
        if (r.lessons) {
          [1, 2, 3, 4].forEach(tIdx => {
            const les = r.lessons[`t${tIdx}`];
            if (les && les.className === className) {
              const lesSubj = les.subject ? les.subject.toLowerCase() : '';
              if (!subjName || lesSubj.includes(subjName.toLowerCase()) || subjName.toLowerCase().includes(lesSubj)) {
                lessonCountInWeek++;
                rows.push({
                  stt: stt++,
                  weekNum: w,
                  dateStr: `${r.formattedDate} (${r.dayOfWeek})`,
                  sessionTiet: `${r.sessionName} - Tiết ${tIdx}`,
                  lessonName: les.lesson || '',
                  periodPpct: les.comment || `Tiết ${stt - 1}`,
                  periodPpctNum: stt - 1,
                  isFuture: false // Tiết đã dạy & đã ghi Sổ!
                });
              }
            }
          });
        }
      });

      // 2. Nếu tuần này chưa ghi / chưa dạy hoặc thiếu tiết theo PPCT: Tự điền tiết dự kiến từ Kế hoạch gốc
      if (lessonCountInWeek < periodsPerW) {
        const needed = periodsPerW - lessonCountInWeek;
        for (let p = 0; p < needed; p++) {
          const lIdx = rows.length; // Chỉ số bài dạy theo Kế hoạch
          const dateObj = getDateFromWeekAndOffset(w, p * 2);
          const planLessonName = (lIdx < lessonsList.length) ? lessonsList[lIdx] : `Bài dạy tiết ${lIdx + 1}`;

          rows.push({
            stt: stt++,
            weekNum: w,
            dateStr: `${dateObj.formattedDate} (${dateObj.dayOfWeek})`,
            sessionTiet: `Buổi Sáng - Tiết ${p + 1}`,
            lessonName: planLessonName,
            periodPpct: `Tiết ${lIdx + 1}`,
            periodPpctNum: lIdx + 1,
            isFuture: true // Tiết dự kiến chưa dạy!
          });
        }
      }
    }

    reports.push({
      className: className,
      subjectName: subjName,
      rows: rows
    });
  }

  return reports;
}

function getDateFromWeekAndOffset(weekNum, dayOffset) {
  const startDate = parseDateIso('2026-09-07');
  const targetDate = new Date(startDate);
  targetDate.setDate(startDate.getDate() + (weekNum - 1) * 7 + dayOffset);

  const days = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const dd = String(targetDate.getDate()).padStart(2, '0');
  const mm = String(targetDate.getMonth() + 1).padStart(2, '0');
  const yyyy = targetDate.getFullYear();

  return {
    formattedDate: `${dd}/${mm}/${yyyy}`,
    dayOfWeek: days[targetDate.getDay()]
  };
}

function buildSdbWordHtmlDoc(className, subjectName, rows, fromWeek, toWeek) {
  let tableRowsHtml = '';

  if (rows && rows.length) {
    rows.forEach(r => {
      let lessonTd = '';
      let periodTd = '';

      if (r.isFuture) {
        // Tiết dự kiến chưa dạy -> Chữ màu xanh (#0284c7) nghiêng + Nhãn "(Dự kiến chưa dạy)"
        lessonTd = `<td style="border:1px solid #000;padding:5px;color:#0284c7;font-style:italic;">
                      ${escHtml(r.lessonName)} 
                      <span style="font-size:8.5pt;color:#0284c7;font-style:italic;display:inline-block;margin-left:4px;">(Dự kiến chưa dạy)</span>
                    </td>`;
        periodTd = `<td style="text-align:center;border:1px solid #000;padding:5px;font-weight:bold;color:#0284c7;font-style:italic;">${escHtml(r.periodPpct)}</td>`;
      } else {
        // Tiết đã dạy & đã ký sổ -> Chữ màu đen chuẩn mực
        lessonTd = `<td style="border:1px solid #000;padding:5px;font-weight:bold;color:#000000;">${escHtml(r.lessonName)}</td>`;
        periodTd = `<td style="text-align:center;border:1px solid #000;padding:5px;font-weight:bold;color:#000000;">${escHtml(r.periodPpct)}</td>`;
      }

      tableRowsHtml += `
        <tr>
          <td style="text-align:center;border:1px solid #000;padding:5px;">${r.stt}</td>
          <td style="text-align:center;border:1px solid #000;padding:5px;font-weight:bold;">Tuần ${r.weekNum}</td>
          <td style="text-align:center;border:1px solid #000;padding:5px;">${r.dateStr}</td>
          <td style="text-align:center;border:1px solid #000;padding:5px;">${r.sessionTiet}</td>
          ${lessonTd}
          ${periodTd}
          <td style="text-align:center;border:1px solid #000;padding:5px;">${r.isFuture ? '<span style="font-size:8pt;color:#94a3b8;">Chưa ký</span>' : ''}</td>
        </tr>`;
    });
  } else {
    tableRowsHtml = `<tr><td colspan="7" style="text-align:center;padding:20px;color:#64748b;border:1px solid #000;">Chưa có dữ liệu tiết dạy cho Môn ${escHtml(subjectName)} Lớp ${className} từ Tuần ${fromWeek} đến Tuần ${toWeek}</td></tr>`;
  }

  return `
    <div style="font-family:'Times New Roman', serif;font-size:12pt;line-height:1.4;color:#000;margin-bottom:30px;background:#fff;padding:20px;border:1px solid #cbd5e1;border-radius:4px;">
      <table style="width:100%;border:none;margin-bottom:15px;">
        <tr>
          <td style="width:45%;text-align:center;vertical-align:top;border:none;">
            <strong style="font-size:11pt;">TRƯỜNG THCS QUANG HƯNG</strong><br/>
            <b style="font-size:10.5pt;">TỔ KHOA HỌC TỰ NHIÊN</b><br/>
            -------------------
          </td>
          <td style="width:55%;text-align:center;vertical-align:top;border:none;">
            <strong style="font-size:11pt;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br/>
            <b style="font-size:10.5pt;">Độc lập - Tự do - Hạnh phúc</b><br/>
            -------------------
          </td>
        </tr>
      </table>

      <h3 style="text-align:center;margin:6px 0;font-size:14pt;font-weight:bold;color:#1e3a8a;">BẢNG TỔNG HỢP TIẾT DẠY ĐỐI CHIẾU KÝ SỔ ĐẦU BÀI</h3>
      <h4 style="text-align:center;margin:2px 0 10px 0;font-size:12pt;font-weight:bold;color:#d97706;">
        MÔN HỌC: ${escHtml(subjectName.toUpperCase())} — LỚP: ${escHtml(className)}
      </h4>
      <p style="text-align:center;font-style:italic;margin-top:2px;font-size:10.5pt;color:#475569;">
        (Phục vụ giáo viên đối chiếu ghi ngày giảng dạy, tên bài học và ký sổ đầu bài chuẩn xác)
      </p>

      <div style="margin:15px 0;font-size:11pt;display:flex;justify-content:space-between;flex-wrap:wrap;">
        <span><strong>Giáo viên giảng dạy:</strong> Hoàng Vân</span>
        <span><strong>Năm học:</strong> ${State.academicYear.replace('-', ' - ')} | <strong>Phạm vi:</strong> Từ Tuần ${fromWeek} đến Tuần ${toWeek}</span>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:10.5pt;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="width:40px;border:1px solid #000;padding:6px;text-align:center;">STT</th>
            <th style="width:65px;border:1px solid #000;padding:6px;text-align:center;">Tuần</th>
            <th style="width:110px;border:1px solid #000;padding:6px;text-align:center;">Ngày Dạy</th>
            <th style="width:110px;border:1px solid #000;padding:6px;text-align:center;">Buổi / Tiết</th>
            <th style="border:1px solid #000;padding:6px;text-align:center;">Tên Bài Dạy (Theo PPCT)</th>
            <th style="width:85px;border:1px solid #000;padding:6px;text-align:center;">Tiết PPCT</th>
            <th style="width:100px;border:1px solid #000;padding:6px;text-align:center;">Ký Sổ</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>

      <div style="margin-top:12px;font-size:9.5pt;color:#475569;display:flex;gap:20px;">
        <span><strong style="color:#000000;">■ Chữ màu đen:</strong> Tiết đã giảng dạy & đã ký sổ</span>
        <span><strong style="color:#0284c7;font-style:italic;">■ Chữ màu xanh (dự kiến):</strong> Tiết dự kiến chưa dạy (lấy chuẩn từ Kế hoạch)</span>
      </div>

      <table style="width:100%;margin-top:25px;border:none;">
        <tr>
          <td style="width:50%;border:none;"></td>
          <td style="width:50%;text-align:center;border:none;font-size:11pt;">
            <em>Quang Hưng, ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}</em><br/>
            <strong>GIÁO VIÊN GIẢNG DẠY</strong><br/><br/><br/><br/>
            <strong>Hoàng Vân</strong>
          </td>
        </tr>
      </table>
    </div>`;
}

async function downloadSelectedSdbWordReport() {
  const classSelect = document.getElementById('export-sdb-class-select');
  const subjSelect = document.getElementById('export-sdb-subject-select');
  const weekSelect = document.getElementById('export-sdb-week-select');

  if (!classSelect || !subjSelect || !weekSelect) return;

  const className = classSelect.value;
  const targetSubject = subjSelect.value;
  const toWeek = parseInt(weekSelect.value, 10) || 10;

  const reports = await compileSdbReportData(className, targetSubject, 1, toWeek);

  if (!reports || !reports.length) {
    showToast('Không tìm thấy dữ liệu tiết dạy để xuất file Word!', 'error');
    return;
  }

  showToast(`Đang tạo và tải file Word ký sổ cho Lớp ${className}...`, 'info');

  reports.forEach(rep => {
    const docHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Ký Sổ Đầu Bài - Môn ${rep.subjectName} Lớp ${rep.className}</title>
        <style>
          @page { size: A4 portrait; margin: 20mm 15mm 20mm 15mm; }
          body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.4; color: #000; }
        </style>
      </head>
      <body>
        ${buildSdbWordHtmlDoc(rep.className, rep.subjectName, rep.rows, 1, toWeek)}
      </body>
      </html>`;

    const blob = new Blob(['\ufeff' + docHtml], { type: 'application/msword;charset=utf-8' });
    const cleanSubj = rep.subjectName.replace(/[^a-zA-Z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ_\s]/g, '').trim().replace(/\s+/g, '_');
    const fileName = `Ky_So_Dau_Bai_Mon_${cleanSubj}_Lop_${rep.className}_Tuan_1_${toWeek}.doc`;

    downloadBlob(blob, fileName);
  });

  showToast(`⚡ Đã tải xong ${reports.length} file Word Ký sổ độc lập cho Lớp ${className}!`, 'success');
}

async function printSelectedSdbWordReport() {
  const previewBox = document.getElementById('export-sdb-word-preview');
  if (!previewBox || !previewBox.innerHTML) return;

  const printWin = window.open('', '_blank', 'width=900,height=800');
  printWin.document.write(`
    <html>
      <head>
        <title>In Bảng Ký Sổ Đầu Bài</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Times New Roman', serif; margin: 0; padding: 20px; }
        </style>
      </head>
      <body>
        ${previewBox.innerHTML}
        <script>window.onload = function() { window.print(); window.close(); }</script>
      </body>
    </html>
  `);
  printWin.document.close();
}

/* --- TẢI FILE MẪU CHUẨN KẾ HOẠCH BÀI DẠY (WORD & EXCEL) --- */

function downloadSampleTeachingPlanDoc() {
  const sampleDocHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>Mẫu Kế Hoạch Bài Dạy PPCT Chuẩn Hệ Thống</title>
      <style>
        body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.5; color: #000; padding: 20px; }
        h3 { text-align: center; color: #1e3a8a; font-size: 14pt; font-weight: bold; margin-bottom: 5px; }
        h4 { text-align: center; color: #d97706; font-size: 12pt; font-weight: bold; margin-top: 0; }
        .instruction-box { background-color: #f8fafc; border: 1px solid #cbd5e1; padding: 12px 15px; border-radius: 6px; margin-bottom: 15px; font-size: 11pt; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11pt; }
        th, td { border: 1px solid #000; padding: 7px 10px; text-align: left; }
        th { background-color: #f1f5f9; font-weight: bold; text-align: center; }
      </style>
    </head>
    <body>
      <h3>MẪU KẾ HOẠCH BÀI DẠY VÀ PHÂN PHỐI CHƯƠNG TRÌNH (PPCT) CHUẨN ĐỒNG BỘ HỆ THỐNG</h3>
      <h4>TRƯỜNG THCS QUANG HƯNG — NĂM HỌC 2026 - 2027</h4>

      <div class="instruction-box">
        <strong>📌 HƯỚNG DẪN DÀNH CHO GIÁO VIÊN:</strong><br/>
        1. Bạn có thể tự gõ danh sách các Bài dạy của mình vào bảng bên dưới (mỗi dòng 1 bài).<br/>
        2. Thứ tự các dòng từ trên xuống dưới tương ứng chính xác với <b>Tiết 1, Tiết 2, Tiết 3... Tiết 70</b> theo đúng Phân phối chương trình.<br/>
        3. Tên bài dạy gõ giữ nguyên bản gốc như SGK (Ví dụ: <i>Bài 1: Nhận biết một số dụng cụ hoá chất</i>).<br/>
        4. Sau khi nhập xong bài của môn mình, bạn lưu tệp này và lên Web bấm nút <b>"📁 NẠP FILE WORD (.DOCX) KẾ HOẠCH BÀI DẠY"</b> để tự động đồng bộ vào hệ thống!
      </div>

      <p><strong>Tên Môn & Khối lớp:</strong> [Điền tên môn của bạn, ví dụ: Hóa Học 9, Vật Lý 6, Ngữ Văn 6, Tiếng Anh 8...]</p>
      <p><strong>Số tiết / tuần:</strong> 2 tiết / tuần</p>

      <table>
        <thead>
          <tr>
            <th style="width:65px;text-align:center;">Tiết PPCT</th>
            <th>Tên Bài Dạy / Nội Dung Giảng Dạy Bản Gốc (Theo PPCT)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 1</td><td>Bài 1: Nhận biết một số dụng cụ, hoá chất. Thuyết minh quy tắc an toàn</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 2</td><td>Bài 2: Phản ứng hoá học và năng lượng trong các phản ứng hoá học</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 3</td><td>Bài 3: Định luật bảo toàn khối lượng. Phương trình hoá học</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 4</td><td>Bài 4: Tính theo phương trình hoá học</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 5</td><td>Bài 5: Tốc độ phản ứng và chất xúc tác</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 6</td><td>Bài 6: Nồng độ dung dịch và độ tan của một chất</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 7</td><td>Ôn tập giữa học kỳ 1</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 8</td><td>Kiểm tra đánh giá giữa học kỳ 1</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 9</td><td>Bài 7: Tính chất chung của Kim loại</td></tr>
          <tr><td style="text-align:center;font-weight:bold;">Tiết 10</td><td>Bài 8: Dãy hoạt động hoá học của kim loại</td></tr>
        </tbody>
      </table>
    </body>
    </html>`;

  const blob = new Blob(['\ufeff' + sampleDocHtml], { type: 'application/msword;charset=utf-8' });
  downloadBlob(blob, 'Mau_Ke_Hoach_Bai_Day_PPCT_Chuon_He_Thong.doc');
  showToast('⚡ Đã tải xuống Tệp Word Mẫu Kế hoạch bài dạy PPCT chuẩn!', 'success');
}

function downloadSampleTeachingPlanExcel() {
  const csvContent = "\ufeff" + 
    "Tiết PPCT,Tên Bài Dạy / Nội Dung Giảng Dạy Bản Gốc (Theo PPCT)\n" +
    "Tiết 1,Bài 1: Nhận biết một số dụng cụ hoá chất và quy tắc an toàn\n" +
    "Tiết 2,Bài 2: Phản ứng hoá học và năng lượng phản ứng\n" +
    "Tiết 3,Bài 3: Định luật bảo toàn khối lượng và phương trình hoá học\n" +
    "Tiết 4,Bài 4: Tính theo phương trình hoá học\n" +
    "Tiết 5,Bài 5: Tốc độ phản ứng và chất xúc tác\n" +
    "Tiết 6,Bài 6: Nồng độ dung dịch và độ tan\n" +
    "Tiết 7,Ôn tập giữa học kỳ 1\n" +
    "Tiết 8,Kiểm tra đánh giá giữa học kỳ 1\n" +
    "Tiết 9,Bài 7: Tính chất chung của Kim loại\n" +
    "Tiết 10,Bài 8: Dãy hoạt động hoá học của kim loại\n";

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, 'Mau_Ke_Hoach_Bai_Day_PPCT_Chuon_He_Thong.csv');
  showToast('⚡ Đã tải xuống Tệp Excel/CSV Mẫu Kế hoạch bài dạy PPCT chuẩn!', 'success');
}

/* --- TẢI FILE MẪU CHUẨN THỜI KHÓA BIỂU CÁ NHÂN (WORD & EXCEL) --- */

function downloadSamplePersonalTkbDoc() {
  const sampleDocHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>Mẫu Thời Khóa Biểu Cá Nhân Giảng Dạy Chuẩn Đồng Bộ</title>
      <style>
        body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.5; color: #000; padding: 20px; }
        h3 { text-align: center; color: #1e3a8a; font-size: 14pt; font-weight: bold; margin-bottom: 5px; }
        h4 { text-align: center; color: #d97706; font-size: 12pt; font-weight: bold; margin-top: 0; }
        .instruction-box { background-color: #f8fafc; border: 1px solid #cbd5e1; padding: 12px 15px; border-radius: 6px; margin-bottom: 15px; font-size: 11pt; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11pt; }
        th, td { border: 1px solid #000; padding: 7px 10px; text-align: center; }
        th { background-color: #f1f5f9; font-weight: bold; }
      </style>
    </head>
    <body>
      <h3>MẪU THỜI KHÓA BIỂU CÁ NHÂN GIẢNG DẠY (SÁNG & CHIỀU)</h3>
      <h4>TRƯỜNG THCS QUANG HƯNG — GIÁO VIÊN: HOÀNG VÂN</h4>

      <div class="instruction-box">
        <strong>📌 HƯỚNG DẪN DÀNH CHO GIÁO VIÊN:</strong><br/>
        1. Điền Lớp và Môn dạy cho từng tiết từ Thứ 2 đến Thứ 7 (cho cả Buổi Sáng và Buổi Chiều).<br/>
        2. Tệp này dùng để nạp vào hệ thống hoặc cấu hình Thời khóa biểu cá nhân theo giai đoạn (~8 tuần/lần).<br/>
        3. Web sẽ <b>tự động liên kết Thời khóa biểu cá nhân này với Sổ Đầu Bài</b>: Mỗi khi mở ngày & buổi dạy, hệ thống tự động điền Lớp 7A - Hóa Học, Lớp 7B - Hóa Học, Lớp 8A... và trích xuất đúng tên Bài dạy tương ứng!
      </div>

      <p style="font-weight:bold;color:#1e3a8a;margin-top:15px;">I. BẢNG THỜI KHÓA BIỂU BUỔI SÁNG (4 TIẾT)</p>
      <table>
        <thead>
          <tr>
            <th style="width:60px;">Tiết</th>
            <th>Thứ 2</th>
            <th>Thứ 3</th>
            <th>Thứ 4</th>
            <th>Thứ 5</th>
            <th>Thứ 6</th>
            <th>Thứ 7</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="font-weight:bold;">Tiết 1</td><td>7A (Hóa Học)</td><td>9A (Hóa Học)</td><td>6A (Vật Lý)</td><td>8A (Hóa Học)</td><td>9A (Hóa Học)</td><td>--</td></tr>
          <tr><td style="font-weight:bold;">Tiết 2</td><td>7B (Hóa Học)</td><td>9B (Hóa Học)</td><td>6B (Vật Lý)</td><td>8B (Hóa Học)</td><td>9B (Hóa Học)</td><td>--</td></tr>
          <tr><td style="font-weight:bold;">Tiết 3</td><td>8A (Hóa Học)</td><td>6A (Vật Lý)</td><td>7A (Hóa Học)</td><td>9A (Hóa Học)</td><td>6A (Vật Lý)</td><td>--</td></tr>
          <tr><td style="font-weight:bold;">Tiết 4</td><td>8B (Hóa Học)</td><td>6B (Vật Lý)</td><td>7B (Hóa Học)</td><td>9B (Hóa Học)</td><td>6B (Vật Lý)</td><td>--</td></tr>
        </tbody>
      </table>

      <p style="font-weight:bold;color:#6366f1;margin-top:20px;">II. BẢNG THỜI KHÓA BIỂU BUỔI CHIỀU (4 TIẾT)</p>
      <table>
        <thead>
          <tr>
            <th style="width:60px;">Tiết</th>
            <th>Thứ 2</th>
            <th>Thứ 3</th>
            <th>Thứ 4</th>
            <th>Thứ 5</th>
            <th>Thứ 6</th>
            <th>Thứ 7</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="font-weight:bold;">Tiết 1</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td></tr>
          <tr><td style="font-weight:bold;">Tiết 2</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td></tr>
          <tr><td style="font-weight:bold;">Tiết 3</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td></tr>
          <tr><td style="font-weight:bold;">Tiết 4</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td><td>--</td></tr>
        </tbody>
      </table>
    </body>
    </html>`;

  const blob = new Blob(['\ufeff' + sampleDocHtml], { type: 'application/msword;charset=utf-8' });
  downloadBlob(blob, 'Mau_Thoi_Khoa_Bieu_Ca_Nhan_Sang_Chieu.doc');
  showToast('⚡ Đã tải xuống Tệp Word Mẫu Thời khóa biểu cá nhân chuẩn!', 'success');
}

function downloadSamplePersonalTkbExcel() {
  const csvContent = "\ufeff" + 
    "Buổi,Tiết,Thứ 2,Thứ 3,Thứ 4,Thứ 5,Thứ 6,Thứ 7\n" +
    "SÁNG,Tiết 1,7A - Hóa Học,9A - Hóa Học,6A - Vật Lý,8A - Hóa Học,9A - Hóa Học,\n" +
    "SÁNG,Tiết 2,7B - Hóa Học,9B - Hóa Học,6B - Vật Lý,8B - Hóa Học,9B - Hóa Học,\n" +
    "SÁNG,Tiết 3,8A - Hóa Học,6A - Vật Lý,7A - Hóa Học,9A - Hóa Học,6A - Vật Lý,\n" +
    "SÁNG,Tiết 4,8B - Hóa Học,6B - Vật Lý,7B - Hóa Học,9B - Hóa Học,6B - Vật Lý,\n" +
    "CHIỀU,Tiết 1,,,,,,,\n" +
    "CHIỀU,Tiết 2,,,,,,,\n" +
    "CHIỀU,Tiết 3,,,,,,,\n" +
    "CHIỀU,Tiết 4,,,,,,,\n";

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, 'Mau_Thoi_Khoa_Bieu_Ca_Nhan_Sang_Chieu.csv');
  showToast('⚡ Đã tải xuống Tệp Excel/CSV Mẫu Thời khóa biểu cá nhân chuẩn!', 'success');
}
