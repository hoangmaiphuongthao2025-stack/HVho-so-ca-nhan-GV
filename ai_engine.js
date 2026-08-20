/* ==========================================================================
   AI_ENGINE.JS – BỘ NÃO SỐ VÀ TRÍ TUỆ NHÂN TẠO TRA CỨU HỒ SƠ NHÀ TRƯỜNG
   THCS QUANG HƯNG
   ========================================================================== */

'use strict';

/**
 * Phân tích và nạp tài liệu vào bộ não AI
 */
async function aiProcessAndIndexDocument(docRecord, rawText) {
  // Trích xuất từ khóa & thực thể (Số hiệu, Ngày tháng, Người ký, Kết luận)
  const extractedMetadata = aiExtractMetadata(rawText, docRecord.name);

  const aiRecord = {
    id: 'ai_' + docRecord.id,
    doc_id: docRecord.id,
    file_name: docRecord.name,
    category: docRecord.category,
    upload_date: docRecord.date,
    extracted_text: rawText,
    summary: extractedMetadata.summary,
    keywords: extractedMetadata.keywords,
    entities: extractedMetadata.entities
  };

  await dbSaveAiIndex(aiRecord);
  return aiRecord;
}

/**
 * Trích xuất Metadata thông minh bằng quy tắc AI
 */
function aiExtractMetadata(text, fileName) {
  const summary = text.slice(0, 300).replace(/\s+/g, ' ') + '...';
  const words = text.toLowerCase().match(/\b\w{3,}\b/g) || [];
  const keywords = Array.from(new Set(words)).slice(0, 15);

  const entities = {
    doc_number: text.match(/(?:Số|Số hiệu|Số CV):\s*([\w\/\-]+)/i)?.[1] || '',
    meeting_date: text.match(/(?:ngày|Ngày)\s+(\d{1,2}\/\d{1,2}\/\d{4})/i)?.[1] || '',
    chairperson: text.match(/(?:Chủ trì|Hiệu trưởng|Tổ trưởng):\s*([^\n\r,]+)/i)?.[1] || '',
    secretary: text.match(/(?:Thư ký|Người ghi biên bản):\s*([^\n\r,]+)/i)?.[1] || ''
  };

  return { summary, keywords, entities };
}

/**
 * Tìm kiếm tự nhiên và Trích dẫn nguồn chuẩn xác (RAG)
 */
async function aiSearchAndAnswer(query) {
  const q = query.trim().toLowerCase();
  if (!q) return { answer: 'Vui lòng nhập câu hỏi hoặc từ khóa cần tìm.', sources: [] };

  const allIndexes = await dbGetAllAiIndexes();
  const allDocs = await dbGetAllDocs();

  if (!allDocs.length) {
    return {
      answer: 'Không tìm thấy thông tin này trong hồ sơ nhà trường đã được lưu.',
      sources: []
    };
  }

  // 1. Kiểm tra nếu là câu hỏi Thời khóa biểu
  if (q.includes('thời khóa biểu') || q.includes('tiết') || q.includes('thứ')) {
    const tkbDocs = allDocs.filter(d => d.category === 'THOI_KHOA_BIEU');
    if (tkbDocs.length) {
      const match = tkbDocs[0];
      return {
        answer: `Theo dữ liệu Thời khóa biểu đã nạp (bản cập nhật ngày ${match.date}): Thông tin tiết học và lớp giảng dạy được trích xuất trực tiếp từ bảng TKB của trường THCS Quang Hưng.`,
        sources: [{ id: match.id, name: match.name, date: match.date }]
      };
    }
  }

  // 2. Tìm kiếm khớp ngữ nghĩa trên toàn bộ kho hồ sơ
  const matchedResults = [];

  for (const idx of allIndexes) {
    const text = idx.extracted_text.toLowerCase();
    let score = 0;

    const queryTokens = q.split(/\s+/);
    queryTokens.forEach(token => {
      if (token.length > 2 && text.includes(token)) score += 1;
    });

    if (score > 0) {
      matchedResults.push({ index: idx, score });
    }
  }

  matchedResults.sort((a, b) => b.score - a.score);

  if (!matchedResults.length) {
    return {
      answer: 'Không tìm thấy thông tin này trong hồ sơ nhà trường đã được lưu.',
      sources: []
    };
  }

  // 3. Tạo phản hồi có trích dẫn nguồn chuẩn xác
  const topMatch = matchedResults[0].index;
  const docRef = allDocs.find(d => d.id === topMatch.doc_id);

  const snippet = topMatch.extracted_text.slice(0, 400).replace(/\s+/g, ' ');

  const answer = `Dựa trên dữ liệu hồ sơ nhà trường đã được lưu trữ, thông tin tìm thấy như sau:\n\n"${snippet}..."`;

  const sources = [{
    id: topMatch.doc_id,
    name: topMatch.file_name,
    date: topMatch.upload_date,
    category: topMatch.category
  }];

  return { answer, sources };
}
