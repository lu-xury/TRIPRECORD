/**
 * 地图模块 - Leaflet 地图初始化、标记管理
 */
const MapModule = (() => {
  let map;
  let markerCluster;
  let markers = {};
  let cityHighlights = [];
  let pickMode = false;
  let pickCallback = null;
  let pickMarker = null;

  // 四种类型的标记图标配置
  const ICON_CONFIG = {
    together:  { iconUrl: 'assets/marker-together.svg',  iconSize: [36, 44], iconAnchor: [18, 44], popupAnchor: [0, -44] },
    me:        { iconUrl: 'assets/marker-me.svg',         iconSize: [36, 44], iconAnchor: [18, 44], popupAnchor: [0, -44] },
    xiaozhu:   { iconUrl: 'assets/marker-xiaozhu.svg',    iconSize: [36, 44], iconAnchor: [18, 44], popupAnchor: [0, -44] },
    separate:  { iconUrl: 'assets/marker-separate.svg',   iconSize: [36, 44], iconAnchor: [18, 44], popupAnchor: [0, -44] }
  };

  // 城市名称 → 行政区划代码（GB/T 2260 前6位）
  const CITY_CODES = {
    '北京': '110000', '北京市': '110000',
    '上海': '310000', '上海市': '310000',
    '天津': '120000', '天津市': '120000',
    '重庆': '500000', '重庆市': '500000',
    '南京': '320100', '南京市': '320100',
    '苏州': '320500', '苏州市': '320500',
    '无锡': '320200', '无锡市': '320200',
    '常州': '320400', '常州市': '320400',
    '杭州': '330100', '杭州市': '330100',
    '宁波': '330200', '宁波市': '330200',
    '温州': '330300', '温州市': '330300',
    '广州': '440100', '广州市': '440100',
    '深圳': '440300', '深圳市': '440300',
    '珠海': '440400', '珠海市': '440400',
    '成都': '510100', '成都市': '510100',
    '武汉': '420100', '武汉市': '420100',
    '长沙': '430100', '长沙市': '430100',
    '西安': '610100', '西安市': '610100',
    '郑州': '410100', '郑州市': '410100',
    '济南': '370100', '济南市': '370100',
    '青岛': '370200', '青岛市': '370200',
    '厦门': '350200', '厦门市': '350200',
    '福州': '350100', '福州市': '350100',
    '合肥': '340100', '合肥市': '340100',
    '昆明': '530100', '昆明市': '530100',
    '大理': '532900', '大理州': '532900',
    '丽江': '530700', '丽江市': '530700',
    '贵阳': '520100', '贵阳市': '520100',
    '南宁': '450100', '南宁市': '450100',
    '桂林': '450300', '桂林市': '450300',
    '三亚': '460200', '三亚市': '460200',
    '海口': '460100', '海口市': '460100',
    '哈尔滨': '230100', '哈尔滨市': '230100',
    '长春': '220100', '长春市': '220100',
    '沈阳': '210100', '沈阳市': '210100',
    '大连': '210200', '大连市': '210200',
    '拉萨': '540100', '拉萨市': '540100',
    '乌鲁木齐': '650100', '乌鲁木齐市': '650100',
    '呼和浩特': '150100', '呼和浩特市': '150100',
    '兰州': '620100', '兰州市': '620100',
    '西宁': '630100', '西宁市': '630100',
    '银川': '640100', '银川市': '640100',
    '太原': '140100', '太原市': '140100',
    '南昌': '360100', '南昌市': '360100',
    '石家庄': '130100', '石家庄市': '130100',
    '保定': '130600', '保定市': '130600',
    '洛阳': '410300', '洛阳市': '410300',
    '开封': '410200', '开封市': '410200',
    '扬州': '321000', '扬州市': '321000',
    '徐州': '320300', '徐州市': '320300',
    '绍兴': '330600', '绍兴市': '330600',
    '嘉兴': '330400', '嘉兴市': '330400',
    '黄山': '341000', '黄山市': '341000',
    '敦煌': '620900', '酒泉市': '620900',
    '张家界': '430800', '张家界市': '430800',
    '宜昌': '420500', '宜昌市': '420500',
    '九江': '360400', '九江市': '360400',
    '北海': '450500', '北海市': '450500',
    '烟台': '370600', '烟台市': '370600',
    '威海': '371000', '威海市': '371000',
    '秦皇岛': '130300', '秦皇岛市': '130300',
    '延边': '222400', '延边州': '222400',
    '阿坝': '513200', '阿坝州': '513200',
    '甘孜': '513300', '甘孜州': '513300',
  };

  // GeoJSON 缓存
  const geoJsonCache = {};

  // 城市涂色优先级（数字越小优先级越高）
  const TYPE_PRIORITY = { together: 0, separate: 1, me: 2, xiaozhu: 2 };

  const HIGHLIGHT_COLORS = {
    together: '#f472b6',
    me: '#60a5fa',
    xiaozhu: '#fb923c',
    separate: '#22c55e'
  };

  const icons = {};

  function initIcons() {
    for (const [type, cfg] of Object.entries(ICON_CONFIG)) {
      icons[type] = L.icon(cfg);
    }
  }

  // 初始化地图
  function init(containerId = 'map') {
    initIcons();

    map = L.map(containerId, {
      center: [32.5, 108],
      zoom: 5,
      zoomControl: true,
      fadeAnimation: true,
      attributionControl: true
    });

    // 使用高德地图瓦片（国内访问快）
    L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
      attribution: '&copy; 高德地图',
      subdomains: '1234',
      maxZoom: 18
    }).addTo(map);

    // 设置中文语言
    map.zoomControl.setPosition('bottomright');

    // MarkerCluster 聚合
    markerCluster = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      iconCreateFunction: function(cluster) {
        const count = cluster.getChildCount();
        let size = 'small';
        if (count >= 10) size = 'large';
        else if (count >= 5) size = 'medium';

        return L.divIcon({
          html: `<div class="cluster-icon cluster-${size}"><span>${count}</span></div>`,
          className: 'custom-cluster',
          iconSize: L.point(40, 40)
        });
      }
    });

    map.addLayer(markerCluster);

    // 地图点击 - 选坐标模式
    map.on('click', function(e) {
      if (pickMode) {
        setPickMarker(e.latlng);
        if (pickCallback) pickCallback(e.latlng);
      }
    });

    return map;
  }

  // 开启/关闭选坐标模式
  function enablePickMode(callback) {
    pickMode = true;
    pickCallback = callback;
    map.getContainer().style.cursor = 'crosshair';
  }

  function disablePickMode() {
    pickMode = false;
    pickCallback = null;
    map.getContainer().style.cursor = '';
    if (pickMarker) {
      map.removeLayer(pickMarker);
      pickMarker = null;
    }
  }

  function setPickMarker(latlng) {
    if (pickMarker) map.removeLayer(pickMarker);
    pickMarker = L.marker([latlng.lat, latlng.lng], {
      icon: L.divIcon({
        className: 'pick-marker',
        html: '<div class="pick-pulse"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      })
    }).addTo(map);
  }

  // 从 DataV API 获取城市边界 GeoJSON
  async function fetchCityGeoJSON(cityName) {
    if (geoJsonCache[cityName]) return geoJsonCache[cityName];

    const code = CITY_CODES[cityName];
    if (!code) return null; // 没有对应代码，无法获取

    try {
      const url = `https://geo.datav.aliyun.com/areas_v3/bound/geojson?code=${code}`;
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const data = await resp.json();
      geoJsonCache[cityName] = data;
      return data;
    } catch (err) {
      console.warn(`无法获取城市边界: ${cityName}`, err);
      return null;
    }
  }

  // 渲染城市涂色层
  async function renderCityHighlights(locations) {
    // 清除旧的高亮
    cityHighlights.forEach(l => map.removeLayer(l));
    cityHighlights = [];

    // 按城市去重，取最高优先级的类型
    const cityMap = {};
    locations.forEach(loc => {
      const key = loc.city;
      if (!cityMap[key]) {
        cityMap[key] = { type: loc.type, lat: loc.lat, lng: loc.lng };
      } else {
        const curPrio = TYPE_PRIORITY[cityMap[key].type] || 99;
        const newPrio = TYPE_PRIORITY[loc.type] || 99;
        if (newPrio < curPrio) {
          cityMap[key].type = loc.type;
        }
      }
    });

    // 为每个城市获取边界并绘制
    for (const [cityName, info] of Object.entries(cityMap)) {
      const geoJson = await fetchCityGeoJSON(cityName);
      const color = HIGHLIGHT_COLORS[info.type] || '#f472b6';

      if (geoJson) {
        const layer = L.geoJSON(geoJson, {
          style: {
            color: color,
            fillColor: color,
            fillOpacity: 0.25,
            weight: 2,
            opacity: 0.7
          },
          interactive: false
        }).addTo(map);
        layer.bringToBack();
        cityHighlights.push(layer);
      } else {
        // 没有边界数据时回退到圆形
        const circle = L.circle([info.lat || 32, info.lng || 108], {
          radius: 40000,
          color: color,
          fillColor: color,
          fillOpacity: 0.2,
          weight: 2,
          opacity: 0.5,
          interactive: false
        }).addTo(map);
        circle.bringToBack();
        cityHighlights.push(circle);
      }
    }
  }

  // 根据地点数据渲染标记
  function renderLocations(locations) {
    markerCluster.clearLayers();
    markers = {};

    (locations || []).forEach(loc => {
      if (!loc || loc.lat == null || loc.lng == null) return;
      const icon = icons[loc.type] || icons.together;
      const marker = L.marker([loc.lat, loc.lng], { icon });

      marker.on('click', () => {
        if (typeof UI !== 'undefined' && UI.showDetail) {
          UI.showDetail(loc.id);
        }
      });

      markerCluster.addLayer(marker);
      markers[loc.id] = marker;
    });

    renderCityHighlights(locations).catch(err => {
      console.warn('城市涂色渲染失败:', err);
    });
  }

  // 飞到一个地点
  function flyTo(lat, lng, zoom) {
    map.flyTo([lat, lng], zoom || 13, { duration: 1.2 });
  }

  // 获取地图实例
  function getMap() {
    return map;
  }

  // 使地图大小失效（容器尺寸变化时）
  function invalidateSize() {
    if (map) map.invalidateSize();
  }

  return {
    init,
    renderLocations,
    flyTo,
    getMap,
    invalidateSize,
    enablePickMode,
    disablePickMode
  };
})();
