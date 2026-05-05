/**
 * UI 模块 - 侧边栏、弹窗、表单、列表渲染
 */
const UI = (() => {
  let currentFilter = 'all';
  let currentDetailId = null;
  let pendingDeleteId = null;
  let pickedLatLng = null; // 地图上选取的精确坐标
  const geocodeCache = {};  // 城市名 → 坐标缓存

  // --- Toast ---
  function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 2500);
  }

  // --- Modal ---
  function openModal(id) {
    document.getElementById(id).classList.add('active');
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove('active');
    if (id === 'modal-add') {
      MapModule.disablePickMode();
    }
    if (id === 'modal-detail') {
      currentDetailId = null;
    }
  }

  // --- Statistics ---
  function updateStats(stats) {
    document.getElementById('stat-together').textContent = stats.together;
    document.getElementById('stat-me').textContent = stats.me;
    document.getElementById('stat-xiaozhu').textContent = stats.xiaozhu;
    document.getElementById('stat-separate').textContent = stats.separate;
    document.getElementById('stat-cities').textContent = stats.cities;
  }

  // --- Location List ---
  function renderList(locations) {
    const container = document.getElementById('location-list');

    if (locations.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
            <circle cx="12" cy="10" r="3"/>
          </svg>
          <p>${currentFilter === 'all' ? '还没有记录，开始添加吧' : '该分类下暂无地点'}</p>
        </div>
      `;
      return;
    }

    // 按日期倒序排列
    const sorted = [...locations].sort((a, b) => {
      if (!a.date) return 1;
      if (!b.date) return -1;
      return b.date.localeCompare(a.date);
    });

    const typeIcons = { together: '💑', me: '🧑', xiaozhu: '👧', separate: '🤝' };
    const typeLabels = { together: '共同去过', me: '我去过', xiaozhu: '小朱去过', separate: '分别去过' };

    container.innerHTML = sorted.map(loc => `
      <div class="location-item" data-id="${loc.id}" onclick="UI.showDetail('${loc.id}')">
        <div class="loc-icon ${loc.type}">${typeIcons[loc.type]}</div>
        <div class="loc-info">
          <div class="loc-name">${escapeHtml(loc.name)}</div>
          <div class="loc-meta">📍 ${escapeHtml(loc.city)} · ${typeLabels[loc.type]}${loc.date ? ' · ' + loc.date : ''}</div>
        </div>
        <div class="loc-arrow">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="m9 18 6-6-6-6"/>
          </svg>
        </div>
      </div>
    `).join('');
  }

  // --- Detail Modal ---
  function showDetail(id) {
    const loc = DataManager.getById(id);
    if (!loc) return;

    currentDetailId = id;

    const typeLabels = { together: '💑 共同去过', me: '🧑 我去过', xiaozhu: '👧 小朱去过', separate: '🤝 分别去过' };

    document.getElementById('detail-name').textContent = loc.name;

    const typeEl = document.getElementById('detail-type');
    typeEl.textContent = typeLabels[loc.type] || '';
    typeEl.className = `detail-type ${loc.type}`;

    document.getElementById('detail-date').textContent = loc.date ? `📅 ${loc.date}` : '';
    document.getElementById('detail-city').textContent = loc.city ? `📍 ${loc.city}` : '';

    // Photos
    const photosContainer = document.getElementById('detail-photos');
    if (loc.photos && loc.photos.length > 0) {
      photosContainer.innerHTML = loc.photos.map(url => `
        <img src="${escapeHtml(url)}" alt="照片" loading="lazy"
             onerror="this.style.display='none'"
             onclick="window.open('${escapeHtml(url)}', '_blank')" />
      `).join('');
      photosContainer.style.display = 'grid';
    } else {
      photosContainer.innerHTML = '';
      photosContainer.style.display = 'none';
    }

    document.getElementById('detail-notes').textContent = loc.notes || '';

    openModal('modal-detail');
    MapModule.flyTo(loc.lat, loc.lng);
  }

  // --- Add Form ---
  function resetAddForm() {
    document.getElementById('add-name').value = '';
    document.getElementById('add-city').value = '';
    document.getElementById('add-date').value = '';
    document.getElementById('add-notes').value = '';
    document.querySelector('input[name="visit-type"][value="together"]').checked = true;
    pickedLatLng = null;

    // 重置照片输入
    const photoContainer = document.getElementById('photo-inputs');
    photoContainer.innerHTML = `
      <div class="photo-input-row">
        <input type="url" class="photo-url" placeholder="https://example.com/photo.jpg" />
        <button type="button" class="btn-remove-photo" style="display:none">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>
    `;
  }

  async function collectFormData() {
    let name = document.getElementById('add-name').value.trim();
    const city = document.getElementById('add-city').value.trim();
    const date = document.getElementById('add-date').value;
    const notes = document.getElementById('add-notes').value.trim();
    const type = document.querySelector('input[name="visit-type"]:checked')?.value || 'together';

    // 收集照片URL
    const photoInputs = document.querySelectorAll('.photo-url');
    const photos = [];
    photoInputs.forEach(input => {
      const url = input.value.trim();
      if (url) photos.push(url);
    });

    if (!city) { showToast('请输入城市', 'error'); return null; }
    if (!name) name = city;

    // 获取坐标：优先用地图选点，否则自动地理编码
    let lat, lng;
    if (pickedLatLng) {
      lat = pickedLatLng.lat;
      lng = pickedLatLng.lng;
    } else {
      const coords = await geocodeCityName(city);
      if (!coords) return null; // geocode 失败已弹 toast
      lat = coords.lat;
      lng = coords.lng;
    }

    return { name, city, lat, lng, date, notes, type, photos };
  }

  // 地理编码：城市名 → 坐标（在线API + 缓存）
  async function geocodeCityName(city) {
    if (geocodeCache[city]) {
      const c = geocodeCache[city];
      MapModule.getMap().flyTo([c.lat, c.lng], 10);
      return c;
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'TripRecordApp/1.0' }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const results = await resp.json();

      if (results.length === 0) {
        showToast(`未找到城市"${city}"，请换个名称试试，或点击地图手动定位`, 'error');
        return null;
      }

      const coords = {
        lat: parseFloat(results[0].lat),
        lng: parseFloat(results[0].lon)
      };
      geocodeCache[city] = coords;
      MapModule.getMap().flyTo([coords.lat, coords.lng], 10);
      return coords;
    } catch (err) {
      console.warn('地理编码失败:', err);
      showToast('地理编码请求失败，请检查网络后重试，或点击地图手动定位', 'error');
      return null;
    }
  }

  async function handleSubmit() {
    const btn = document.getElementById('btn-submit');
    btn.disabled = true;
    btn.textContent = '添加中...';

    try {
      const data = await collectFormData();
      if (!data) {
        btn.disabled = false;
        btn.textContent = '确认添加';
        return;
      }

      await DataManager.add(data);
      closeModal('modal-add');
      showToast('地点添加成功！');
    } catch (err) {
      console.error('添加地点失败:', err);
      showToast('添加失败：' + (err.message || err), 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '确认添加';
    }
  }

  // --- Delete ---
  function confirmDelete() {
    if (!currentDetailId) return;
    pendingDeleteId = currentDetailId;
    openModal('modal-confirm');
  }

  async function handleDelete() {
    if (!pendingDeleteId) return;
    await DataManager.remove(pendingDeleteId);
    closeModal('modal-confirm');
    closeModal('modal-detail');
    pendingDeleteId = null;
    showToast('地点已删除');
  }

  // --- Export / Import ---
  function handleExport() {
    const json = DataManager.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travel-locations-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('数据已导出！');
  }

  function handleImport(file) {
    const reader = new FileReader();
    reader.onload = async function(e) {
      try {
        const count = await DataManager.importJSON(e.target.result);
        showToast(`成功导入 ${count} 个地点！`);
      } catch (err) {
        showToast('导入失败：数据格式不正确', 'error');
      }
    };
    reader.readAsText(file);
  }

  // --- Filter ---
  function setFilter(filter) {
    currentFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });
    applyFilterAndSearch();
  }

  function applyFilterAndSearch() {
    const keyword = document.getElementById('search-input').value;
    let filtered = DataManager.filterByType(currentFilter);
    if (keyword.trim()) {
      const kw = keyword.trim().toLowerCase();
      filtered = filtered.filter(loc =>
        loc.name.toLowerCase().includes(kw) ||
        loc.city.toLowerCase().includes(kw) ||
        (loc.notes && loc.notes.toLowerCase().includes(kw))
      );
    }
    renderList(filtered);
    MapModule.renderLocations(filtered);
  }

  // --- Pick Mode Feedback ---
  function onMapPick(latlng) {
    pickedLatLng = { lat: latlng.lat, lng: latlng.lng };
    showToast(`已选取精确位置 (${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)})`);
  }

  // --- Bind Events ---
  function bindEvents() {
    // 添加地点按钮
    document.getElementById('btn-add-location').addEventListener('click', () => {
      resetAddForm();
      openModal('modal-add');
      MapModule.enablePickMode(onMapPick);
    });

    // 关闭弹窗
    document.querySelectorAll('.modal-close, .btn-cancel').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.close;
        if (modalId) closeModal(modalId);
        MapModule.disablePickMode();
      });
    });

    // 点击遮罩关闭
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          closeModal(overlay.id);
        }
      });
    });

    // 提交表单
    document.getElementById('btn-submit').addEventListener('click', handleSubmit);

    // 删除地点
    document.getElementById('btn-delete').addEventListener('click', confirmDelete);
    document.getElementById('btn-confirm-delete').addEventListener('click', handleDelete);

    // 导出/导入
    document.getElementById('btn-export').addEventListener('click', handleExport);
    document.getElementById('btn-import').addEventListener('click', () => {
      document.getElementById('file-import').click();
    });
    document.getElementById('file-import').addEventListener('change', (e) => {
      if (e.target.files[0]) {
        handleImport(e.target.files[0]);
        e.target.value = '';
      }
    });

    // 过滤按钮
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => setFilter(btn.dataset.filter));
    });

    // 搜索
    let searchTimer;
    document.getElementById('search-input').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(applyFilterAndSearch, 200);
    });

    // 添加照片行
    document.getElementById('btn-add-photo').addEventListener('click', () => {
      const container = document.getElementById('photo-inputs');
      const row = document.createElement('div');
      row.className = 'photo-input-row';
      row.innerHTML = `
        <input type="url" class="photo-url" placeholder="https://example.com/photo.jpg" />
        <button type="button" class="btn-remove-photo">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12"/>
          </svg>
        </button>
      `;
      row.querySelector('.btn-remove-photo').addEventListener('click', () => {
        row.remove();
      });
      container.appendChild(row);
      row.querySelector('input').focus();
    });

    // 键盘关闭弹窗
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay.active').forEach(ov => {
          closeModal(ov.id);
        });
      }
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  return {
    updateStats,
    renderList,
    showDetail,
    showToast,
    applyFilterAndSearch,
    openModal,
    closeModal,
    bindEvents
  };
})();
