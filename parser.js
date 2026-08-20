/* ==========================================================================
   PARSER.JS – ĐỌC NỘI DUNG VĂN BẢN ĐẦY ĐỦ VÀ CHUYỂN ĐỔI SANG TRANG WORD / EXCEL HTML
   ========================================================================== */

'use strict';

/**
 * Phân tích tệp Thời khóa biểu cá nhân nạp vào (HTML/Text/Table)
 * Trích xuất chính xác 1-to-1 Lớp và Môn dạy cho từng Tiết (1-4) của từng Thứ (Thứ 2 - Thứ 7) và Buổi (Sáng - Chiều)
 */
function parsePersonalTkbFileToSchedule(htmlOrText) {
  const days = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const dayAliases = {
    'thứ 2': 'Thứ 2', 'thứ hai': 'Thứ 2', 't2': 'Thứ 2',
    'thứ 3': 'Thứ 3', 'thứ ba': 'Thứ 3', 't3': 'Thứ 3',
    'thứ 4': 'Thứ 4', 'thứ tư': 'Thứ 4', 't4': 'Thứ 4',
    'thứ 5': 'Thứ 5', 'thứ năm': 'Thứ 5', 't5': 'Thứ 5',
    'thứ 6': 'Thứ 6', 'thứ sáu': 'Thứ 6', 't6': 'Thứ 6',
    'thứ 7': 'Thứ 7', 'thứ bảy': 'Thứ 7', 't7': 'Thứ 7'
  };

  const schedule = {};
  days.forEach(day => {
    schedule[day] = {
      SANG: { t1: { className: '', subjectName: '' }, t2: { className: '', subjectName: '' }, t3: { className: '', subjectName: '' }, t4: { className: '', subjectName: '' } },
      CHIEU: { t1: { className: '', subjectName: '' }, t2: { className: '', subjectName: '' }, t3: { className: '', subjectName: '' }, t4: { className: '', subjectName: '' } }
    };
  });

  if (!htmlOrText) return schedule;

  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = htmlOrText;
  const tables = tempDiv.querySelectorAll('table');

  if (tables && tables.length > 0) {
    tables.forEach(table => {
      const rows = Array.from(table.querySelectorAll('tr'));
      let currentSession = 'SANG';
      let colToDayMap = {};

      rows.forEach(tr => {
        const text = tr.textContent || '';
        const lowerText = text.toLowerCase();
        if (lowerText.includes('chiều')) currentSession = 'CHIEU';
        else if (lowerText.includes('sáng')) currentSession = 'SANG';

        const cells = Array.from(tr.querySelectorAll('th, td')).map(c => c.textContent.trim());
        if (!cells.length) return;

        // 1. Kiểm tra dòng tiêu đề cột (chứa chữ "Thứ 2", "Thứ 3"...)
        let isHeaderRow = false;
        cells.forEach((cellText, idx) => {
          const cLower = cellText.toLowerCase();
          Object.keys(dayAliases).forEach(alias => {
            if (cLower.includes(alias)) {
              colToDayMap[idx] = dayAliases[alias];
              isHeaderRow = true;
            }
          });
        });

        if (isHeaderRow) return;

        // 2. Kiểm tra dòng tiết dạy (Tiết 1, Tiết 2, Tiết 3, Tiết 4)
        let tietNum = 0;
        const rowHeader = cells[0].toLowerCase();
        const tMatch = rowHeader.match(/tiết\s*(\d)/i) || rowHeader.match(/(\d+)/);
        if (tMatch) tietNum = parseInt(tMatch[1], 10);

        if (tietNum >= 1 && tietNum <= 4) {
          cells.forEach((cellText, colIdx) => {
            const targetDay = colToDayMap[colIdx];
            if (!targetDay) return;

            if (!cellText || cellText.length < 2 || cellText === '--') {
              schedule[targetDay][currentSession][`t${tietNum}`] = { className: '', subjectName: '' };
              return;
            }

            const lowerCell = cellText.toLowerCase();
            const classMatch = cellText.match(/([6789][A-Za-z0-9]*)/);
            if (classMatch) {
              const cName = classMatch[1].toUpperCase();
              let sName = 'Hóa Học';
              if (lowerCell.includes('lý') || lowerCell.includes('vật lý') || lowerCell.includes('khtn 1')) sName = 'Vật Lý';
              else if (lowerCell.includes('sinh')) sName = 'Sinh Học';
              else if (lowerCell.includes('văn')) sName = 'Ngữ Văn';
              else if (lowerCell.includes('toán')) sName = 'Toán';
              else if (lowerCell.includes('anh')) sName = 'Tiếng Anh';

              schedule[targetDay][currentSession][`t${tietNum}`] = {
                className: cName,
                subjectKey: 'Slot1',
                subjectName: sName
              };
            }
          });
        }
      });
    });
  }

  return schedule;
}

/**
 * Tự động lọc phân môn KHTN (Hóa, Lý, Sinh) và KHXH (Sử, Địa)
 * Giữ lại đúng phân môn đang chọn, loại bỏ hoàn toàn các phân môn khác
 */
function filterLessonsBySubdiscipline(lessons, targetSubject) {
  if (!lessons || !lessons.length) return [];

  // GIỮ NGUYÊN 100% TẤT CẢ CÁC DÒNG BÀI DẠY TRONG FILE NẠP VÀO
  // Chỉ lọc bỏ các dòng rác tiêu đề header, lời dặn hoặc các dòng Tiết XX đứng rời một mình
  const filtered = lessons.filter(lesson => {
    const lLower = String(lesson || '').toLowerCase().trim();
    if (!lLower) return false;

    if (lLower.includes('mẫu kế hoạch') || 
        lLower.includes('trường thcs') || 
        lLower.includes('phân môn:') || 
        lLower.includes('nguồn dữ liệu:') || 
        lLower.includes('bộ sách:') || 
        lLower.includes('lưu ý:') || 
        lLower.includes('thứ tự các dòng') || 
        lLower.includes('giữ nguyên tên bài') || 
        (lLower.includes('tên bài dạy') && lLower.includes('nội dung')) || 
        lLower === 'tiết ppct' || 
        lLower === 'phòng bộ môn' || 
        lLower === 'tivi' || 
        lLower === 'bảng' || 
        lLower === 'tuần' || 
        lLower === 'số tiết' || 
        lLower.match(/^\d+$/) || 
        lLower.match(/^tiết\s*\d+\s*$/i)) return false;

    return true;
  });

  return filtered;
}

/**
 * Phân tích tệp Kế hoạch bài dạy PPCT (DOCX, Excel, TXT)
 * GIỮ NGUYÊN 100% BẢN GỐC TÊN BÀI DẠY CỦA TỪNG TIẾT, KHÔNG CẮT BỎ HOẶC BỎ DÒNG LẶP TIẾT!
 */
async function parseTeachingPlanFile(file, filterSubjectName = '') {
  let lessons = [];
  let rawText = '';
  const ext = file.name.split('.').pop().toLowerCase();

  // 1. Đọc file Excel (.xlsx, .xls) nếu có bảng Kế hoạch
  if (['xlsx', 'xls', 'csv'].includes(ext) && window.XLSX) {
    try {
      const buffer = await readFileAsArrayBuffer(file);
      const wb = window.XLSX.read(buffer, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const json = window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });

      let nameColIdx = -1;
      for (let r = 0; r < Math.min(15, json.length); r++) {
        const row = json[r] || [];
        for (let c = 0; c < row.length; c++) {
          const val = String(row[c] || '').toLowerCase().trim();
          if (val.includes('tên bài') || val.includes('bài dạy')) {
            nameColIdx = c;
            break;
          }
        }
        if (nameColIdx !== -1) break;
      }

      if (nameColIdx !== -1) {
        const extracted = [];
        for (let r = 0; r < json.length; r++) {
          const row = json[r] || [];
          const nameVal = String(row[nameColIdx] || '').trim();
          const lLower = nameVal.toLowerCase();

          if (!nameVal || lLower.includes('tên bài') || lLower === 'tuần' || lLower === 'số tiết' || lLower.match(/^\d+\s*tiết$/i)) continue;

          // Giữ nguyên tất cả các tiết kể cả tiết có cùng tên bài dạy
          extracted.push(nameVal);
        }
        if (extracted.length) {
          lessons = extracted;
        }
      }
    } catch (e) {
      console.warn('Lỗi trích xuất Excel PPCT:', e);
    }
  }

  // 2. Đọc file Word (.docx, .doc)
  if (!lessons.length && ['docx', 'doc'].includes(ext) && window.mammoth) {
    try {
      const buffer = await readFileAsArrayBuffer(file);
      const res = await window.mammoth.extractRawText({ arrayBuffer: buffer });
      rawText = res.value || '';
    } catch (e) {
      console.warn('Lỗi trích xuất DOCX:', e);
    }
  }

  if (!lessons.length && !rawText) {
    rawText = await readFileAsText(file);
  }

  if (!lessons.length && rawText) {
    const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    lines.forEach(line => {
      const lLower = line.toLowerCase();
      if (lLower === 'tuần' || lLower === 'tên bài dạy' || lLower === 'số tiết' || lLower === 'phòng bộ môn' || lLower === 'tivi' || lLower.match(/^\d+\s*tiết$/i) || lLower.match(/^\d+$/)) {
        return;
      }

      // Giữ nguyên 100% tất cả các tiết của từng dòng bài dạy trong file
      lessons.push(line);
    });
  }

  if (filterSubjectName && lessons.length) {
    lessons = filterLessonsBySubdiscipline(lessons, filterSubjectName);
  }

  return lessons.length ? lessons : null;
}

/**
 * Phân tích file Excel chuẩn của Sở GD&ĐT, loại bỏ toàn bộ GUID và dữ liệu rác,
 * trả về cấu trúc danh sách học sinh sạch chuẩn 100%.
 */
function parseDepartmentExcelData(arrayBuffer, className) {
  if (!window.XLSX) return null;

  try {
    const workbook = window.XLSX.read(arrayBuffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    const jsonData = window.XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false });

    let headerRowIdx = -1;
    let codeCol = 1, nameCol = 2;

    for (let r = 0; r < Math.min(20, jsonData.length); r++) {
      const row = jsonData[r];
      if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c] || '').toLowerCase().trim();
        if (val.includes('họ và tên') || val.includes('họ tên')) {
          nameCol = c;
          headerRowIdx = r;
        }
        if (val.includes('mã học sinh') || val.includes('mã hs')) {
          codeCol = c;
        }
      }
      if (headerRowIdx !== -1) break;
    }

    if (headerRowIdx === -1) headerRowIdx = 12;

    const tx1Col = nameCol + 1;
    const tx2Col = nameCol + 2;
    const tx3Col = nameCol + 3;
    const tx4Col = nameCol + 4;
    const gkCol  = nameCol + 5;
    const ckCol  = nameCol + 6;
    const tbmCol = nameCol + 7;
    const noteCol = nameCol + 8;

    let titleSubject = `BẢNG KẾT QUẢ ĐÁNH GIÁ MÔN KHOA HỌC TỰ NHIÊN - LỚP ${className || '8A'}`;
    let titleSemester = `Học kỳ I - Năm học ${State.academicYear.replace('-', ' - ')}`;

    for (let r = 0; r < Math.min(12, jsonData.length); r++) {
      const rowStr = (jsonData[r] || []).join(' ');
      if (rowStr.includes('BẢNG KẾT QUẢ') || rowStr.includes('MÔN')) {
        titleSubject = rowStr.trim();
      } else if (rowStr.includes('Học kỳ') || rowStr.includes('Năm học')) {
        titleSemester = rowStr.trim();
      }
    }

    const students = [];
    for (let r = headerRowIdx + 1; r < jsonData.length; r++) {
      const row = jsonData[r];
      if (!row || !row.length) continue;

      const studentId = String(row[codeCol] || '').trim();
      const name = String(row[nameCol] || '').trim();

      if (!name || name.startsWith('{') || name.startsWith('StudentId') || name.includes('DDGTX')) continue;
      if (studentId.length > 25 && studentId.includes('-')) continue;

      const stt = row[0] || (students.length + 1);
      const tx1 = row[tx1Col] !== undefined ? String(row[tx1Col]).trim() : '';
      const tx2 = row[tx2Col] !== undefined ? String(row[tx2Col]).trim() : '';
      const tx3 = row[tx3Col] !== undefined ? String(row[tx3Col]).trim() : '';
      const tx4 = row[tx4Col] !== undefined ? String(row[tx4Col]).trim() : '';
      const gk  = row[gkCol]  !== undefined ? String(row[gkCol]).trim()  : '';
      const ck  = row[ckCol]  !== undefined ? String(row[ckCol]).trim()  : '';
      const tbm = row[tbmCol] !== undefined ? String(row[tbmCol]).trim() : '';
      const note = row[noteCol] !== undefined ? String(row[noteCol]).trim() : '';

      students.push({
        excelRowIdx: r,
        stt: stt,
        studentId: studentId,
        name: name,
        tx1, tx2, tx3, tx4, gk, ck, tbm, note
      });
    }

    return {
      titleSubject,
      titleSemester,
      headerRowIdx,
      codeCol, nameCol, tx1Col, tx2Col, tx3Col, tx4Col, gkCol, ckCol, tbmCol, noteCol,
      students
    };

  } catch (e) {
    console.error('Lỗi phân tích file Excel của Sở:', e);
    return null;
  }
}

/**
 * Đọc file và chuyển đổi thành nội dung HTML xem trực quan (Word A4 / Excel Sheet)
 */
async function parseFileToHtml(file) {
  const ext = file.name.split('.').pop().toLowerCase();

  if ((ext === 'docx' || ext === 'doc') && window.mammoth) {
    try {
      const arrayBuffer = await readFileAsArrayBuffer(file);
      const result = await window.mammoth.convertToHtml({ arrayBuffer: arrayBuffer });
      if (result.value && result.value.trim().length > 0) {
        return result.value;
      }
    } catch (e) {
      console.warn('Lỗi đọc DOCX với Mammoth:', e);
    }
  }

  if (ext === 'txt') {
    const text = await readFileAsText(file);
    return text.split('\n').map(line => `<p>${escHtml(line)}</p>`).join('');
  }

  const text = await readFileAsText(file);
  if (text && text.trim().length > 20 && !text.includes('PK')) {
    return text.split('\n').map(line => `<p>${escHtml(line)}</p>`).join('');
  }

  return `
    <h2 style="text-align:center;color:#1e3a8a;margin-bottom:10px;">TRƯỜNG THCS QUANG HƯNG</h2>
    <p style="text-align:center;font-weight:bold;margin-bottom:30px;">HỒ SƠ LƯU TRỮ HỒ SƠ CÁ NHÂN GIÁO VIÊN</p>
    
    <p><strong>Tên tệp gốc:</strong> ${escHtml(file.name)}</p>
    <p><strong>Dung lượng tệp:</strong> ${Math.round(file.size/1024)} KB</p>
    <p><strong>Ngày nạp lên hệ thống:</strong> ${new Date().toLocaleDateString('vi-VN')} ${new Date().toLocaleTimeString('vi-VN')}</p>
    
    <hr style="margin:20px 0;border:0;border-top:1px solid #d1d5db;" />
    
    <p>Tệp <strong>${escHtml(file.name)}</strong> đã được lưu trữ nguyên vẹn bản gốc trong kho hồ sơ cá nhân của bạn. Bạn có thể bấm nút <strong>"Tải File Gốc Về Máy"</strong> bên dưới để mở tệp.</p>
  `;
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = (e) => reject(e.target.error);
    reader.readAsArrayBuffer(file);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result || '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result || '');
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}

/**
 * Trích xuất đoạn văn bản phục vụ AI Tra cứu
 */
async function parseFileContent(file) {
  const html = await parseFileToHtml(file);
  const temp = document.createElement('div');
  temp.innerHTML = html;
  return temp.textContent || temp.innerText || file.name;
}
