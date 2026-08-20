/* ==========================================================================
   DB.JS – LƯU TRỮ LOCALSTORAGE DỮ LIỆU THCS QUANG HƯNG
   ========================================================================== */

'use strict';

const STORAGE_KEYS = {
  DOCUMENTS:     'HOSO_CANHAN_QUANGHUNG_DATA_V1',
  SDB:           'SDB_CANHAN_QUANGHUNG_DATA_V1',
  SCHOOL_TKB:    'SCHOOL_TKB_QUANGHUNG_DATA_V1',
  GRADEBOOK:     'SO_DIEM_QUANGHUNG_DATA_V1',
  TEACHING_PLAN: 'TEACHING_PLAN_QUANGHUNG_DATA_V1',
  TKB_PHASES:    'TKB_PHASES_QUANGHUNG_DATA_V1'
};

/* --- TÀI LIỆU CÁ NHÂN --- */
async function dbGetAllDocs() {
  const json = localStorage.getItem(STORAGE_KEYS.DOCUMENTS);
  return json ? JSON.parse(json) : [];
}

async function dbSaveDoc(doc) {
  const docs = await dbGetAllDocs();
  const existingIdx = docs.findIndex(d => d.id === doc.id);
  if (existingIdx >= 0) {
    docs[existingIdx] = doc;
  } else {
    docs.unshift(doc);
  }
  localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(docs));
}

async function dbGetDocById(id) {
  const docs = await dbGetAllDocs();
  return docs.find(d => d.id === id);
}

async function dbDeleteDoc(id) {
  let docs = await dbGetAllDocs();
  docs = docs.filter(d => d.id !== id);
  localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(docs));
}

/* --- SỔ ĐẦU BÀI (MỤC 9) --- */
async function dbGetSdbRecords() {
  const json = localStorage.getItem(STORAGE_KEYS.SDB);
  return json ? JSON.parse(json) : [];
}

async function dbSaveSdbRecord(rec) {
  const records = await dbGetSdbRecords();
  const idx = records.findIndex(r => r.id === rec.id);
  if (idx >= 0) {
    records[idx] = rec;
  } else {
    records.unshift(rec);
  }
  localStorage.setItem(STORAGE_KEYS.SDB, JSON.stringify(records));
}

async function dbDeleteSdbRecord(id) {
  let records = await dbGetSdbRecords();
  records = records.filter(r => r.id !== id);
  localStorage.setItem(STORAGE_KEYS.SDB, JSON.stringify(records));
}

/* --- KẾ HOẠCH BÀI DẠY & PHÂN PHỐI CHƯƠNG TRÌNH (PPCT) --- */
async function dbGetTeachingPlans() {
  const json = localStorage.getItem(STORAGE_KEYS.TEACHING_PLAN);
  return json ? JSON.parse(json) : [];
}

async function dbSaveTeachingPlan(plan) {
  const plans = await dbGetTeachingPlans();
  const idx = plans.findIndex(p => p.id === plan.id);
  if (idx >= 0) {
    plans[idx] = plan;
  } else {
    plans.push(plan);
  }
  localStorage.setItem(STORAGE_KEYS.TEACHING_PLAN, JSON.stringify(plans));
}

/* --- THỜI KHÓA BIỂU CÁ NHÂN THEO CÁC GIAI ĐOẠN TUẦN --- */
async function dbGetTkbPhases() {
  const json = localStorage.getItem(STORAGE_KEYS.TKB_PHASES);
  return json ? JSON.parse(json) : [];
}

async function dbSaveTkbPhase(phase) {
  const phases = await dbGetTkbPhases();
  const idx = phases.findIndex(p => p.id === phase.id);
  if (idx >= 0) {
    phases[idx] = phase;
  } else {
    phases.push(phase);
  }
  localStorage.setItem(STORAGE_KEYS.TKB_PHASES, JSON.stringify(phases));
}

/* --- TKB TOÀN TRƯỜNG --- */
async function dbGetSchoolTkb() {
  const json = localStorage.getItem(STORAGE_KEYS.SCHOOL_TKB);
  return json ? JSON.parse(json) : [];
}

async function dbSaveSchoolTkb(rec) {
  const records = await dbGetSchoolTkb();
  const idx = records.findIndex(r => r.id === rec.id);
  if (idx >= 0) {
    records[idx] = rec;
  } else {
    records.unshift(rec);
  }
  localStorage.setItem(STORAGE_KEYS.SCHOOL_TKB, JSON.stringify(records));
}

async function dbDeleteSchoolTkb(recId) {
  let records = await dbGetSchoolTkb();
  records = records.filter(r => r.id !== recId);
  localStorage.setItem(STORAGE_KEYS.SCHOOL_TKB, JSON.stringify(records));
}

/* --- SỔ ĐIỂM HỌC SINH (MỤC 8 - 9 LỚP) --- */
async function dbGetGradebookRecords() {
  const json = localStorage.getItem(STORAGE_KEYS.GRADEBOOK);
  return json ? JSON.parse(json) : [];
}

async function dbSaveGradebookRecord(rec) {
  const records = await dbGetGradebookRecords();
  const idx = records.findIndex(r => r.id === rec.id);
  if (idx >= 0) {
    records[idx] = rec;
  } else {
    records.unshift(rec);
  }
  localStorage.setItem(STORAGE_KEYS.GRADEBOOK, JSON.stringify(records));
}

async function dbDeleteGradebookRecord(id) {
  let records = await dbGetGradebookRecords();
  records = records.filter(r => r.id !== id);
  localStorage.setItem(STORAGE_KEYS.GRADEBOOK, JSON.stringify(records));
}

/* --- RESET & BACKUP --- */
async function dbClearAll() {
  localStorage.removeItem(STORAGE_KEYS.DOCUMENTS);
  localStorage.removeItem(STORAGE_KEYS.SDB);
  localStorage.removeItem(STORAGE_KEYS.SCHOOL_TKB);
  localStorage.removeItem(STORAGE_KEYS.GRADEBOOK);
  localStorage.removeItem(STORAGE_KEYS.TEACHING_PLAN);
  localStorage.removeItem(STORAGE_KEYS.TKB_PHASES);
}
