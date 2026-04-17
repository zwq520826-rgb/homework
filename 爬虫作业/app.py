from __future__ import annotations

import os
import random
import secrets
import time
from pathlib import Path

from flask import Flask, jsonify, redirect, render_template, request, session, url_for


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-secret-key-change-me")

    TEST_USER = {"username": "admin", "password": "123456"}
    TRACK_WIDTH = 280
    TRACK_HEIGHT = 160
    BLOCK_WIDTH = 42
    BLOCK_TOP_MIN = 28
    BLOCK_TOP_MAX = 90
    TOLERANCE = 6
    CAPTCHA_DIR = Path(app.static_folder or "static") / "captcha"

    def pick_captcha_image() -> str | None:
        if not CAPTCHA_DIR.exists():
            return None
        candidates: list[Path] = []
        for pattern in ("*.jpg", "*.jpeg", "*.png", "*.webp"):
            candidates.extend(CAPTCHA_DIR.glob(pattern))
        if not candidates:
            return None
        chosen = random.choice(candidates)
        return url_for("static", filename=f"captcha/{chosen.name}")

    def reset_captcha_state() -> None:
        session["is_human_checked"] = False
        session["slider_verified"] = False
        session.pop("slider_target", None)
        session.pop("slider_top", None)
        session.pop("slider_start_time", None)
        session.pop("slider_challenge_id", None)

    @app.route("/")
    def index():
        if session.get("user"):
            return redirect(url_for("home"))
        return redirect(url_for("login"))

    @app.route("/login", methods=["GET"])
    def login():
        if session.get("user"):
            return redirect(url_for("home"))
        reset_captcha_state()
        return render_template("login.html")

    @app.route("/verify_checkbox", methods=["POST"])
    def verify_checkbox():
        data = request.get_json(silent=True) or {}
        checked = bool(data.get("checked", False))

        if checked:
            session["is_human_checked"] = True
            session["slider_verified"] = False
            return jsonify({"ok": True, "message": "第一层验证通过"})

        reset_captcha_state()
        return jsonify({"ok": True, "message": "第一层验证已取消"})

    @app.route("/captcha/slider", methods=["GET"])
    def captcha_slider():
        if not session.get("is_human_checked"):
            return jsonify({"ok": False, "message": "请先通过第一层验证"}), 403

        target = random.randint(60, TRACK_WIDTH - BLOCK_WIDTH - 10)
        piece_top = random.randint(BLOCK_TOP_MIN, BLOCK_TOP_MAX)
        challenge_id = secrets.token_hex(8)
        session["slider_target"] = target
        session["slider_top"] = piece_top
        session["slider_start_time"] = time.time()
        session["slider_challenge_id"] = challenge_id
        session["slider_verified"] = False
        image_url = pick_captcha_image()

        return jsonify(
            {
                "ok": True,
                "track_width": TRACK_WIDTH,
                "track_height": TRACK_HEIGHT,
                "block_width": BLOCK_WIDTH,
                "target": target,
                "piece_top": piece_top,
                "tolerance": TOLERANCE,
                "challenge_id": challenge_id,
                "image_url": image_url,
                "message": "请拖动滑块对齐缺口",
            }
        )

    @app.route("/verify_slider", methods=["POST"])
    def verify_slider():
        if not session.get("is_human_checked"):
            return jsonify({"ok": False, "message": "请先通过第一层验证"}), 403

        data = request.get_json(silent=True) or {}
        challenge_id = data.get("challenge_id")
        position = data.get("position")
        duration_ms = data.get("duration_ms", 0)
        trace_count = data.get("trace_count", 0)

        if challenge_id != session.get("slider_challenge_id"):
            session["slider_verified"] = False
            return jsonify({"ok": False, "message": "验证码已失效，请刷新后重试"}), 400

        if position is None:
            session["slider_verified"] = False
            return jsonify({"ok": False, "message": "缺少滑块位置信息"}), 400

        try:
            position = float(position)
            duration_ms = int(duration_ms)
            trace_count = int(trace_count)
        except (TypeError, ValueError):
            session["slider_verified"] = False
            return jsonify({"ok": False, "message": "滑块参数格式错误"}), 400

        target = session.get("slider_target")
        if target is None:
            session["slider_verified"] = False
            return jsonify({"ok": False, "message": "验证码不存在，请刷新后重试"}), 400

        offset_ok = abs(position - target) <= TOLERANCE
        behavior_ok = duration_ms >= 300 and trace_count >= 3
        elapsed_ok = (time.time() - session.get("slider_start_time", time.time())) <= 120

        if offset_ok and behavior_ok and elapsed_ok:
            session["slider_verified"] = True
            return jsonify({"ok": True, "message": "滑块验证通过"})

        session["slider_verified"] = False
        return jsonify({"ok": False, "message": "滑块验证失败，请刷新重试"}), 400

    @app.route("/do_login", methods=["POST"])
    def do_login():
        data = request.get_json(silent=True) or {}
        username = (data.get("username") or "").strip()
        password = (data.get("password") or "").strip()

        if not username or not password:
            return jsonify({"ok": False, "message": "用户名和密码不能为空"}), 400

        if not session.get("is_human_checked"):
            return jsonify({"ok": False, "message": "请先完成第一层验证"}), 400

        if not session.get("slider_verified"):
            return jsonify({"ok": False, "message": "请先完成滑块验证"}), 400

        if username != TEST_USER["username"] or password != TEST_USER["password"]:
            return jsonify({"ok": False, "message": "账号或密码错误"}), 401

        session["user"] = username
        session["is_human_checked"] = False
        session["slider_verified"] = False
        session.pop("slider_target", None)
        session.pop("slider_top", None)
        session.pop("slider_start_time", None)
        session.pop("slider_challenge_id", None)

        return jsonify({"ok": True, "message": "登录成功", "redirect": url_for("home")})

    @app.route("/home", methods=["GET"])
    def home():
        user = session.get("user")
        if not user:
            return redirect(url_for("login"))
        return render_template("home.html", user=user)

    @app.route("/logout", methods=["GET"])
    def logout():
        session.clear()
        return redirect(url_for("login"))

    return app


app = create_app()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
