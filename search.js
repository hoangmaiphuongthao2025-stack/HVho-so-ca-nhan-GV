/* =============================================
   search.js – Engine tìm kiếm toàn văn
   ============================================= */

'use strict';

let _fuseInstance = null;
let _allDocs = [];

// Xây dựng / cập nhật lại index Fuse
async function buildSearchIndex() {
  const docs = await DB.getAllDocuments();
  const notes = await DB.getAllNotes();
  _allDocs = [
    ...docs.map(d => ({
      ...d,
      _type: 'document',
      _searchText: [d.title, d.summary, (d.keywords || []).join(' '), d.chairperson, d.secretary, d.doc_number, d.dept_name].filter(Boolean).join(' '),
    })),
    ...notes.map(n => ({
      ...n,
      category: 'GHI_CHU',
      _type: 'note',
      _searchText: [n.title, n.content, n.group].filter(Boolean).join(' '),
    })),
  ];

  _fuseInstance = new Fuse(_allDocs, {
    keys: [
      { name: '_searchText', weight: 0.6 },
      { name: 'title', weight: 0.3 },
      { name: 'keywords', weight: 0.1 },
    ],
    threshold: 0.4,
    ignoreLocation: true,
    useExtendedSearch: false,
    minMatchCharLength: 2,
  });
  return _allDocs.length;
}

// Hàm tìm kiếm chính
function searchDocs(query, filters = {}) {
  let results = [..._allDocs];

  // Lọc theo category
  if (filters.category) {
    results = results.filter(d => d.category === filters.category);
  }
  // Lọc theo năm
  if (filters.year) {
    results = results.filter(d => d.year === Number(filters.year));
  }
  // Lọc theo tháng
  if (filters.month) {
    results = results.filter(d => d.month === Number(filters.month));
  }
  // Lọc theo tuần
  if (filters.week) {
    results = results.filter(d => d.week_number === Number(filters.week));
  }

  // Tìm theo keyword đặc biệt tiếng Việt
  const q = (query || '').toLowerCase().trim();
  if (q) {
    // Smart keyword: "tháng 8", "tuần 3", "năm 2026", ngày cụ thể
    const monthMatch = q.match(/^tháng\s+(\d{1,2})$/);
    const weekMatch  = q.match(/^tuần\s+(\d{1,2})$/);
    const yearMatch  = q.match(/^năm\s+(\d{4})$/);
    const dateMatch  = q.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);

    if (monthMatch) {
      const mo = parseInt(monthMatch[1]);
      results = results.filter(d => d.month === mo);
    } else if (weekMatch) {
      const wk = parseInt(weekMatch[1]);
      results = results.filter(d => d.week_number === wk);
    } else if (yearMatch) {
      const yr = parseInt(yearMatch[1]);
      results = results.filter(d => d.year === yr);
    } else if (dateMatch) {
      const target = `${dateMatch[3]}-${dateMatch[2].padStart(2,'0')}-${dateMatch[1].padStart(2,'0')}`;
      results = results.filter(d => d.meeting_date === target || (d.created_at || '').startsWith(target));
    } else {
      // Dùng Fuse trên tập kết quả sau filter
      if (_fuseInstance) {
        const fuseResults = _fuseInstance.search(q);
        const idSet = new Set(fuseResults.map(r => r.item.id));
        results = results.filter(d => idSet.has(d.id));
        // Sắp xếp theo relevance
        results.sort((a, b) => {
          const ai = fuseResults.findIndex(r => r.item.id === a.id);
          const bi = fuseResults.findIndex(r => r.item.id === b.id);
          return ai - bi;
        });
      } else {
        // Fallback: simple includes
        results = results.filter(d =>
          (d._searchText || '').includes(q) ||
          (d.title || '').toLowerCase().includes(q)
        );
      }
    }
  }

  return results;
}
