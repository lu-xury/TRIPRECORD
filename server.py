"""
TRIPRECORD Flask 后端 - 静态文件服务 + REST API
启动: pip3 install -r requirements.txt && python3 server.py
"""
import json
import os
import threading
from flask import Flask, request, jsonify, send_from_directory

app = Flask(__name__, static_folder=None)

DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'locations.json')
_file_lock = threading.Lock()


def _read_data():
    try:
        with _file_lock:
            with open(DATA_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {"locations": []}


def _write_data(data):
    with _file_lock:
        with open(DATA_FILE, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)


# --- Static file routes ---

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')


@app.route('/<path:path>')
def static_files(path):
    return send_from_directory('.', path)


# --- API routes ---

@app.route('/api/locations', methods=['GET'])
def api_get_locations():
    return jsonify(_read_data())


@app.route('/api/locations', methods=['POST'])
def api_add_location():
    data = _read_data()
    new_loc = request.get_json(force=True)
    if not new_loc or not isinstance(new_loc, dict):
        return jsonify({"error": "无效的数据格式"}), 400
    data.setdefault('locations', []).append(new_loc)
    _write_data(data)
    return jsonify(new_loc), 201


@app.route('/api/locations/save', methods=['POST'])
def api_save_locations():
    data = request.get_json(force=True)
    if not data or 'locations' not in data or not isinstance(data['locations'], list):
        return jsonify({"error": "数据格式不正确，需要 {locations: [...]}"}), 400
    _write_data(data)
    return jsonify({"ok": True, "count": len(data['locations'])})


@app.route('/api/locations/<loc_id>', methods=['DELETE'])
def api_delete_location(loc_id):
    data = _read_data()
    locations = data.get('locations', [])
    idx = next((i for i, loc in enumerate(locations) if loc.get('id') == loc_id), -1)
    if idx == -1:
        return jsonify({"error": "地点不存在"}), 404
    removed = locations.pop(idx)
    _write_data(data)
    return jsonify(removed)


@app.route('/api/locations/<loc_id>', methods=['PUT'])
def api_update_location(loc_id):
    data = _read_data()
    locations = data.get('locations', [])
    loc = next((loc for loc in locations if loc.get('id') == loc_id), None)
    if not loc:
        return jsonify({"error": "地点不存在"}), 404
    updates = request.get_json(force=True)
    if not updates or not isinstance(updates, dict):
        return jsonify({"error": "无效的更新数据"}), 400
    loc.update(updates)
    _write_data(data)
    return jsonify(loc)


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=8080, debug=True)
