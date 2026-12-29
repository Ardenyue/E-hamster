import time
from typing import Any, Dict, List


def clamp(v: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, v))


TRAIT_CATALOG = {
    "night_accomplice": ("熬夜搭子", "经常半夜听你敲键盘"),
    "early_worker": ("白昼作息", "作息被你硬生生带成白天清醒"),
    "grumpy_sleeper": ("起床气", "睡着时被碰很容易下嘴"),
    "seed_addict": ("瓜子控", "闻到瓜子味就挪不动步"),
    "escape_artist": ("越狱惯犯", "总惦记着顶盖铁丝网那块薄弱处"),
    "survivor": ("大难不死", "熬过重病，对你多了几分信任"),
    "picky_boss": ("嘴挑", "吃过压缩粮之后一直耿耿于怀"),
    "neat_freak": ("爱干净", "木屑稍微脏点就烦躁扒拉"),
    "spoiled_baby": ("粘人", "被伺候顺心了，爱往玻璃前凑"),
    "chubby_orb": ("圆滚滚", "吃得太好，跑轮都快塞不下了"),
    "silver_sage": ("老江湖", "上了岁数，慢吞吞但很淡定"),
    "glass_stalker": ("爱贴玻璃", "总喜欢把脸挤在玻璃上往外看"),
}


def drift_personality(state: Dict[str, Any], deltas: Dict[str, float]) -> None:
    p = state["personality"]
    for k, dv in deltas.items():
        if k in p:
            p[k] = round(clamp(p[k] + dv, 0.0, 100.0), 2)


def bump_trait(state: Dict[str, Any], trait_id: str, delta: float = 18.0) -> None:
    if trait_id not in TRAIT_CATALOG:
        return
    label, desc = TRAIT_CATALOG[trait_id]
    traits: List[Dict[str, Any]] = state.setdefault("traits", [])
    for t in traits:
        if t["id"] == trait_id:
            t["label"] = label
            t["desc"] = desc
            t["score"] = round(clamp(t["score"] + delta, 0.0, 100.0), 1)
            t["updatedAt"] = time.time()
            break
    else:
        traits.append({
            "id": trait_id,
            "label": label,
            "desc": desc,
            "score": round(clamp(delta, 10.0, 100.0), 1),
            "updatedAt": time.time(),
        })
    traits.sort(key=lambda x: (x["score"], x.get("updatedAt", 0)), reverse=True)
    state["traits"] = traits[:6]


def decay_traits(state: Dict[str, Any], days_passed: float) -> None:
    traits = state.get("traits", [])
    if not traits or days_passed <= 0:
        return
    kept = []
    for t in traits:
        if t["id"] in TRAIT_CATALOG:
            t["label"], t["desc"] = TRAIT_CATALOG[t["id"]]
        t["score"] = round(t["score"] - days_passed * 1.8, 1)
        if t["score"] >= 8.0:
            kept.append(t)
    state["traits"] = kept


def add_memory_memo(memory: Dict[str, Any], age_days: float, text: str, valence: str = "neutral") -> None:
    memos: List[Dict[str, Any]] = memory.setdefault("impressionMemo", [])
    day_num = max(1, int(age_days) + 1)
    if memos and memos[-1]["text"] == text and (time.time() - memos[-1]["ts"]) < 600:
        return
    memos.append({
        "day": day_num,
        "text": text,
        "valence": valence,
        "ts": time.time(),
    })
    memory["impressionMemo"] = memos[-12:]


def append_chat(memory: Dict[str, Any], role: str, text: str, inner: str = "") -> None:
    hist: List[Dict[str, Any]] = memory.setdefault("chatHistory", [])
    hist.append({
        "role": role,
        "text": text,
        "inner": inner,
        "ts": time.time(),
    })
    memory["chatHistory"] = hist[-40:]


def describe_personality_summary(state: Dict[str, Any]) -> str:
    p = state["personality"]
    parts = []
    if p["temper"] >= 62:
        parts.append("脾气冲又记仇")
    elif p["temper"] <= 30:
        parts.append("性子温和")
    if p["appetite"] >= 62:
        parts.append("贪嘴")
    if p["philosophy"] >= 58:
        parts.append("喜欢发呆琢磨怪问题")
    if p["affection"] >= 65:
        parts.append("挺认主人")
    elif p["affection"] <= 30:
        parts.append("警惕心重")
    if p["rebellion"] >= 58:
        parts.append("总想往笼外跑")
    if p["neatness"] >= 60:
        parts.append("挑剔垫料干不干净")
    if not parts:
        parts.append("性子还在慢慢养成")
    trait_labels = [t["label"].lstrip("#") for t in state.get("traits", [])[:4]]
    trait_str = ("；身上带着印记：" + "、".join(trait_labels)) if trait_labels else ""
    return "，".join(parts) + trait_str
