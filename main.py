import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Dict

from PySide6.QtCore import QObject, Qt, QTimer, QUrl, Signal, Slot
from PySide6.QtGui import QAction, QColor, QIcon, QPainter, QPixmap
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QApplication, QFileDialog, QMainWindow, QMenu, QSystemTrayIcon

from core.ai_soul import (
    chat_with_hamster,
    complete_yesterday_diary,
    peek_today_diary,
    test_api_connection,
)
from core.simulation import (
    ILLNESS_INFO,
    SimulationEngine,
    check_celebration_lights,
    get_weight_state,
)
from core.storage import DATA_DIR, StorageManager
from core.win_hooks import GlobalHotkeyFilter, GlobalInputMonitor, set_windows_autostart

WEB_DIR = Path(__file__).resolve().parent / "web"
WIDGET_SIZES = {"small": 130, "medium": 160, "large": 200}


def build_tray_icon() -> QIcon:
    """绘制一枚 32x32 像素风赛博仓鼠托盘图标。"""
    pm = QPixmap(32, 32)
    pm.fill(Qt.transparent)
    p = QPainter(pm)
    # 霓虹圆环
    p.setPen(QColor("#00f0ff"))
    p.drawEllipse(2, 2, 27, 27)
    # 仓鼠头与耳朵
    p.fillRect(8, 7, 5, 5, QColor("#6b5e54"))
    p.fillRect(19, 7, 5, 5, QColor("#6b5e54"))
    p.fillRect(7, 11, 18, 13, QColor("#b8a99a"))
    p.fillRect(9, 16, 14, 7, QColor("#f4efe6"))
    # 黑豆眼与粉鼻
    p.fillRect(11, 14, 3, 3, QColor("#0f172a"))
    p.fillRect(18, 14, 3, 3, QColor("#0f172a"))
    p.fillRect(15, 17, 2, 2, QColor("#ff2a85"))
    p.end()
    return QIcon(pm)


class HamsterBridge(QObject):
    stateUpdated = Signal(str)
    eventPushed = Signal(str)
    inputPulseSignal = Signal(int)

    def __init__(self, app_ctrl: "CyberHamsterApp") -> None:
        super().__init__()
        self.ctrl = app_ctrl

    def _snapshot_dict(self) -> Dict[str, Any]:
        st = self.ctrl.sim.state
        w_state, w_label = get_weight_state(st)
        ill = st.get("illness", {})
        ill_info = ILLNESS_INFO.get(ill.get("type")) if ill.get("active") and ill.get("diagnosed") else None
        return {
            "state": st,
            "settings": self.ctrl.bundle["settings"],
            "diaries": self.ctrl.bundle["diaries"],
            "memory": self.ctrl.bundle["memory"],
            "memorial": self.ctrl.bundle["memorial"],
            "apm": self.ctrl.sim.get_current_apm(),
            "weightState": w_state,
            "weightLabel": w_label,
            "illnessInfo": ill_info,
            "celebration": check_celebration_lights(st),
        }

    def broadcast(self) -> None:
        self.stateUpdated.emit(json.dumps(self._snapshot_dict(), ensure_ascii=False))

    def push_event(self, ev: Dict[str, Any]) -> None:
        self.eventPushed.emit(json.dumps(ev, ensure_ascii=False))

    @Slot(result=str)
    def getSnapshot(self) -> str:
        return json.dumps(self._snapshot_dict(), ensure_ascii=False)

    @Slot()
    def openTerrarium(self) -> None:
        self.ctrl.show_terrarium()

    @Slot()
    def collapseToWidget(self) -> None:
        self.ctrl.show_widget()

    @Slot(int, int)
    def moveWidgetBy(self, dx: int, dy: int) -> None:
        self.ctrl.move_widget_by(dx, dy)

    @Slot(str, str, result=str)
    def adoptHamster(self, name: str, breed: str) -> str:
        st = self.ctrl.sim.adopt_hamster(name, breed)
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps({"ok": True, "msg": f"欢迎「{st['name']}」入住 2.5D 赛博生态缸！"}, ensure_ascii=False)

    @Slot(str, result=str)
    def refillFood(self, quality: str) -> str:
        res = self.ctrl.sim.action_refill_food(quality)
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def refillWater(self) -> str:
        res = self.ctrl.sim.action_refill_water()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def refillSand(self) -> str:
        res = self.ctrl.sim.action_refill_sand()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def cleanBedding(self) -> str:
        res = self.ctrl.sim.action_clean_bedding()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def feedSnack(self) -> str:
        res = self.ctrl.sim.action_feed_snack()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def runCheckup(self) -> str:
        res = self.ctrl.sim.action_run_checkup()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(str, result=str)
    def giveMedicine(self, med_key: str) -> str:
        res = self.ctrl.sim.action_give_medicine(med_key)
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def weldLid(self) -> str:
        res = self.ctrl.sim.action_weld_lid()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def deployTrap(self) -> str:
        res = self.ctrl.sim.action_deploy_trap()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(bool, result=str)
    def petHamster(self, gentle: bool) -> str:
        res = self.ctrl.sim.action_pet_or_poke(gentle)
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def knockGlass(self) -> str:
        res = self.ctrl.sim.action_knock_glass()
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(str, str, result=str)
    def sendChat(self, text: str, quick_intent: str) -> str:
        res = chat_with_hamster(self.ctrl.bundle, text, quick_intent or None)
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(result=str)
    def peekTodayDiary(self) -> str:
        res = peek_today_diary(self.ctrl.bundle)
        self.ctrl.save_all()
        self.broadcast()
        return json.dumps(res, ensure_ascii=False)

    @Slot(str, result=str)
    def updateSettings(self, json_str: str) -> str:
        patch = json.loads(json_str)
        self.ctrl.apply_settings(patch)
        return json.dumps({"ok": True, "msg": "设置已保存并立即生效！"}, ensure_ascii=False)

    @Slot(str, result=str)
    def testApi(self, json_str: str) -> str:
        cfg = json.loads(json_str)
        ok, msg = test_api_connection(cfg)
        return json.dumps({"ok": ok, "msg": msg}, ensure_ascii=False)

    @Slot()
    def openDataDir(self) -> None:
        if sys.platform == "win32":
            os.startfile(str(DATA_DIR))

    @Slot(result=str)
    def exportSave(self) -> str:
        path, _ = QFileDialog.getSaveFileName(
            self.ctrl.terrarium_win,
            "导出赛博仓鼠 JSON 备份",
            str(DATA_DIR / "cyber_hamster_backup.json"),
            "JSON 文件 (*.json)",
        )
        if not path:
            return json.dumps({"ok": False, "msg": "已取消导出。"}, ensure_ascii=False)
        self.ctrl.storage.export_backup(path, self.ctrl.bundle)
        return json.dumps({"ok": True, "msg": f"存档已成功导出至：{path}"}, ensure_ascii=False)

    @Slot(result=str)
    def importSave(self) -> str:
        path, _ = QFileDialog.getOpenFileName(
            self.ctrl.terrarium_win,
            "导入赛博仓鼠 JSON 备份",
            str(DATA_DIR),
            "JSON 文件 (*.json)",
        )
        if not path:
            return json.dumps({"ok": False, "msg": "已取消导入。"}, ensure_ascii=False)
        try:
            self.ctrl.bundle = self.ctrl.storage.import_backup(path)
            self.ctrl.sim = SimulationEngine(self.ctrl.bundle)
            self.ctrl.apply_settings(self.ctrl.bundle["settings"])
            self.broadcast()
            return json.dumps({"ok": True, "msg": "存档导入成功，仓鼠已恢复！"}, ensure_ascii=False)
        except Exception as e:
            return json.dumps({"ok": False, "msg": f"导入失败：{e}"}, ensure_ascii=False)


class TerrariumWindow(QMainWindow):
    def __init__(self, bridge: HamsterBridge, on_collapse) -> None:
        super().__init__()
        self._on_collapse = on_collapse
        self._force_quit = False
        self.setWindowTitle("E-Hamster")
        self.setWindowIcon(build_tray_icon())
        self.resize(1020, 640)
        self.setMinimumSize(880, 540)

        self.view = QWebEngineView(self)
        self.view.page().setBackgroundColor(QColor("#0b0f1a"))
        self.channel = QWebChannel(self.view.page())
        self.channel.registerObject("bridge", bridge)
        self.view.page().setWebChannel(self.channel)
        self.view.setUrl(QUrl.fromLocalFile(str(WEB_DIR / "terrarium.html")))
        self.setCentralWidget(self.view)

    def closeEvent(self, event) -> None:
        if self._force_quit:
            event.accept()
            return
        # 唯一实体原则：点关闭按钮自动收起回桌面悬浮挂件，不直接退出程序
        event.ignore()
        self._on_collapse()


class WidgetWindow(QMainWindow):
    def __init__(self, bridge: HamsterBridge) -> None:
        super().__init__()
        self.setWindowTitle("赛博仓鼠挂件")
        self.setWindowFlags(Qt.FramelessWindowHint | Qt.WindowStaysOnTopHint | Qt.Tool)
        self.setAttribute(Qt.WA_TranslucentBackground, True)

        self.view = QWebEngineView(self)
        self.view.setAttribute(Qt.WA_TranslucentBackground, True)
        self.view.page().setBackgroundColor(Qt.transparent)
        self.channel = QWebChannel(self.view.page())
        self.channel.registerObject("bridge", bridge)
        self.view.page().setWebChannel(self.channel)
        self.view.setUrl(QUrl.fromLocalFile(str(WEB_DIR / "widget.html")))
        self.setCentralWidget(self.view)

    def apply_click_through(self, enabled: bool) -> None:
        was_visible = self.isVisible()
        self.setAttribute(Qt.WA_TransparentForMouseEvents, enabled)
        self.setWindowFlag(Qt.WindowTransparentForInput, enabled)
        if was_visible:
            self.show()


class CyberHamsterApp:
    def __init__(self) -> None:
        self.qt_app = QApplication(sys.argv)
        self.qt_app.setQuitOnLastWindowClosed(False)

        self.storage = StorageManager()
        self.bundle = self.storage.load_all()
        self.sim = SimulationEngine(self.bundle)
        self.bridge = HamsterBridge(self)
        self.bridge.inputPulseSignal.connect(self._on_input_pulse)

        self.terrarium_win = TerrariumWindow(self.bridge, self.show_widget)
        self.widget_win = WidgetWindow(self.bridge)
        self._place_widget_initial()

        # 系统托盘
        self.tray = QSystemTrayIcon(build_tray_icon(), self.qt_app)
        self.tray.setToolTip("赛博仓鼠 E-Hamster (Ctrl+Alt+H 显隐)")
        self._build_tray_menu()
        self.tray.activated.connect(self._on_tray_activated)
        self.tray.show()

        # 全局键鼠监听与热键 Ctrl+Alt+H
        self.input_monitor = GlobalInputMonitor(lambda n: self.bridge.inputPulseSignal.emit(n))
        self.input_monitor.set_enabled(self.bundle["settings"].get("globalInputHook", True))
        self.input_monitor.start()

        self.hotkey_filter = GlobalHotkeyFilter(self.toggle_visibility_hotkey)
        self.hotkey_filter.register()
        self.qt_app.installNativeEventFilter(self.hotkey_filter)

        # 启动时离线时间结算 + 跨天自动补全昨日日记
        self._settle_offline_on_boot()

        # 1 秒模拟 Tick + 每 15 秒自动静默存盘
        self._last_tick = time.time()
        self._save_counter = 0
        self.timer = QTimer()
        self.timer.timeout.connect(self._on_tick)
        self.timer.start(1000)

        # 首次未领养直接打开生态缸领养终端；已领养默认以桌面悬浮挂件启动
        if not self.sim.state.get("adopted"):
            self.show_terrarium()
        else:
            self.show_widget()

    def _place_widget_initial(self) -> None:
        s = self.bundle["settings"]
        px_size = WIDGET_SIZES.get(s.get("widgetSize", "medium"), 160)
        self.widget_win.setFixedSize(px_size, px_size)
        geom = self.qt_app.primaryScreen().availableGeometry()
        wx = s.get("widgetX")
        wy = s.get("widgetY")
        if isinstance(wx, int) and isinstance(wy, int):
            self.widget_win.move(wx, wy)
        else:
            self.widget_win.move(geom.right() - px_size - 24, geom.bottom() - px_size - 20)
        self.widget_win.apply_click_through(bool(s.get("clickThrough", False)))

    def _build_tray_menu(self) -> None:
        menu = QMenu()
        act_open = QAction("打开生态缸", menu)
        act_open.triggered.connect(self.show_terrarium)
        menu.addAction(act_open)

        act_widget = QAction("收起为桌面挂件", menu)
        act_widget.triggered.connect(self.show_widget)
        menu.addAction(act_widget)

        self.act_ct = QAction("挂件鼠标穿透", menu)
        self.act_ct.setCheckable(True)
        self.act_ct.setChecked(bool(self.bundle["settings"].get("clickThrough", False)))
        self.act_ct.triggered.connect(self._toggle_click_through)
        menu.addAction(self.act_ct)

        menu.addSeparator()
        act_quit = QAction("退出", menu)
        act_quit.triggered.connect(self.quit_app)
        menu.addAction(act_quit)
        self.tray.setContextMenu(menu)

    def _on_tray_activated(self, reason) -> None:
        if reason == QSystemTrayIcon.DoubleClick:
            self.show_terrarium()

    def _toggle_click_through(self, checked: bool) -> None:
        self.bundle["settings"]["clickThrough"] = checked
        self.widget_win.apply_click_through(checked)
        self.storage.save_settings(self.bundle["settings"])
        self.bridge.broadcast()

    def toggle_visibility_hotkey(self) -> None:
        # 全局热键 Ctrl+Alt+H：若开启穿透则自动解除穿透并显示挂件，否则一键显隐
        if self.terrarium_win.isVisible():
            self.show_widget()
            return
        if self.widget_win.isVisible():
            if self.bundle["settings"].get("clickThrough"):
                self.act_ct.setChecked(False)
                self._toggle_click_through(False)
            else:
                self.widget_win.hide()
        else:
            self.widget_win.show()

    def show_terrarium(self) -> None:
        # 唯一实体切换：打开生态缸时自动隐藏悬浮挂件
        self.widget_win.hide()
        self.terrarium_win.show()
        self.terrarium_win.raise_()
        self.terrarium_win.activateWindow()
        self.bridge.broadcast()

    def show_widget(self) -> None:
        self.terrarium_win.hide()
        self.widget_win.show()
        self.widget_win.raise_()
        self.bridge.broadcast()

    def move_widget_by(self, dx: int, dy: int) -> None:
        pos = self.widget_win.pos()
        nx, ny = pos.x() + dx, pos.y() + dy
        self.widget_win.move(nx, ny)
        self.bundle["settings"]["widgetX"] = nx
        self.bundle["settings"]["widgetY"] = ny

    def apply_settings(self, patch: Dict[str, Any]) -> None:
        s = self.bundle["settings"]
        s.update(patch)
        px_size = WIDGET_SIZES.get(s.get("widgetSize", "medium"), 160)
        self.widget_win.setFixedSize(px_size, px_size)
        self.widget_win.apply_click_through(bool(s.get("clickThrough", False)))
        self.act_ct.setChecked(bool(s.get("clickThrough", False)))
        self.input_monitor.set_enabled(bool(s.get("globalInputHook", True)))
        set_windows_autostart(bool(s.get("autoStart", False)), str(Path(__file__).resolve()))
        self.storage.save_settings(s)
        self.bridge.broadcast()

    def _settle_offline_on_boot(self) -> None:
        st = self.sim.state
        if not st.get("adopted"):
            return
        now = time.time()
        elapsed = max(0.0, now - float(st.get("lastSavedAt", now)))
        events = self.sim.advance_time(elapsed)
        self._handle_sim_events(events)
        # 检查跨天待补全日记
        if st.get("yesterdayPending"):
            entry = complete_yesterday_diary(self.bundle, st["yesterdayPending"])
            if entry:
                self.bridge.push_event({"type": "diary_completed", "entry": entry})
        self.save_all()

    def _on_input_pulse(self, count: int) -> None:
        self.sim.register_input_pulse(count)

    def _on_tick(self) -> None:
        now = time.time()
        dt = max(0.1, now - self._last_tick)
        self._last_tick = now
        events = self.sim.advance_time(dt)
        self._handle_sim_events(events)
        self.bridge.broadcast()
        self._save_counter += 1
        if self._save_counter >= 15:
            self._save_counter = 0
            self.save_all()

    def _handle_sim_events(self, events) -> None:
        for ev in events:
            if ev.get("type") == "new_day":
                entry = complete_yesterday_diary(self.bundle, ev["yesterday"])
                if entry:
                    self.bridge.push_event({"type": "diary_completed", "entry": entry})
            elif ev.get("type") in ("escaped", "caught_escape", "died"):
                self.bridge.push_event(ev)

    def save_all(self) -> None:
        self.storage.save_state(self.bundle["state"])
        self.storage.save_diaries(self.bundle["diaries"])
        self.storage.save_memory(self.bundle["memory"])
        self.storage.save_memorial(self.bundle["memorial"])
        self.storage.save_settings(self.bundle["settings"])

    def quit_app(self) -> None:
        self.timer.stop()
        self.input_monitor.stop()
        self.hotkey_filter.unregister()
        self.save_all()
        self.terrarium_win._force_quit = True
        self.terrarium_win.close()
        self.widget_win.close()
        self.tray.hide()
        self.qt_app.quit()

    def run(self) -> int:
        return self.qt_app.exec()


if __name__ == "__main__":
    app = CyberHamsterApp()
    sys.exit(app.run())
