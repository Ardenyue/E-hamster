import math
import random
import time
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from .personality import (
    add_memory_memo,
    bump_trait,
    clamp,
    decay_traits,
    drift_personality,
)
from .storage import default_today_stats

BREED_CONFIG = {
    "three_stripe": {
        "label": "三线野灰",
        "idealMin": 32.0,
        "idealMax": 42.0,
        "startWeight": 28.0,
    },
    "silver_fox": {
        "label": "雪白银狐",
        "idealMin": 30.0,
        "idealMax": 40.0,
        "startWeight": 26.0,
    },
    "golden_bear": {
        "label": "奶油金丝熊",
        "idealMin": 95.0,
        "idealMax": 130.0,
        "startWeight": 82.0,
    },
}

ILLNESS_INFO = {
    "wet_tail": {
        "name": "湿尾症",
        "medicine": "med_wet_tail",
        "medName": "湿尾症特效药",
        "medCost": 18,
        "doses": 2,
        "symptomHint": "屁股沾有脏污、缩在角落发抖、拒绝上跑轮（高危！）",
    },
    "skin_disease": {
        "name": "真菌皮肤病",
        "medicine": "med_skin",
        "medName": "赛博舒缓软膏",
        "medCost": 12,
        "doses": 2,
        "symptomHint": "背毛暗淡局部掉毛、不停抓挠烦躁",
    },
    "cheek_pouch": {
        "name": "颊囊发炎",
        "medicine": "med_cheek",
        "medName": "颊囊消炎滴剂",
        "medCost": 14,
        "doses": 2,
        "symptomHint": "单侧腮帮异常鼓胀、面对食盆不愿下嘴",
    },
}

SHOP_PRICES = {
    "food_main": 4,
    "food_cheap": 0,
    "snack_seed": 6,
    "sand_refill": 3,
    "lid_weld": 10,
    "trap": 15,
    "med_wet_tail": 18,
    "med_skin": 12,
    "med_cheek": 14,
}

ESCAPE_SCENARIOS = [
    {
        "id": "pc_fan_warmth",
        "title": "机箱暖风静电球",
        "clue": "铁丝网破洞边粘着几根炸毛静电的鼠毛，隐约闻到机箱散热器的暖风味。",
        "peekLine": "（一颗炸成蒲公英的小脑袋从玻璃角探出来嗅了嗅瓜子……）",
        "returnStory": "它越狱后钻进你的电脑机箱散热口吹了一宿暖风，被诱捕笼捉回来时浑身静电炸成了蒲公英球！",
        "weightDelta": -0.8,
        "seedBonus": 2,
        "stressDelta": -12,
        "cleanDelta": -18,
    },
    {
        "id": "cable_hacker",
        "title": "赛博啃线偷芯片",
        "clue": "破洞旁边掉着一小截被啃出整齐牙印的像素网线外皮。",
        "peekLine": "（一只叼着发光小零件的毛团在笼边鬼鬼祟祟张望……）",
        "returnStory": "这货越狱后溜去桌底啃了一段像素网线，捉回来时嘴里竟叼着一颗亮晶晶的赛博芯片，顺手换成了几颗瓜子！",
        "weightDelta": -1.2,
        "seedBonus": 8,
        "stressDelta": -5,
        "cleanDelta": -12,
    },
    {
        "id": "sofa_archaeologist",
        "title": "沙发缝考古学家",
        "clue": "笼顶铁丝被弯成了一个圆润的出口，地上留着一串小小的灰尘梅花脚印。",
        "peekLine": "（鼓着腮帮子的小家伙偷偷瞄了一眼诱捕笼里的瓜子……）",
        "returnStory": "它在沙发缝里考古挖出了半颗陈年瓜子，别人越狱饿瘦一圈，这货被捉回来居然还重了 1 克！",
        "weightDelta": 1.0,
        "seedBonus": 4,
        "stressDelta": -10,
        "cleanDelta": -25,
    },
    {
        "id": "rebel_note",
        "title": "嚣张留书在逃犯",
        "clue": "空荡荡的生态缸玻璃内侧贴着一张被啃出牙印的挑衅小碎纸。",
        "peekLine": "（一双写满叛逆的小黑豆眼在玻璃边缘一闪而过……）",
        "returnStory": "它在外面流浪了一圈发现还是诱捕笼里的赛博瓜子香，被咔哒关住后一脸不服气，回来继续瞪你！",
        "weightDelta": -1.5,
        "seedBonus": 0,
        "stressDelta": 8,
        "cleanDelta": -15,
    },
    {
        "id": "keyboard_crumb_raider",
        "title": "机械键盘缝隙拾荒者",
        "clue": "破洞附近散落着几颗不明来历的按键帽灰尘。",
        "peekLine": "（一个沾满灰尘的小鼻子凑近玻璃嗅来嗅去……）",
        "returnStory": "它潜入你的键盘周边巡逻了一圈，灰头土脸钻进诱捕笼，还顺回了一堆灵感碎屑换了点瓜子！",
        "weightDelta": -0.6,
        "seedBonus": 5,
        "stressDelta": -6,
        "cleanDelta": -20,
    },
    {
        "id": "router_wifi_monk",
        "title": "路由器顶上的信号禅师",
        "clue": "铁丝破洞微微发烫，空气里弥漫着路由器塑料壳的微温。",
        "peekLine": "（一只眼神深邃的鼠鼠在暗处静静凝视着诱捕笼……）",
        "returnStory": "它爬上路由器顶盖烤着 Wi-Fi 信号冥想了半天，回来后眼神充满赛博哲学家的沧桑！",
        "weightDelta": -1.0,
        "seedBonus": 3,
        "stressDelta": -15,
        "cleanDelta": -10,
    },
]


def get_weight_state(state: Dict[str, Any]) -> Tuple[str, str]:
    cfg = BREED_CONFIG.get(state["breed"], BREED_CONFIG["three_stripe"])
    w = state["weight"]
    if state["lifeStage"] == "baby":
        # 幼鼠体重略轻属于正常
        lo = cfg["idealMin"] * 0.72
        hi = cfg["idealMax"] * 0.95
    else:
        lo = cfg["idealMin"]
        hi = cfg["idealMax"]
    if w > hi * 1.12:
        return "fat", "偏胖（猪鼠）"
    if w < lo * 0.88:
        return "thin", "偏瘦"
    return "normal", "标准"


def check_celebration_lights(state: Dict[str, Any]) -> Optional[str]:
    age_int = int(state.get("ageDays", 0))
    for milestone, label in ((7, "领养满 7 天纪念"), (30, "满月纪念"), (100, "百天纪念"), (365, "一周年纪念")):
        if age_int == milestone:
            return label
    now = datetime.now()
    md = (now.month, now.day)
    holidays = {
        (1, 1): "元旦快乐",
        (2, 14): "浪漫霓虹日",
        (5, 1): "劳动节放假啦",
        (10, 1): "国庆长假",
        (12, 25): "赛博圣诞夜",
        (12, 31): "跨年狂欢夜",
    }
    return holidays.get(md)


class SimulationEngine:
    def __init__(self, bundle: Dict[str, Any]) -> None:
        self.bundle = bundle
        self._recent_pulses: List[float] = []  # 5秒滑动窗口时间戳

    @property
    def state(self) -> Dict[str, Any]:
        return self.bundle["state"]

    @property
    def settings(self) -> Dict[str, Any]:
        return self.bundle["settings"]

    @property
    def memory(self) -> Dict[str, Any]:
        return self.bundle["memory"]

    @property
    def memorial(self) -> Dict[str, Any]:
        return self.bundle["memorial"]

    @property
    def diaries(self) -> Dict[str, Any]:
        return self.bundle["diaries"]

    def adopt_hamster(self, name: str, breed: str) -> Dict[str, Any]:
        st = self.state
        if breed not in BREED_CONFIG:
            breed = "three_stripe"
        cfg = BREED_CONFIG[breed]
        now = time.time()
        date_str = time.strftime("%Y-%m-%d", time.localtime(now))
        # 保留赛博瓜子遗产、世代计数、二期 stash 预留
        inherited_seeds = max(30, int(st.get("seeds", 30)))
        next_gen = int(st.get("generation", 0)) + 1
        stash = st.get("stash", [])

        from .storage import default_state
        fresh = default_state()
        fresh.update({
            "adopted": True,
            "generation": next_gen,
            "name": name.strip() or f"赛博鼠{next_gen}号",
            "breed": breed,
            "alive": True,
            "deathCause": None,
            "bornAt": now,
            "lastSavedAt": now,
            "ageDays": 0.0,
            "lifespanDays": float(random.randint(730, 900)),
            "lifeStage": "baby",
            "seeds": inherited_seeds,
            "weight": cfg["startWeight"],
            "stash": stash,
            "today": default_today_stats(date_str),
        })
        self.bundle["state"] = fresh
        # 清空上一代短期聊天，保留纪念馆历史
        self.memory["chatHistory"] = []
        self.memory["impressionMemo"] = []
        self.diaries["draft"] = None
        add_memory_memo(self.memory, 0, f"被两脚兽领养进赛博生态缸，赐名「{fresh['name']}」", "good")
        return fresh

    def compute_is_sleeping(self, hour_float: float) -> bool:
        st = self.state
        if st.get("escaped") or not st.get("alive"):
            return False
        center = st.get("sleepCenterHour", 13.0)
        # 环形小时距离
        diff = abs((hour_float - center + 12.0) % 24.0 - 12.0)
        # 老年鼠每天睡更久（约 12.5 小时），普通鼠约 10.5 小时
        half_window = 6.2 if st.get("lifeStage") == "senior" else 5.2
        return diff <= half_window

    def register_input_pulse(self, count: int = 1) -> Dict[str, Any]:
        st = self.state
        now = time.time()
        if not st.get("adopted") or not st.get("alive"):
            return {"apm": 0, "earned": 0}
        for _ in range(min(count, 20)):
            self._recent_pulses.append(now)
        self._prune_pulses(now)

        st["totalKeystrokes"] = int(st.get("totalKeystrokes", 0)) + count
        st["today"]["keystrokes"] = int(st["today"].get("keystrokes", 0)) + count

        # 记录主人作息直方图（用于生物钟驯化）
        local = time.localtime(now)
        h = local.tm_hour
        hist = st.setdefault("ownerActiveHistogram", [0.0] * 24)
        hist[h] = hist[h] + count * 0.05
        # 凌晨熬夜记录
        if h >= 23 or h <= 4:
            st["today"]["latestActiveHour"] = h
            drift_personality(st, {"philosophy": 0.015 * count})
            if st["today"]["keystrokes"] % 180 < count:
                bump_trait(st, "night_accomplice", 6.0)

        # 连续久坐计时器（3分钟内有输入视为连续工作）
        last_in = st.get("lastInputAt", 0.0)
        if last_in > 0 and (now - last_in) < 180.0:
            st["sedentarySeconds"] = float(st.get("sedentarySeconds", 0.0)) + min(now - last_in, 5.0)
        elif last_in == 0 or (now - last_in) >= 180.0:
            st["sedentarySeconds"] = 0.0
            st["pancakeMode"] = False
        st["lastInputAt"] = now

        # 检查是否累瘫成鼠饼
        if self.settings.get("sedentaryEnabled", True):
            limit_sec = max(5, int(self.settings.get("sedentaryMinutes", 45))) * 60.0
            if st["sedentarySeconds"] >= limit_sec:
                st["pancakeMode"] = True

        earned = 0
        # 越狱、重病或鼠饼状态下不发电
        can_run = (
            not st.get("escaped")
            and not st.get("pancakeMode")
            and not (st["illness"]["active"] and st["illness"]["type"] == "wet_tail")
        )
        if can_run:
            w_state, _ = get_weight_state(st)
            speed_factor = 0.55 if w_state == "fat" else (0.72 if st["lifeStage"] == "senior" else 1.0)
            if st["isSleeping"]:
                speed_factor *= 0.45  # 白天打瞌睡慢跑发电
            revs = 0.08 * count * speed_factor
            meters = revs * 0.52
            st["today"]["wheelRevs"] = round(st["today"].get("wheelRevs", 0.0) + revs, 2)
            st["today"]["wheelMeters"] = round(st["today"].get("wheelMeters", 0.0) + meters, 2)
            st["totalWheelMeters"] = round(st.get("totalWheelMeters", 0.0) + meters, 2)
            # 跑轮耗能助减肥
            cfg = BREED_CONFIG[st["breed"]]
            if st["weight"] > cfg["idealMin"]:
                st["weight"] = round(st["weight"] - 0.0008 * count * speed_factor, 3)

            st["wheelEnergy"] = float(st.get("wheelEnergy", 0.0)) + 1.35 * count * speed_factor
            while st["wheelEnergy"] >= 100.0:
                st["wheelEnergy"] -= 100.0
                st["seeds"] = int(st.get("seeds", 0)) + 1
                st["today"]["seedsEarned"] = int(st["today"].get("seedsEarned", 0)) + 1
                earned += 1

        return {"apm": self.get_current_apm(now), "earned": earned}

    def _prune_pulses(self, now: float) -> None:
        cutoff = now - 5.0
        if self._recent_pulses and self._recent_pulses[0] < cutoff:
            self._recent_pulses = [t for t in self._recent_pulses if t >= cutoff]

    def get_current_apm(self, now: Optional[float] = None) -> int:
        now = now or time.time()
        self._prune_pulses(now)
        return int(len(self._recent_pulses) * 12)

    def advance_time(self, real_seconds: float) -> List[Dict[str, Any]]:
        """推进模拟时间（支持在线 Tick 和离线大跨度分段补算），返回触发的重要事件列表。"""
        events: List[Dict[str, Any]] = []
        st = self.state
        if not st.get("adopted") or not st.get("alive") or real_seconds <= 0:
            return events

        # 休息恢复鼠饼状态
        now = time.time()
        if st.get("pancakeMode") and st.get("lastInputAt", 0) > 0 and (now - st["lastInputAt"]) >= 180.0:
            st["pancakeMode"] = False
            st["sedentarySeconds"] = 0.0

        # 跨天检测：把昨天数据暂存，触发日记自动补全
        today_str = time.strftime("%Y-%m-%d", time.localtime(now))
        if st["today"]["date"] != today_str:
            st["yesterdayPending"] = dict(st["today"])
            st["today"] = default_today_stats(today_str)
            events.append({"type": "new_day", "yesterday": st["yesterdayPending"]})

        time_scale = float(self.settings.get("timeScale", 1))
        sim_seconds = real_seconds * time_scale

        # 为避免离线上百天卡顿，离线最大按 14 天等效步数模拟，每步 15 分钟（900s）
        if sim_seconds > 900.0:
            capped = min(sim_seconds, 14 * 86400.0)
            steps = int(capped // 900.0)
            rem = capped % 900.0
            for _ in range(steps):
                self._step_sim(900.0, events)
                if not st["alive"]:
                    break
            if st["alive"] and rem > 0:
                self._step_sim(rem, events)
        else:
            self._step_sim(sim_seconds, events)

        return events

    def _step_sim(self, dt: float, events: List[Dict[str, Any]]) -> None:
        st = self.state
        hours = dt / 3600.0
        days = dt / 86400.0

        # 1. 寿命与生命周期演进
        st["ageDays"] = round(st["ageDays"] + days, 4)
        life_ratio = st["ageDays"] / max(1.0, st["lifespanDays"])
        old_stage = st["lifeStage"]
        if life_ratio < 0.15:
            st["lifeStage"] = "baby"
        elif life_ratio < 0.78:
            st["lifeStage"] = "adult"
        else:
            st["lifeStage"] = "senior"
            if old_stage != "senior":
                bump_trait(st, "silver_sage", 30.0)
                add_memory_memo(self.memory, st["ageDays"], "毛发开始泛出银丝，步入了安详的老年期", "neutral")

        if st["ageDays"] >= st["lifespanDays"]:
            self._trigger_death("寿终正寝，安详地回到了吱星", events)
            return

        # 特质缓慢衰减
        decay_traits(st, days)

        # 2. 生物钟与作息驯化（1B）
        local = time.localtime()
        hour_float = local.tm_hour + local.tm_min / 60.0
        st["isSleeping"] = self.compute_is_sleeping(hour_float)
        # 缓慢根据主人活跃直方图微调睡眠中心（远离主人最活跃时段）
        hist = st.get("ownerActiveHistogram", [0.0] * 24)
        total_act = sum(hist)
        if total_act > 25.0 and hours > 0:
            peak_owner_hour = max(range(24), key=lambda i: hist[i])
            # 如果主人主要在白天(8..18)活跃，仓鼠的睡眠中心逐步向凌晨(2..5)偏移
            if 8 <= peak_owner_hour <= 18:
                target_sleep = (peak_owner_hour + 12.0) % 24.0
                diff = (target_sleep - st["sleepCenterHour"] + 12.0) % 24.0 - 12.0
                st["sleepCenterHour"] = (st["sleepCenterHour"] + diff * min(0.03, hours * 0.008)) % 24.0
                if abs(st["sleepCenterHour"] - 13.0) > 3.5:
                    bump_trait(st, "early_worker", 0.4 * hours)

        # 3. 越狱状态处理
        if st.get("escaped"):
            if st.get("trapDeployed") and time.time() >= st.get("trapReadyAt", 0):
                self._catch_escaped_hamster(events)
            return

        # 4. 生理消耗（1x 下满盆满壶约撑 2.5 天）
        sleep_mul = 0.65 if st["isSleeping"] else 1.0
        hunger_loss = 1.65 * hours * sleep_mul
        thirst_loss = 1.48 * hours * sleep_mul
        st["hunger"] = clamp(st["hunger"] - hunger_loss)
        st["thirst"] = clamp(st["thirst"] - thirst_loss)

        # 自主去食盆/水壶吃喝（贴近现实！）
        if st["hunger"] < 72.0 and st["foodBowl"] > 0.0 and not (
            st["illness"]["active"] and st["illness"]["type"] == "cheek_pouch" and st["illness"]["severity"] > 45
        ):
            eat_amt = min(st["foodBowl"], 72.0 - st["hunger"], 18.0 * max(0.25, hours))
            st["foodBowl"] = clamp(st["foodBowl"] - eat_amt * 0.92)
            st["hunger"] = clamp(st["hunger"] + eat_amt * 1.15)
            # 廉价压缩粮会掉心情
            if st.get("foodQuality") == "cheap":
                st["mood"] = clamp(st["mood"] - eat_amt * 0.25)
                st["stress"] = clamp(st["stress"] + eat_amt * 0.12)
                bump_trait(st, "picky_boss", 0.5)
            else:
                st["snackRatio"] = clamp(st.get("snackRatio", 0.15) - 0.015 * hours, 0.0, 1.0)
                # 正常主粮缓慢回归理想体重
                cfg = BREED_CONFIG[st["breed"]]
                mid = (cfg["idealMin"] + cfg["idealMax"]) / 2.0
                st["weight"] = round(st["weight"] + (mid - st["weight"]) * 0.02 * hours, 3)

        if st["thirst"] < 75.0 and st["waterBottle"] > 0.0:
            drink_amt = min(st["waterBottle"], 75.0 - st["thirst"], 20.0 * max(0.25, hours))
            st["waterBottle"] = clamp(st["waterBottle"] - drink_amt * 0.85)
            st["thirst"] = clamp(st["thirst"] + drink_amt * 1.2)

        # 5. 垫料变脏与便便生成（~2.5 天变脏）
        clean_loss = 1.15 * hours
        st["beddingClean"] = clamp(st["beddingClean"] - clean_loss)
        st["sandBathClean"] = clamp(st["sandBathClean"] - 0.55 * hours)
        desired_poops = int((100.0 - st["beddingClean"]) / 9.0)
        while len(st["poops"]) < min(10, desired_poops):
            st["poops"].append({
                "id": f"p_{int(time.time()*1000)}_{random.randint(10,99)}",
                "x": round(random.uniform(0.18, 0.78), 3),
                "y": round(random.uniform(0.32, 0.80), 3),
            })

        # 6. 压力、心情与体重变化
        stress_delta = 0.0
        mood_delta = 0.0
        health_delta = 0.0

        if st["hunger"] < 25.0:
            stress_delta += 2.8 * hours
            mood_delta -= 2.4 * hours
            cfg = BREED_CONFIG[st["breed"]]
            st["weight"] = round(max(cfg["idealMin"] * 0.65, st["weight"] - 0.25 * hours), 3)
        if st["hunger"] <= 5.0:
            health_delta -= 1.45 * hours

        if st["thirst"] < 25.0:
            stress_delta += 3.2 * hours
            mood_delta -= 2.6 * hours
        if st["thirst"] <= 5.0:
            health_delta -= 1.85 * hours

        if st["beddingClean"] < 35.0:
            stress_delta += 1.9 * hours
            mood_delta -= 1.6 * hours
            drift_personality(st, {"neatness": 0.35 * hours, "temper": 0.25 * hours})
            if st["beddingClean"] < 20.0:
                bump_trait(st, "neat_freak", 0.6 * hours)

        # 吃太多零食营养失衡
        if st.get("snackRatio", 0.15) > 0.65:
            health_delta -= 0.45 * hours

        # 状态良好时缓慢回血减压
        if st["hunger"] > 50 and st["thirst"] > 50 and st["beddingClean"] > 55 and not st["illness"]["active"]:
            stress_delta -= 1.2 * hours
            mood_delta += 0.6 * hours
            health_delta += 0.8 * hours

        # 7. 生病判定与恶化（2A）
        ill = st["illness"]
        if ill["active"]:
            rate = 1.75 if ill["type"] == "wet_tail" else 0.75
            ill["severity"] = clamp(ill["severity"] + rate * hours)
            health_delta -= (1.55 if ill["type"] == "wet_tail" else 0.65) * hours
            mood_delta -= 1.5 * hours
            stress_delta += 1.0 * hours
        else:
            risk = 0.0
            if st["beddingClean"] < 28.0:
                risk += 0.022 * hours
            if st["stress"] > 78.0:
                risk += 0.018 * hours
            if st.get("snackRatio", 0.15) > 0.72:
                risk += 0.015 * hours
            if risk > 0 and random.random() < risk:
                if st["beddingClean"] < 25.0:
                    chosen = random.choice(["wet_tail", "skin_disease"])
                elif st.get("snackRatio", 0.15) > 0.72:
                    chosen = "cheek_pouch"
                else:
                    chosen = random.choice(["wet_tail", "skin_disease", "cheek_pouch"])
                ill["active"] = True
                ill["type"] = chosen
                ill["severity"] = 22.0
                ill["diagnosed"] = False
                ill["dosesNeeded"] = ILLNESS_INFO[chosen]["doses"]
                events.append({"type": "illness_onset", "illness": chosen})

        st["stress"] = clamp(st["stress"] + stress_delta)
        st["mood"] = clamp(st["mood"] + mood_delta)
        st["health"] = clamp(st["health"] + health_delta)

        # 体重状态特质
        w_state, _ = get_weight_state(st)
        if w_state == "fat":
            bump_trait(st, "chubby_orb", 0.35 * hours)

        # 8. 啃笼顶与越狱判定
        if st["stress"] > 80.0 or (st["foodBowl"] <= 0 and st["hunger"] < 18.0):
            chew = (2.8 + (st["personality"]["rebellion"] / 40.0)) * hours
            st["lidDurability"] = clamp(st["lidDurability"] - chew)
            drift_personality(st, {"rebellion": 0.45 * hours})
            if st["lidDurability"] <= 0.0:
                self._trigger_escape(events)
                return

        # 9. 随机怪癖彩蛋（刨木屑埋食盆 / 玻璃大福脸）
        if not st["isSleeping"] and not ill["active"]:
            if st["foodBowl"] > 35.0 and not st["buriedBowl"] and random.random() < 0.015 * hours:
                st["buriedBowl"] = True
            if st["mood"] > 55.0 and time.time() > st.get("mochiFaceUntil", 0) and random.random() < 0.025 * hours:
                st["mochiFaceUntil"] = time.time() + 25.0
                bump_trait(st, "glass_stalker", 4.0)

        # 10. 死亡判定
        if st["health"] <= 0.0:
            if ill["active"]:
                cause = f"因{ILLNESS_INFO[ill['type']]['name']}未能及时救治，离开了赛博生态缸"
            elif st["thirst"] <= 5.0:
                cause = "因长期断水脱水，离开了赛博生态缸"
            else:
                cause = "因长期断粮饥饿，离开了赛博生态缸"
            self._trigger_death(cause, events)

    def _trigger_escape(self, events: List[Dict[str, Any]]) -> None:
        st = self.state
        st["escaped"] = True
        st["trapDeployed"] = False
        used = st.setdefault("usedEscapeIds", [])
        candidates = [s for s in ESCAPE_SCENARIOS if s["id"] not in used]
        if not candidates:
            used.clear()
            candidates = list(ESCAPE_SCENARIOS)
        chosen = random.choice(candidates)
        used.append(chosen["id"])
        st["escapeEvent"] = dict(chosen)
        bump_trait(st, "escape_artist", 28.0)
        drift_personality(st, {"rebellion": 12.0, "temper": 5.0})
        add_memory_memo(self.memory, st["ageDays"], f"受不了了咬破顶盖越狱跑路（{chosen['title']}）", "bad")
        events.append({"type": "escaped", "scenario": chosen})

    def _catch_escaped_hamster(self, events: List[Dict[str, Any]]) -> None:
        st = self.state
        sc = st.get("escapeEvent") or ESCAPE_SCENARIOS[0]
        st["escaped"] = False
        st["trapDeployed"] = False
        st["lidDurability"] = 45.0  # 捉回来后顶盖仍需焊补加固
        st["weight"] = round(max(18.0, st["weight"] + sc.get("weightDelta", -1.0)), 2)
        st["seeds"] = int(st.get("seeds", 0)) + int(sc.get("seedBonus", 0))
        st["stress"] = clamp(st["stress"] + sc.get("stressDelta", -8.0))
        st["beddingClean"] = clamp(st["beddingClean"] + sc.get("cleanDelta", -15.0))
        st["escapeEvent"] = None
        if sc["id"] == "rebel_note":
            st["coldWarUntil"] = time.time() + 180.0
        add_memory_memo(self.memory, st["ageDays"], f"被两脚兽用诱捕笼抓回：{sc['returnStory']}", "neutral")
        events.append({"type": "caught_escape", "scenario": sc})

    def _trigger_death(self, cause: str, events: List[Dict[str, Any]]) -> None:
        st = self.state
        st["alive"] = False
        st["deathCause"] = cause
        # 归档进「吱星纪念馆」
        gen = st["generation"]
        gen_diaries = [d for d in self.diaries.get("entries", []) if d.get("generation") == gen]
        record = {
            "generation": gen,
            "name": st["name"],
            "breed": st["breed"],
            "breedLabel": BREED_CONFIG.get(st["breed"], BREED_CONFIG["three_stripe"])["label"],
            "ageDays": round(st["ageDays"], 1),
            "deathCause": cause,
            "totalKeystrokes": st["totalKeystrokes"],
            "totalWheelMeters": round(st["totalWheelMeters"], 1),
            "traits": list(st.get("traits", [])),
            "diaries": gen_diaries,
            "diedAt": time.time(),
        }
        self.memorial.setdefault("records", []).insert(0, record)
        events.append({"type": "died", "record": record})

    # ================= 玩家主动交互动作 =================

    def action_refill_food(self, quality: str = "main") -> Dict[str, Any]:
        st = self.state
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "msg": "现在没法添粮。"}
        cost = SHOP_PRICES["food_main"] if quality == "main" else 0
        if quality == "main" and st["seeds"] < cost:
            return {"ok": False, "msg": f"赛博瓜子不足（需要 {cost} 颗），可先用免费廉价压缩粮应急或敲键盘发电！"}
        st["seeds"] -= cost
        st["foodBowl"] = 100.0 if quality == "main" else max(st["foodBowl"], 55.0)
        st["foodQuality"] = quality
        st["buriedBowl"] = False
        if quality == "main":
            st["today"]["feedsMain"] += 1
            st["mood"] = clamp(st["mood"] + 6.0)
            drift_personality(st, {"affection": 1.8})
            bump_trait(st, "spoiled_baby", 3.0)
            return {"ok": True, "msg": "哗啦！食盆已装满香喷喷的营养主粮。"}
        else:
            st["today"]["feedsCheap"] += 1
            st["mood"] = clamp(st["mood"] - 8.0)
            bump_trait(st, "picky_boss", 14.0)
            add_memory_memo(self.memory, st["ageDays"], "两脚兽穷得只能给我倒廉价压缩粮，嫌弃！", "bad")
            return {"ok": True, "msg": "倒了免费廉价压缩粮……它闻了闻露出一脸嫌弃。"}

    def action_refill_water(self) -> Dict[str, Any]:
        st = self.state
        if not st["alive"]:
            return {"ok": False, "msg": "水壶暂时无需更换。"}
        st["waterBottle"] = 100.0
        st["mood"] = clamp(st["mood"] + 3.0)
        drift_personality(st, {"affection": 1.0})
        return {"ok": True, "msg": "水壶已换满清澈凉白开！"}

    def action_refill_sand(self) -> Dict[str, Any]:
        st = self.state
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "msg": "鼠鼠不在缸里。"}
        cost = SHOP_PRICES["sand_refill"]
        if st["seeds"] < cost:
            return {"ok": False, "msg": f"瓜子不足（需要 {cost} 颗）。"}
        st["seeds"] -= cost
        st["sandBathClean"] = 100.0
        st["mood"] = clamp(st["mood"] + 9.0)
        st["stress"] = clamp(st["stress"] - 10.0)
        drift_personality(st, {"neatness": 1.5, "affection": 1.5})
        return {"ok": True, "msg": "倒满细腻浴沙！它立刻跳进去疯狂打滚扬尘~", "anim": "sand_roll"}

    def action_clean_bedding(self) -> Dict[str, Any]:
        st = self.state
        if not st["alive"]:
            return {"ok": False, "msg": "无需清理。"}
        st["beddingClean"] = 100.0
        st["poops"] = []
        st["stress"] = clamp(st["stress"] - 12.0)
        st["mood"] = clamp(st["mood"] + 8.0)
        st["today"]["cleans"] += 1
        drift_personality(st, {"affection": 2.0, "neatness": 1.2})
        return {"ok": True, "msg": "沙沙沙！脏木屑和便便已彻底清理干净！"}

    def action_feed_snack(self) -> Dict[str, Any]:
        st = self.state
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "msg": "鼠鼠不在身边。"}
        cost = SHOP_PRICES["snack_seed"]
        if st["seeds"] < cost:
            return {"ok": False, "msg": f"赛博瓜子不足（需要 {cost} 颗）。"}
        if st["hunger"] > 96.0 and st["mood"] > 85.0:
            return {"ok": False, "msg": "它吃撑了，傲娇地扭头推开了你的瓜子！", "anim": "refuse"}
        st["seeds"] -= cost
        st["hunger"] = clamp(st["hunger"] + 14.0)
        st["mood"] = clamp(st["mood"] + 16.0)
        st["stress"] = clamp(st["stress"] - 18.0)
        st["coldWarUntil"] = 0.0  # 瓜子能哄好冷战
        st["today"]["feedsSnack"] += 1
        st["snackRatio"] = clamp(st.get("snackRatio", 0.15) + 0.14, 0.0, 1.0)
        # 瓜子油脂高，会真长胖
        gain = 1.6 if st["breed"] != "golden_bear" else 4.2
        st["weight"] = round(st["weight"] + gain, 2)
        drift_personality(st, {"appetite": 4.2, "affection": 2.5, "temper": -2.0})
        bump_trait(st, "seed_addict", 10.0)
        w_state, _ = get_weight_state(st)
        extra = "（警告：它明显圆了一圈，快成卡轮子的猪鼠了！）" if w_state == "fat" else ""
        return {"ok": True, "msg": f"咔嚓咔嚓！它双手抱紧赛博瓜子塞进腮帮子！{extra}", "anim": "eat_seed"}

    def action_run_checkup(self) -> Dict[str, Any]:
        st = self.state
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "msg": "无法扫描目标。"}
        ill = st["illness"]
        if not ill["active"]:
            w_state, w_label = get_weight_state(st)
            return {
                "ok": True,
                "healthy": True,
                "msg": f"体检扫描完成：生命体征平稳！当前体重 {st['weight']:.1f}g（{w_label}），未检出病原体。",
            }
        ill["diagnosed"] = True
        info = ILLNESS_INFO[ill["type"]]
        return {
            "ok": True,
            "healthy": False,
            "illnessType": ill["type"],
            "medicine": info["medicine"],
            "msg": f"【确诊警报】检出「{info['name']}」（严重度 {int(ill['severity'])}%），需喂食「{info['medName']}」×{ill['dosesNeeded']}！",
        }

    def action_give_medicine(self, med_key: str) -> Dict[str, Any]:
        st = self.state
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "msg": "目标不在缸内。"}
        ill = st["illness"]
        if not ill["active"]:
            return {"ok": False, "msg": "它现在没生病，乱喂药可不好！"}
        if not ill["diagnosed"]:
            return {"ok": False, "msg": "请先点击「赛博体检」确诊具体病症再对症下药！"}
        info = ILLNESS_INFO[ill["type"]]
        cost = SHOP_PRICES.get(med_key, 15)
        if st["seeds"] < cost:
            return {"ok": False, "msg": f"赛博瓜子不足（需要 {cost} 颗），快去敲键盘打工赚医药费！"}
        st["seeds"] -= cost
        if med_key != info["medicine"]:
            st["stress"] = clamp(st["stress"] + 10.0)
            return {"ok": False, "msg": f"喂错药啦！{info['name']}需要「{info['medName']}」，它难受地吐了出来。"}
        ill["dosesNeeded"] = max(0, ill["dosesNeeded"] - 1)
        ill["severity"] = clamp(ill["severity"] - 45.0)
        st["health"] = clamp(st["health"] + 22.0)
        if ill["dosesNeeded"] <= 0:
            ill["active"] = False
            ill["type"] = None
            ill["severity"] = 0.0
            ill["diagnosed"] = False
            bump_trait(st, "survivor", 25.0)
            drift_personality(st, {"affection": 6.0})
            add_memory_memo(self.memory, st["ageDays"], f"我得了{info['name']}差点扛不住，两脚兽买药把我救活了", "good")
            return {"ok": True, "cured": True, "msg": f"太好了！「{info['name']}」已彻底痊愈，鼠鼠恢复了活力！"}
        return {"ok": True, "cured": False, "msg": f"喂下了一剂「{info['medName']}」，症状明显缓解（还需再喂 {ill['dosesNeeded']} 剂）。"}

    def action_weld_lid(self) -> Dict[str, Any]:
        st = self.state
        if st["lidDurability"] >= 99.0 and not st["escaped"]:
            return {"ok": False, "msg": "金属铁丝顶盖完好无损，不需要焊接。"}
        cost = SHOP_PRICES["lid_weld"]
        if st["seeds"] < cost:
            return {"ok": False, "msg": f"瓜子不足（需要 {cost} 颗购买赛博焊料）。"}
        st["seeds"] -= cost
        st["lidDurability"] = 100.0
        return {"ok": True, "msg": "滋滋滋！赛博焊枪已把金属顶盖加固如新！"}

    def action_deploy_trap(self) -> Dict[str, Any]:
        st = self.state
        if not st["escaped"]:
            return {"ok": False, "msg": "它老老实实待在缸里呢，不用下诱捕笼。"}
        if st["trapDeployed"]:
            rem = max(0, int(st["trapReadyAt"] - time.time()))
            return {"ok": False, "msg": f"诱捕笼已布好，正散发出瓜子香气……（预计 {rem} 秒内上钩）"}
        cost = SHOP_PRICES["trap"]
        if st["seeds"] < cost:
            return {"ok": False, "msg": f"瓜子不足（需要 {cost} 颗购买诱捕笼），先敲键盘攒瓜子！"}
        st["seeds"] -= cost
        st["trapDeployed"] = True
        # 按时间流速换算诱捕等待时间：1x 约 45 秒，5x 约 12 秒，20x 约 5 秒（确保体验爽快又有悬念）
        scale = float(self.settings.get("timeScale", 1))
        wait_sec = max(5.0, 45.0 / scale)
        st["trapReadyAt"] = time.time() + wait_sec
        return {"ok": True, "msg": "诱捕笼已放进空缸并摆满香瓜子！留意玻璃边缘，说不定会看到它探头偷窥……"}

    def action_pet_or_poke(self, is_gentle: bool = True) -> Dict[str, Any]:
        st = self.state
        now = time.time()
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "event": "none", "msg": "空空如也……"}
        if now < st.get("coldWarUntil", 0):
            return {"ok": True, "event": "cold_war", "msg": "它正把圆滚滚的大屁股背对着你冷战呢，喂颗瓜子才能哄好！"}

        # 起床气 / 饿急 / 高压反咬判定！
        bite_chance = 0.0
        reason = ""
        if st["isSleeping"] and not is_gentle:
            bite_chance = 0.85
            reason = "白天熟睡被你强行戳醒"
        elif st["isSleeping"] and is_gentle:
            bite_chance = 0.35
            reason = "睡觉被打扰"
        elif st["hunger"] < 25.0:
            bite_chance = 0.72
            reason = "饿得前胸贴后背"
        elif st["stress"] > 75.0:
            bite_chance = 0.75
            reason = "压力爆表"
        elif st["personality"]["temper"] > 75.0 and not is_gentle:
            bite_chance = 0.45
            reason = "脾气本来就暴躁"

        if random.random() < bite_chance:
            st["today"]["bites"] += 1
            st["stress"] = clamp(st["stress"] + 14.0)
            st["mood"] = clamp(st["mood"] - 12.0)
            st["coldWarUntil"] = now + (120.0 / max(1.0, float(self.settings.get("timeScale", 1))))
            drift_personality(st, {"temper": 5.5, "affection": -3.5})
            if st["isSleeping"]:
                bump_trait(st, "grumpy_sleeper", 16.0)
            add_memory_memo(self.memory, st["ageDays"], f"因为{reason}，狠狠咬了伸过来的两脚兽手指一口", "bad")
            return {
                "ok": True,
                "event": "bite",
                "msg": f"吱！！它炸毛跳起来狠狠咬了你一口（{reason}），然后气呼呼扭过屁股背对你冷战！",
            }

        # 正常顺毛撸鼠
        st["today"]["pets"] += 1
        st["mood"] = clamp(st["mood"] + (6.0 if is_gentle else 2.0))
        st["stress"] = clamp(st["stress"] - (5.0 if is_gentle else 0.0))
        drift_personality(st, {"affection": 2.2 if is_gentle else 0.5, "temper": -1.0 if is_gentle else 0.5})
        return {
            "ok": True,
            "event": "pet",
            "msg": "吱噜噜~ 它眯起黑豆眼舒服地享受你的顺毛，头顶冒出像素小爱心！",
        }

    def action_knock_glass(self) -> Dict[str, Any]:
        st = self.state
        if not st["alive"] or st["escaped"]:
            return {"ok": False, "msg": "敲了敲空玻璃缸，发出清脆回声。"}
        st["today"]["knocks"] += 1
        if st["today"]["knocks"] >= 3:
            st["stress"] = clamp(st["stress"] + 9.0)
            st["mood"] = clamp(st["mood"] - 7.0)
            drift_personality(st, {"temper": 3.5, "affection": -2.0})
            add_memory_memo(self.memory, st["ageDays"], "两脚兽手贱老是敲玻璃吓我，记仇！", "bad")
            return {"ok": True, "annoyed": True, "msg": "咚咚！你老敲玻璃把它彻底惹毛了，它竖着耳朵死死瞪着你！"}
        st["stress"] = clamp(st["stress"] + 2.5)
        return {"ok": True, "annoyed": False, "msg": "咚咚！它吓了一个小激灵，竖起圆耳朵四处张望~"}
