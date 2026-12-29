import ctypes
import sys
import threading
import time
from typing import Callable, Optional

from PySide6.QtCore import QAbstractNativeEventFilter

user32 = ctypes.windll.user32 if sys.platform == "win32" else None

MOD_ALT = 0x0001
MOD_CONTROL = 0x0002
WM_HOTKEY = 0x0312
HOTKEY_ID_TOGGLE = 0x5201  # Ctrl + Alt + H


class GlobalInputMonitor:
    """
    隐私级全局键鼠频率监听：
    仅检测按键/鼠标点击的“按下瞬间”并累加计数脉冲，绝不读取、绝不记录具体按了什么键。
    """

    def __init__(self, on_pulse: Callable[[int], None]) -> None:
        self._on_pulse = on_pulse
        self._enabled = True
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None
        # 监控鼠标左右键 + 常用键盘区虚拟键码（仅做 0->1 边沿计数，不解析字符）
        self._vkeys = [0x01, 0x02, 0x08, 0x09, 0x0D, 0x20] + list(range(0x30, 0x5B)) + list(range(0x60, 0x70)) + [0xBA, 0xBB, 0xBC, 0xBD, 0xBE, 0xBF]
        self._prev_down = {vk: False for vk in self._vkeys}

    def set_enabled(self, enabled: bool) -> None:
        self._enabled = bool(enabled)

    def start(self) -> None:
        if user32 is None or self._thread is not None:
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._loop, name="GlobalInputPulse", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=0.5)
            self._thread = None

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            if self._enabled and user32 is not None:
                pulses = 0
                for vk in self._vkeys:
                    down = bool(user32.GetAsyncKeyState(vk) & 0x8000)
                    if down and not self._prev_down[vk]:
                        pulses += 1
                    self._prev_down[vk] = down
                if pulses > 0:
                    try:
                        self._on_pulse(pulses)
                    except Exception:
                        pass
            time.sleep(0.035)


class GlobalHotkeyFilter(QAbstractNativeEventFilter):
    """注册并拦截 Windows 全局热键 Ctrl + Alt + H。"""

    def __init__(self, callback: Callable[[], None]) -> None:
        super().__init__()
        self._callback = callback
        self._registered = False

    def register(self) -> bool:
        if user32 is None:
            return False
        self._registered = bool(user32.RegisterHotKey(None, HOTKEY_ID_TOGGLE, MOD_CONTROL | MOD_ALT, ord("H")))
        return self._registered

    def unregister(self) -> None:
        if user32 is not None and self._registered:
            user32.UnregisterHotKey(None, HOTKEY_ID_TOGGLE)
            self._registered = False

    def nativeEventFilter(self, eventType, message):
        try:
            if eventType in (b"windows_generic_MSG", b"windows_dispatcher_MSG"):
                msg = ctypes.wintypes.MSG.from_address(int(message))
                if msg.message == WM_HOTKEY and msg.wParam == HOTKEY_ID_TOGGLE:
                    self._callback()
                    return True, 0
        except Exception:
            pass
        return False, 0


def set_windows_autostart(enabled: bool, script_path: str) -> bool:
    if sys.platform != "win32":
        return False
    try:
        import winreg
        key_path = r"Software\Microsoft\Windows\CurrentVersion\Run"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path, 0, winreg.KEY_SET_VALUE) as key:
            if enabled:
                pyw = sys.executable.replace("python.exe", "pythonw.exe")
                cmd = f'"{pyw}" "{script_path}"'
                winreg.SetValueEx(key, "CyberHamsterEHamster", 0, winreg.REG_SZ, cmd)
            else:
                try:
                    winreg.DeleteValue(key, "CyberHamsterEHamster")
                except FileNotFoundError:
                    pass
        return True
    except Exception:
        return False
