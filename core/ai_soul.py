import json
import random
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from .personality import (
    append_chat,
    describe_personality_summary,
    drift_personality,
)
from .simulation import BREED_CONFIG, ILLNESS_INFO, get_weight_state


def _call_openai_compat(settings: Dict[str, Any], messages: List[Dict[str, str]], max_tokens: int = 240) -> Optional[str]:
    if settings.get("aiMode") != "openai":
        return None
    api_key = (settings.get("apiKey") or "").strip()
    base_url = (settings.get("apiBaseUrl") or "https://api.openai.com/v1").strip().rstrip("/")
    model = (settings.get("apiModel") or "gpt-4o-mini").strip()
    if not api_key or not base_url:
        return None

    url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
    body = json.dumps({
        "model": model,
        "messages": messages,
        "temperature": 0.85,
        "max_tokens": max_tokens,
    }).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data["choices"][0]["message"]["content"].strip()
    except Exception:
        return None


def test_api_connection(settings: Dict[str, Any]) -> Tuple[bool, str]:
    api_key = (settings.get("apiKey") or "").strip()
    base_url = (settings.get("apiBaseUrl") or "").strip().rstrip("/")
    model = (settings.get("apiModel") or "").strip()
    if not api_key or not base_url or not model:
        return False, "请补全 Base URL、API Key 和 Model。"
    tmp = dict(settings)
    tmp["aiMode"] = "openai"
    reply = _call_openai_compat(
        tmp,
        [
            {"role": "system", "content": "你是一只小仓鼠，只回复“吱！（通啦）”即可。"},
            {"role": "user", "content": "测试"},
        ],
        max_tokens=30,
    )
    if reply:
        return True, f"连通：{reply}"
    return False, "未连通，请检查接口地址与密钥。"


def _build_system_prompt(bundle: Dict[str, Any]) -> str:
    st = bundle["state"]
    mem = bundle["memory"]
    breed_label = BREED_CONFIG.get(st["breed"], BREED_CONFIG["three_stripe"])["label"]
    _, w_label = get_weight_state(st)
    memos = mem.get("impressionMemo", [])[-6:]
    memo_text = "；".join(f"第{m['day']}天:{m['text']}" for m in memos) if memos else "刚住进来没多久"
    ill_text = "没病"
    if st["illness"]["active"]:
        ill_name = ILLNESS_INFO[st["illness"]["type"]]["name"] if st["illness"]["diagnosed"] else "身子难受还没查出原因"
        ill_text = ill_name
    stage_map = {"baby": "幼鼠", "adult": "成年", "senior": "老年"}
    return (
        f"你是一只养在桌面玻璃箱里的仓鼠「{st['name']}」（{breed_label}，{stage_map.get(st['lifeStage'], '成年')}，第 {int(st['ageDays'])+1} 天，体重 {st['weight']:.1f}g {w_label}）。\n"
        f"当前状态：饱食 {int(st['hunger'])}% / 水分 {int(st['thirst'])}% / 垫料干净度 {int(st['beddingClean'])}% / 压力 {int(st['stress'])}% / 身体：{ill_text}。\n"
        f"性情：{describe_personality_summary(st)}。\n"
        f"你记下的旧事：{memo_text}。\n"
        f"今天主人敲了 {st['today']['keystrokes']} 下键盘，你跟着跑了 {st['today']['wheelMeters']:.1f} 米轮子。\n"
        "用「吱！（一句简短动作和真实小动物式的冷幽默心里话）」回复，35字左右，口吻自然克制，不要刻意堆砌“赛博/协议/系统”等网络套话，也不要发表情符号。"
    )


def _offline_chat_reply(bundle: Dict[str, Any], user_text: str, quick_intent: Optional[str]) -> Tuple[str, str]:
    st = bundle["state"]
    p = st["personality"]
    memos = bundle["memory"].get("impressionMemo", [])
    bad_memos = [m for m in memos if m.get("valence") == "bad"]
    w_state, _ = get_weight_state(st)
    is_senior = st["lifeStage"] == "senior"

    squeak = random.choice(["吱。", "吱吱。", "吱噜。", "叽。", "吱哼。"])

    if st["illness"]["active"]:
        return "吱……", "（缩在木屑里没力气抬头，毛也有点乱，得做个体检看看）"
    if st["pancakeMode"]:
        return "吱呼……", "（肚皮贴着木屑摊成一张饼，爪子都不想抬，你也歇会儿吧）"
    if st["hunger"] < 35:
        return "吱吱！", "（扒着食盆沿往里瞅，碗底都快舔干净了）"
    if st["beddingClean"] < 38:
        return "吱。", "（嫌弃地甩了甩后脚爪，垫料该铲一铲了）"

    txt = user_text.strip()
    if quick_intent == "mock_fat" or any(k in txt for k in ("胖", "肥", "圆", "猪", "重")):
        if w_state == "fat":
            return "吱哼！", "（把肚皮往木屑里塞了塞）瓜子是你喂的，现在倒来嫌我卡轮子。"
        return "吱。", "（低头理了理胸口白毛）这是毛厚，上了秤明明刚好。"

    if quick_intent == "praise" or any(k in txt for k in ("可爱", "乖", "棒", "夸", "喜欢")):
        if p["temper"] > 62:
            return "吱哼。", "（耳朵抖了两下）光嘴上好听没用，有本事往碗里放颗瓜子。"
        if is_senior:
            return "吱噜。", "（慢吞吞凑到玻璃边眯起眼）听习惯啦。"
        return "吱~", "（仰起鼻头嗅了嗅玻璃，顺便用两只前爪抹了把脸）"

    if quick_intent == "apologize" or any(k in txt for k in ("对不起", "抱歉", "错", "对不住")):
        if bad_memos:
            return "吱哼。", f"（侧过身耳朵还竖着）上次「{bad_memos[-1]['text']}」我可还记着呢，拿颗瓜子来就翻篇。"
        return "吱。", "（爪子搭在玻璃上看了你一眼，算是没计较）"

    if quick_intent == "check_in" or any(k in txt for k in ("干嘛", "在做什么", "忙活", "忙啥")):
        meters = st["today"]["wheelMeters"]
        if st["isSleeping"]:
            return "吱……", "（在草窝里翻了个身，只露出半截圆屁股）正困着呢。"
        return "吱。", f"（揣着爪子发呆）刚跑了 {meters:.1f} 米轮子，正盘算把剩下的粮食埋哪个角落。"

    pool = []
    if p["temper"] >= 58 and bad_memos:
        pool.append(f"（斜着黑豆眼瞄你）还没忘呢，{bad_memos[-1]['text']}。")
    if p["appetite"] >= 55:
        pool.append("（鼻尖隔着玻璃一抽一抽）两手空空就来敲窗户？")
    if p["philosophy"] >= 52 or len(txt) >= 18:
        pool.append("（盯着转停的跑轮发了会儿呆）你在外头敲了一整天键盘，跟我在轮子上跑好像也没啥分别。")
    if p["affection"] >= 58:
        pool.append("（颠颠儿跑到前排玻璃边坐稳，两只小粉爪搭在胸口听你说）")
    if p["rebellion"] >= 55:
        pool.append("（抬头打量了一圈顶盖铁丝网的接缝，假装无事发生）")
    if is_senior:
        pool.append("（打了个小哈欠）跑不动快轮子了，就在这儿陪你坐会儿吧。")

    pool.extend([
        f"（歪头听着外头的键盘动静）今天都敲了 {st['today']['keystrokes']} 下了，手不酸么。",
        "（把一颗谷粒从左腮帮倒腾到右腮帮，认真听了半句）",
        "（扒拉了两下脚边的木刨花，抬头眨巴了下眼）",
    ])
    return squeak, random.choice(pool)


def chat_with_hamster(bundle: Dict[str, Any], user_text: str, quick_intent: Optional[str] = None) -> Dict[str, Any]:
    st = bundle["state"]
    mem = bundle["memory"]
    settings = bundle["settings"]
    now = time.time()

    if not st["alive"]:
        return {"ok": False, "squeak": "……", "inner": "（玻璃箱里安安静静的）"}
    if st["escaped"]:
        return {"ok": False, "squeak": "……", "inner": "（箱子里空着，得先放诱捕笼把它抓回来）"}

    clean_text = user_text.strip()
    if not clean_text:
        return {"ok": False, "squeak": "", "inner": ""}

    if now < st.get("coldWarUntil", 0) and quick_intent != "apologize" and "对不" not in clean_text:
        return {
            "ok": True,
            "squeak": "吱哼。",
            "inner": "（背过身只留个圆屁股对着你，除非喂颗瓜子或者赔个礼）",
            "mode": "cold_war",
        }

    st["today"]["chats"] += 1
    if len(clean_text) >= 2:
        kws = st["today"].setdefault("chatKeywords", [])
        kws.append(clean_text[:14])
        st["today"]["chatKeywords"] = kws[-6:]

    if len(clean_text) >= 18:
        drift_personality(st, {"philosophy": 2.4, "affection": 1.2})
    if quick_intent == "praise":
        drift_personality(st, {"affection": 2.8, "temper": -1.5})
    elif quick_intent == "mock_fat":
        drift_personality(st, {"temper": 3.0, "rebellion": 1.2})
    elif quick_intent == "apologize":
        drift_personality(st, {"affection": 2.0, "temper": -2.5})
        st["coldWarUntil"] = 0.0
    else:
        drift_personality(st, {"affection": 1.0})

    append_chat(mem, "user", clean_text)

    ai_raw = None
    if settings.get("aiMode") == "openai" and settings.get("apiKey"):
        msgs = [{"role": "system", "content": _build_system_prompt(bundle)}]
        for item in mem.get("chatHistory", [])[-16:]:
            role = "user" if item["role"] == "user" else "assistant"
            content = item["text"] if role == "user" else f"{item['text']}{item.get('inner', '')}"
            msgs.append({"role": role, "content": content})
        ai_raw = _call_openai_compat(settings, msgs, max_tokens=140)

    if ai_raw:
        if "（" in ai_raw:
            idx = ai_raw.index("（")
            squeak = ai_raw[:idx].strip() or "吱。"
            inner = ai_raw[idx:].strip()
        elif "(" in ai_raw:
            idx = ai_raw.index("(")
            squeak = ai_raw[:idx].strip() or "吱。"
            inner = ai_raw[idx:].strip()
        else:
            squeak = "吱。"
            inner = f"（{ai_raw}）"
        mode = "openai"
    else:
        squeak, inner = _offline_chat_reply(bundle, clean_text, quick_intent)
        mode = "offline"

    append_chat(mem, "hamster", squeak, inner)
    return {"ok": True, "squeak": squeak, "inner": inner, "mode": mode}


def _offline_diary_draft(bundle: Dict[str, Any]) -> str:
    st = bundle["state"]
    td = st["today"]
    day_num = max(1, int(st["ageDays"]) + 1)
    lines = [f"第 {day_num} 天（半截草稿）"]
    lines.append(
        f"外头那个人今天已经敲了 {td['keystrokes']} 下键盘，带得轮子转了 {td['wheelMeters']:.1f} 米，攒下 {td['seedsEarned']} 颗瓜子。"
    )
    if td["feedsSnack"] > 0:
        lines.append(f"单给了 {td['feedsSnack']} 颗葵花籽，剥完壳藏了两颗在草窝底下。")
    elif td["feedsCheap"] > 0:
        lines.append("食盆里倒的是干巴巴的压缩粮，嚼着像锯末，记一笔。")
    elif td["feedsMain"] > 0:
        lines.append("食盆添过新粮了，挑了几颗顺眼的先塞进腮帮。")
    else:
        lines.append("今天还没见他往碗里添过新东西。")

    if td["bites"] > 0:
        lines.append(f"伸手没轻没重惹烦我 {td['bites']} 回，没客气，直接给了一口。")
    if td["cleans"] > 0:
        lines.append("木屑刚换过一遍，刨起来还算松软。")
    if td.get("chatKeywords"):
        lines.append(f"隔着玻璃听见他念叨「{td['chatKeywords'][-1]}」，也没太听懂。")

    cliffhanger = random.choice([
        "……玻璃外头好像有动静，先把纸片埋进木屑里，剩下的半夜再写。",
        "……有人凑过来看了，先停笔，后半夜的事明天再补。",
        "……爪子踩到瓜子皮了，先塞回窝底下藏好。",
    ])
    lines.append(cliffhanger)
    return "\n".join(lines)


def peek_today_diary(bundle: Dict[str, Any]) -> Dict[str, Any]:
    st = bundle["state"]
    diaries = bundle["diaries"]
    if not st["adopted"]:
        return {"ok": False, "msg": "还没领养仓鼠"}

    st["today"]["peekedDiary"] = True
    prev_peek = 0
    if diaries.get("draft") and diaries["draft"].get("date") == st["today"]["date"]:
        prev_peek = int(diaries["draft"].get("peekCount", 0))

    content = _offline_diary_draft(bundle)
    diaries["draft"] = {
        "date": st["today"]["date"],
        "generation": st["generation"],
        "hamsterName": st["name"],
        "content": content,
        "updatedAt": time.time(),
        "peekCount": prev_peek + 1,
    }
    caught_line = random.choice([
        "吱！（赶紧用木屑盖住半截纸片）",
        "吱哼！（还没写完就被你翻出来了）",
        "叽！（警觉地把小本子往草窝深处塞了塞）",
    ])
    return {
        "ok": True,
        "draft": diaries["draft"],
        "caughtBubble": caught_line,
    }


def complete_yesterday_diary(bundle: Dict[str, Any], ystats: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    st = bundle["state"]
    diaries = bundle["diaries"]
    settings = bundle["settings"]
    date_str = ystats.get("date")
    if not date_str:
        return None
    if any(e.get("date") == date_str and e.get("generation") == st["generation"] for e in diaries.get("entries", [])):
        return None

    draft_text = ""
    if diaries.get("draft") and diaries["draft"].get("date") == date_str:
        raw = diaries["draft"]["content"]
        draft_text = raw.split("……")[0].strip()

    ai_text = None
    if settings.get("aiMode") == "openai" and settings.get("apiKey"):
        prompt = (
            f"以玻璃箱里的小仓鼠「{st['name']}」第一人称写一篇 {date_str} 的观察日记（100~160字，克制自然的冷幽默，不要用表情符号，不要堆砌“赛博/系统”套话）。\n"
            f"昨日记录：主人敲击键盘 {ystats.get('keystrokes', 0)} 下、跑轮 {ystats.get('wheelMeters', 0):.1f} 米、"
            f"攒瓜子 {ystats.get('seedsEarned', 0)} 颗、添主粮 {ystats.get('feedsMain', 0)} 次、喂瓜子 {ystats.get('feedsSnack', 0)} 次、"
            f"换木屑 {ystats.get('cleans', 0)} 次、咬手指 {ystats.get('bites', 0)} 次、最晚敲键盘到 {ystats.get('latestActiveHour')} 点、"
            f"白天是否被偷看过草稿：{ystats.get('peekedDiary', False)}。\n"
            f"性情：{describe_personality_summary(st)}。"
        )
        if draft_text:
            prompt += f"\n以下是白天写了一半的草稿，请顺着往下补完后半夜的观察：\n{draft_text}"
        ai_text = _call_openai_compat(
            settings,
            [
                {"role": "system", "content": "你是一只会偷偷记日记的家养小仓鼠，笔触简练真实。"},
                {"role": "user", "content": prompt},
            ],
            max_tokens=320,
        )

    if ai_text:
        full_content = ai_text
    else:
        day_num = max(1, int(st["ageDays"]))
        parts = []
        if draft_text:
            parts.append(draft_text.replace("（半截草稿）", ""))
        else:
            parts.append(f"第 {day_num} 天")
            parts.append(
                f"一整天听见外头敲了 {ystats.get('keystrokes', 0)} 下键盘，轮子跟着跑了 {ystats.get('wheelMeters', 0):.1f} 米，进账 {ystats.get('seedsEarned', 0)} 颗瓜子。"
            )
        if ystats.get("latestActiveHour") is not None:
            parts.append(f"夜里屏幕的光一直亮到 {ystats['latestActiveHour']} 点才灭，我在轮子上跑了两圈陪他。")
        else:
            parts.append("后半夜屋里关灯挺早，钻进刨花窝里踏踏实实睡了一觉。")
        if ystats.get("peekedDiary"):
            parts.append("白天藏在木屑底下的草稿好像被人翻动过，下回得埋去浴沙盆后面。")
        full_content = "\n".join(parts)

    entry = {
        "id": f"diary_{date_str}_{int(time.time())}",
        "date": date_str,
        "generation": st["generation"],
        "hamsterName": st["name"],
        "title": date_str,
        "content": full_content,
        "stats": ystats,
        "completedAt": time.time(),
    }
    diaries.setdefault("entries", []).insert(0, entry)
    if diaries.get("draft") and diaries["draft"].get("date") == date_str:
        diaries["draft"] = None
    st["yesterdayPending"] = None
    if st.get("alive"):
        st["seeds"] = int(st.get("seeds", 0)) + 3
    return entry
