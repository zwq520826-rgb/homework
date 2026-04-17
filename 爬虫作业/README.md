# 双层验证码登录网页系统

这是一个基于 Flask 的本地登录系统示例，实现了：

- 用户名密码登录（测试账号：`admin / 123456`）
- 第一层验证：`我不是机器人` 勾选
- 第二层验证：滑块验证码
- Session 会话管理（登录态、主页访问控制、退出登录）

## 目录结构

```text
.
├── app.py
├── requirements.txt
├── static/
│   ├── app.js
│   ├── captcha/
│   └── style.css
├── templates/
│   ├── home.html
│   └── login.html
└── 需求文档.md
```

## 运行方式

1. 安装依赖

```bash
pip install -r requirements.txt
```

2. 启动服务

```bash
python app.py
```

3. 浏览器访问

```text
http://127.0.0.1:5000/login
```

## 真实滑块背景图

- 把背景图放到 `static/captcha/` 目录（支持 `jpg`、`jpeg`、`png`、`webp`）
- 每次刷新滑块时，后端会随机挑选一张作为验证码背景图
- 如果目录里没有图片，会自动使用内置渐变背景

## 接口实现情况

- `GET /login`：登录页
- `POST /verify_checkbox`：第一层验证
- `GET /captcha/slider`：获取滑块挑战数据
- `POST /verify_slider`：校验滑块结果
- `POST /do_login`：提交登录
- `GET /home`：登录成功页
- `GET /logout`：退出登录

## Session 字段

- `is_human_checked`：第一层是否通过
- `slider_verified`：第二层是否通过
- `slider_target`：滑块目标位置
- `slider_start_time`：挑战开始时间
- `slider_challenge_id`：挑战标识
- `user`：当前登录用户
