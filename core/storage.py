import json
import os
import time
from pathlib import Path
from typing import Any, Dict, List

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

STATE_FILE = DATA_DIR / "state.json"
DIARIES_FILE = DATA_DIR / "diaries.json"
MEMORY_FILE = DATA_DIR / "memory.json"
MEMORIAL_FILE = DATA_DIR / "memorial.json"
SETTINGS_FILE = DATA_DIR / "settings.json"


def ensure_data_dir() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def _atomic_write(path: Path, data: Any) -> None:
    ensure_data_dir()
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def _read_json(path: Path, default_factory) -> Any:
    ensure_data_dir()
    if not path.exists():
        val = default_factory()
        _atomic_write(path, val)
        return val
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        val = default_factory()
        _atomic_write(path, val)
        return val


def default_settings() -> Dict[str, Any]:
    return {
        "soundEnabled": False,       # 默认静音防社死
        "soundVolume": 0.45,
        "timeScale": 1,              # 1x / 5x / 20x
        "widgetSize": "medium",      # small / medium / large
        "widgetX": None,
        "widgetY": None,
        "clickThrough": False,
        "sedentaryEnabled": True,
        "sedentaryMinutes": 45,
        "autoStart": False,
        "globalInputHook": True,
        "aiMode": "offline",         # offline / openai
        "apiBaseUrl": "https://api.openai.com/v1",
        "apiKey": "",
        "apiModel": "gpt-4o-mini",
    }


def default_today_stats(date_str: str) -> Dict[str, Any]:
    return {
        "date": date_str,
        "keystrokes": 0,
        "wheelRevs": 0.0,
        "wheelMeters": 0.0,
        "seedsEarned": 0,
        "feedsMain": 0,
        "feedsSnack": 0,
        "feedsCheap": 0,
        "cleans": 0,
        "bites": 0,
        "pets": 0,
        "knocks": 0,
        "chats": 0,
        "chatKeywords": [],
        "latestActiveHour": None,
        "peekedDiary": False,
    }


def default_state() -> Dict[str, Any]:
    now = time.time()
    date_str = time.strftime("%Y-%m-%d", time.localtime(now))
    return {
        "adopted": False,
        "generation": 0,
        "name": "",
        "breed": "three_stripe",     # three_stripe | silver_fox | golden_bear
        "alive": False,
        "deathCause": None,
        "bornAt": now,
        "lastSavedAt": now,
        "ageDays": 0.0,
        "lifespanDays": 810.0,       # 2~2.5 年现实寿命
        "lifeStage": "baby",         # baby | adult | senior
        # 经济与二期预留
        "seeds": 30,                 # 初始赛博瓜子
        "wheelEnergy": 0.0,          # 0..100 满100兑换1颗瓜子
        "totalKeystrokes": 0,
        "totalWheelMeters": 0.0,
        "stash": [],                 # 二期「腮帮子粮仓」预留字段
        # 生理体征 (0..100)
        "hunger": 82.0,
        "thirst": 85.0,
        "health": 96.0,
        "stress": 12.0,
        "mood": 78.0,
        "weight": 36.0,              # 克（三线/银狐标准32-42g，金丝熊标准95-130g）
        "snackRatio": 0.15,          # 近期零食占比（越高越易胖且营养失衡）
        # 生态缸设施状态
        "foodBowl": 85.0,            # 0..100
        "foodQuality": "main",       # main | cheap
        "waterBottle": 90.0,         # 0..100
        "beddingClean": 92.0,        # 0..100
        "sandBathClean": 95.0,       # 0..100
        "lidDurability": 100.0,      # 0..100
        "poops": [],                 # [{id, x, y}]
        # 生物钟与作息驯化
        "sleepCenterHour": 13.0,     # 初始昼伏夜出（13点最困，凌晨1点最活跃）
        "isSleeping": False,
        "ownerActiveHistogram": [0.0] * 24,
        # 特殊状态
        "illness": {
            "active": False,
            "type": None,            # wet_tail | skin_disease | cheek_pouch
            "severity": 0.0,         # 0..100
            "diagnosed": False,
            "dosesNeeded": 0,
        },
        "escaped": False,
        "escapeEvent": None,         # 当前越狱事件对象
        "trapDeployed": False,
        "trapReadyAt": 0.0,
        "usedEscapeIds": [],
        "coldWarUntil": 0.0,         # 咬人后屁股冷战截止时间戳
        "pancakeMode": False,        # 连续高强度敲击累瘫成“鼠饼”
        "sedentarySeconds": 0.0,
        "lastInputAt": 0.0,
        "buriedBowl": False,         # 护食怪癖：刨木屑埋食盆
        "mochiFaceUntil": 0.0,       # 玻璃压扁大福脸
        # 自由演化性格（6维连续漂移 + 动态特质）
        "personality": {
            "appetite": 45.0,
            "temper": 35.0,
            "philosophy": 40.0,
            "affection": 50.0,
            "neatness": 45.0,
            "rebellion": 30.0,
        },
        "traits": [],                # [{id, label, score, desc}]
        # 当日统计（用于日记与成长）
        "today": default_today_stats(date_str),
        "yesterdayPending": None,    # 跨天待补全的昨日统计快照
    }


def default_diaries() -> Dict[str, Any]:
    return {
        "draft": None,               # 当日未完残篇 {date, content, updatedAt, peekCount}
        "entries": [],               # 已归档完整日记 [{id, date, generation, hamsterName, title, content, stats, completedAt}]
    }


def default_memory() -> Dict[str, Any]:
    return {
        "chatHistory": [],           # [{role: 'user'|'hamster', text, inner, ts}]
        "impressionMemo": [],        # [{day, text, valence, ts}]
    }


def default_memorial() -> Dict[str, Any]:
    return {
        "records": [],               # 历代归档鼠鼠 [{generation, name, breed, ageDays, deathCause, totalKeystrokes, totalWheelMeters, traits, diaries, diedAt}]
    }


class StorageManager:
    def __init__(self) -> None:
        ensure_data_dir()

    def load_all(self) -> Dict[str, Any]:
        settings = default_settings()
        settings.update(_read_json(SETTINGS_FILE, default_settings))

        state = default_state()
        loaded_state = _read_json(STATE_FILE, default_state)
        for k, v in loaded_state.items():
            if isinstance(v, dict) and isinstance(state.get(k), dict):
                state[k].update(v)
            else:
                state[k] = v

        diaries = default_diaries()
        diaries.update(_read_json(DIARIES_FILE, default_diaries))

        memory = default_memory()
        memory.update(_read_json(MEMORY_FILE, default_memory))

        memorial = default_memorial()
        memorial.update(_read_json(MEMORIAL_FILE, default_memorial))

        return {
            "settings": settings,
            "state": state,
            "diaries": diaries,
            "memory": memory,
            "memorial": memorial,
        }

    def save_state(self, state: Dict[str, Any]) -> None:
        state["lastSavedAt"] = time.time()
        _atomic_write(STATE_FILE, state)

    def save_settings(self, settings: Dict[str, Any]) -> None:
        _atomic_write(SETTINGS_FILE, settings)

    def save_diaries(self, diaries: Dict[str, Any]) -> None:
        _atomic_write(DIARIES_FILE, diaries)

    def save_memory(self, memory: Dict[str, Any]) -> None:
        _atomic_write(MEMORY_FILE, memory)

    def save_memorial(self, memorial: Dict[str, Any]) -> None:
        _atomic_write(MEMORIAL_FILE, memorial)

    def export_backup(self, dest_path: str, bundle: Dict[str, Any]) -> None:
        payload = {
            "version": "1.0",
            "exportedAt": time.time(),
            "data": bundle,
        }
        with open(dest_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)

    def import_backup(self, src_path: str) -> Dict[str, Any]:
        with open(src_path, "r", encoding="utf-8") as f:
            payload = json.load(f)
        data = payload.get("data", payload)
        for key in ("settings", "state", "diaries", "memory", "memorial"):
            if key not in data:
                raise ValueError(f"存档缺少字段: {key}")
        self.save_settings(data["settings"])
        self.save_state(data["state"])
        self.save_diaries(data["diaries"])
        self.save_memory(data["memory"])
        self.save_memorial(data["memorial"])
        return self.load_all()
