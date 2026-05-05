/**
 * 数据管理模块 - 地点数据的加载、添加、过滤、统计、导入导出
 */
const DataManager = (() => {
  let locations = [];
  let listeners = [];
  let apiAvailable = false;

  async function _syncToApi(method, path, body) {
    try {
      const opts = {
        method,
        headers: { 'Content-Type': 'application/json' }
      };
      if (body) opts.body = JSON.stringify(body);
      const resp = await fetch(path, opts);
      return resp.ok;
    } catch (err) {
      console.warn(`API ${method} ${path} 失败:`, err);
      return false;
    }
  }

  // 生成简短唯一ID
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // 通知所有监听者数据已变更
  function notify(event, payload) {
    listeners.forEach(fn => fn(event, payload));
  }

  // 从JSON文件加载数据（优先通过API，回退到静态文件）
  async function load() {
    try {
      const resp = await fetch('/api/locations');
      if (resp.ok) {
        apiAvailable = true;
        const data = await resp.json();
        locations = data.locations || [];
        notify('loaded', locations);
        return locations;
      }
    } catch (_) { /* API 不可用，回退到静态文件 */ }

    try {
      const resp = await fetch('data/locations.json');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      locations = data.locations || [];
      notify('loaded', locations);
      return locations;
    } catch (err) {
      console.error('加载数据失败:', err);
      locations = [];
      notify('error', err);
      return [];
    }
  }

  // 获取所有地点
  function getAll() {
    return [...locations];
  }

  // 按类型过滤
  function filterByType(type) {
    if (!type || type === 'all') return [...locations];
    return locations.filter(loc => loc.type === type);
  }

  // 按关键词搜索（名称或城市）
  function search(keyword) {
    if (!keyword || !keyword.trim()) return [...locations];
    const kw = keyword.trim().toLowerCase();
    return locations.filter(loc =>
      loc.name.toLowerCase().includes(kw) ||
      loc.city.toLowerCase().includes(kw) ||
      (loc.notes && loc.notes.toLowerCase().includes(kw))
    );
  }

  // 根据ID获取单个地点
  function getById(id) {
    return locations.find(loc => loc.id === id) || null;
  }

  // 添加新地点
  async function add(locationData) {
    const lat = parseFloat(locationData.lat);
    const lng = parseFloat(locationData.lng);

    if (isNaN(lat) || isNaN(lng)) {
      throw new Error('坐标无效，请检查城市名称是否正确或尝试点击地图手动定位');
    }

    const name = (locationData.name || '').trim();
    const city = (locationData.city || '').trim();

    // 检查重复
    const duplicate = locations.find(loc =>
      loc.name === name && loc.city === city
    );
    if (duplicate) {
      throw new Error(`地点"${name}"（${city}）已存在，请勿重复添加`);
    }

    const newLoc = {
      id: generateId(),
      name,
      city,
      lat,
      lng,
      type: locationData.type || 'together',
      date: locationData.date || '',
      notes: locationData.notes || '',
      photos: locationData.photos || []
    };
    if (apiAvailable) await _syncToApi('POST', '/api/locations', newLoc);
    locations.push(newLoc);
    notify('added', newLoc);
    return newLoc;
  }

  // 删除地点
  async function remove(id) {
    const idx = locations.findIndex(loc => loc.id === id);
    if (idx === -1) return null;
    if (apiAvailable) await _syncToApi('DELETE', `/api/locations/${id}`);
    const removed = locations.splice(idx, 1)[0];
    notify('removed', removed);
    return removed;
  }

  // 获取统计数据
  function getStats() {
    const together = locations.filter(l => l.type === 'together').length;
    const me = locations.filter(l => l.type === 'me').length;
    const xiaozhu = locations.filter(l => l.type === 'xiaozhu').length;
    const separate = locations.filter(l => l.type === 'separate').length;
    const cities = new Set(locations.map(l => l.city)).size;
    return { together, me, xiaozhu, separate, total: locations.length, cities };
  }

  // 导出为JSON字符串
  function exportJSON() {
    return JSON.stringify({ locations }, null, 2);
  }

  // 从JSON字符串导入（合并模式）
  async function importJSON(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (!data.locations || !Array.isArray(data.locations)) {
        throw new Error('数据格式不正确');
      }
      let addedCount = 0;
      data.locations.forEach(loc => {
        loc.id = generateId();
        locations.push(loc);
        addedCount++;
      });
      if (apiAvailable) await _syncToApi('POST', '/api/locations/save', { locations });
      notify('imported', { count: addedCount });
      return addedCount;
    } catch (err) {
      console.error('导入失败:', err);
      throw err;
    }
  }

  // 更新地点
  async function update(id, updates) {
    const loc = locations.find(l => l.id === id);
    if (!loc) return null;
    if (apiAvailable) await _syncToApi('PUT', `/api/locations/${id}`, updates);
    Object.assign(loc, updates);
    notify('updated', loc);
    return loc;
  }

  // 注册数据变更监听
  function onChange(fn) {
    listeners.push(fn);
  }

  return {
    load,
    getAll,
    filterByType,
    search,
    getById,
    add,
    remove,
    update,
    getStats,
    exportJSON,
    importJSON,
    onChange
  };
})();
