/**
 * 应用入口 - 初始化所有模块
 */
(function() {
  'use strict';

  // 初始化地图
  MapModule.init('map');

  // 绑定UI事件
  UI.bindEvents();

  // 监听数据变更
  DataManager.onChange((event, payload) => {
    switch (event) {
      case 'loaded':
      case 'added':
      case 'removed':
      case 'imported':
      case 'updated':
        // 更新统计
        const stats = DataManager.getStats();
        UI.updateStats(stats);
        // 更新列表和地图
        UI.applyFilterAndSearch();
        break;
    }
  });

  // 加载数据
  DataManager.load().then(() => {
    console.log('旅行足迹地图已就绪');
  }).catch(err => {
    console.error('初始化失败:', err);
    UI.showToast('数据加载失败，请检查 data/locations.json 文件', 'error');
  });

  // 窗口大小变化时更新地图
  window.addEventListener('resize', () => {
    MapModule.invalidateSize();
  });
})();
